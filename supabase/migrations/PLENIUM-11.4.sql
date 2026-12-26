-- PLENIUM 11.4 | Requer 11.3. Sem concessão ou alteração de contratos anteriores.
begin;
insert into public.nexus_products(code,name,category,product_type,segment,description,monthly_price,annual_price,implementation_fee,standalone,combo_eligible,active)
select code,'PLENIUM Reservas '||split_part(code,'_',2),'PRODUTO','PRODUTO','Hotelaria','Reservas online com contratação independente',price,price*12,0,true,false,true
from (values ('RESERVAS_CORE',89.90),('RESERVAS_ECO',179.90),('RESERVAS_INTEGRA',329.90)) r(code,price)
where not exists(select from public.nexus_products x where x.code=r.code);
-- Encapsula a RPC existente preservando a assinatura instalada, inclusive tipos de identificadores.
create or replace function public.nexus_contract114(p jsonb) returns jsonb language plpgsql set search_path=pg_catalog,public as $$
declare
 arglist text; outrow jsonb; client text:=p->>'p_client_id'; day114 date:=(p->>'p_start_date')::date;
 basepattern text:='^(GESTAO|HOTELARIA|RESTAURANTE|SAUDE|EDUCACAO|VAREJO|JURIDICO|IMOBILIARIO|SALAO|PET|PROFISSAO)_(CORE|ECO|INTEGRA)$';
 modpattern text:='^(RESERVAS_(CORE|ECO|INTEGRA)|WEBSITE_(BASIC|PRO))$';
 promo boolean; oldids text[]; ids text[]; cnt int; n int; months int:=(p->>'p_duration_months')::int;
 gross numeric; net numeric; pct numeric; offer numeric; cid text; oldgross numeric; nd numeric;
begin
 perform pg_advisory_xact_lock(hashtextextended(client,114));
 select array_agg(value) into ids from jsonb_array_elements_text(p->'p_product_ids');
 perform 1 from nexus_products where id::text=any(ids) for share;
 if exists(select from nexus_products where id::text=any(ids) and (code='WEBSITE_INTEGRADO' or code like '%\_CONS' escape '\')) or
 exists(select from nexus_products where id::text=any(ids) and code~modpattern group by split_part(code,'_',1) having count(*)>1)
 then raise exception 'Escolha um plano por módulo. O preço promocional é automático.';end if;
 select exists(select from nexus_products where id::text=any(ids) and active and standalone and code~basepattern)
 or exists(select from nexus_contracts a join nexus_contract_items i on a.id=i.contract_id join nexus_products x on x.id=i.product_id
 where a.client_id::text=client and a.status='active' and a.start_date<=day114 and (a.end_date is null or a.end_date>=day114) and x.standalone and x.code~basepattern) into promo;
 select coalesce(array_agg(id::text),'{}') into oldids from nexus_contracts where client_id::text=client;
 select string_agg(format('%I => %s',k,case when typ.typelem<>0 then format('array(select jsonb_array_elements_text($1->%L))::%s',k,typ.oid::regtype)
 else format('($1->>%L)::%s',k,typ.oid::regtype) end),', ' order by j) into strict arglist
 from pg_proc f cross join lateral unnest(f.proargnames) with ordinality z(k,j) join pg_type typ on typ.oid=f.proargtypes[j-1]
 where f.proname='nexus_create_contract_with_due_day' and f.pronamespace='public'::regnamespace and f.proargnames @> array['p_product_ids','p_payment_due_day'] and p ? k group by f.oid;
 execute format('select to_jsonb(r) from public.nexus_create_contract_with_due_day(%s) r',arglist) into outrow using p;
 if not promo or not exists(select from nexus_products where id::text=any(ids) and code~modpattern) then return outrow;end if;
 select id::text,gross_value into strict cid,oldgross from nexus_contracts where client_id::text=client and not(id::text=any(oldids)) for update;
 select count(*),count(*) filter(where code~modpattern),sum(case when p->>'p_billing_cycle'='annual' then coalesce(nullif(annual_price,0),monthly_price*12)*months/12.0 else monthly_price*months end),
 sum(case when code~modpattern then 49.90*months when p->>'p_billing_cycle'='annual' then coalesce(nullif(annual_price,0),monthly_price*12)*months/12.0 else monthly_price*months end)
 into cnt,n,nd,gross from nexus_products where id::text=any(ids) and active;
 if cnt<>cardinality(ids) or round(nd,2) is distinct from round(oldgross,2) then raise exception 'Base contratual divergente. Operação revertida.';end if;
 offer:=n*49.90*months;
 pct:=least(15,case when cnt-n>=4 then 10 when cnt-n=3 then 8 when cnt-n=2 then 5 else 0 end+
 case when months>=48 then 10 when months>=36 then 8 when months>=24 then 5 else 0 end+
 coalesce((p->>'p_referral_discount_pct')::numeric,0)+coalesce((p->>'p_manual_discount_pct')::numeric,0));
 net:=round(gross-(gross-offer)*pct/100,2);
 if exists(select from nexus_contracts a where a.id::text=cid and a.value is not null and
 a.value not in (coalesce(a.net_value,-1),a.gross_value,round(coalesce(a.net_value,-1)/months,2),round(a.gross_value/months,2),round(coalesce(a.net_value,-1)*12/months,2),round(a.gross_value*12/months,2))) then raise exception 'Base de cobrança desconhecida. Operação revertida.';end if;
 update nexus_contract_items i set catalog_snapshot=coalesce(i.catalog_snapshot,'{}'::jsonb)||jsonb_build_object('policy','consorciado114','original_price',x.monthly_price,'monthly_price',49.90,'annual_price',598.80)
 from nexus_products x where x.id=i.product_id and i.contract_id::text=cid and x.code~modpattern;
 if not found then raise exception 'Itens ausentes';end if;
 update nexus_contracts a set gross_value=round(gross,2),discount_pct=round((gross-net)*100/nullif(gross,0),2),discount_value=round(gross,2)-net,net_value=net,
 value=case when a.value is null then null when a.value in (a.net_value,a.gross_value) then net
 when a.value in (round(a.net_value/months,2),round(a.gross_value/months,2)) then round(net/months,2)
 when a.value in (round(a.net_value*12/months,2),round(a.gross_value*12/months,2)) then round(net*12/months,2)
 else a.value end
 where a.id::text=cid returning to_jsonb(a) into outrow;
 return outrow;
end $$;
revoke all on function public.nexus_contract114(jsonb) from public,anon,authenticated;
grant execute on function public.nexus_contract114(jsonb) to service_role;
alter table public.nexus_hotel_online_requests add column if not exists due numeric(14,2),add column if not exists method text,add column if not exists link text,add column if not exists proof text,add column if not exists reported timestamptz;
create unique index if not exists nexus_direct_link114 on public.nexus_hotel_online_requests(md5(link)) where link is not null;
-- Reconhecer a licença própria somente nas rotinas internas já limitadas ao servidor.
do $compat$
declare f record; body114 text; prior114 text;
begin
 for f in select oid,proname from pg_proc where pronamespace='public'::regnamespace and prokind='f'
 and proname in ('nexus_hotel_sales','nexus_hotel_profiles_manage','nexus_hotel_identity','nexus_hotel_policy_manage','nexus_hotel_rates','nexus_hotel_rates_bundle','nexus_hotel_save_matrix','nexus_hotel_catalog','nexus_hotel_tariff_settings_manage','nexus_hotel_guest_search','nexus_hotel_room_features_manage','nexus_hotel_operate','nexus_hotel_finance')
 loop
 prior114:=pg_get_functiondef(f.oid);
 if strpos(prior114,'/* reservas114 */')>0 then continue;end if;
 if f.proname='nexus_hotel_sales' then
 body114:=replace(prior114,$a$j->>'code'='HOTELARIA_CORE' and op='voucher'$a$,$a$j->>'code' in ('HOTELARIA_CORE','RESERVAS_CORE','RESERVAS_ECO','RESERVAS_INTEGRA') /* reservas114 */ and op='voucher'$a$);
 else
 body114:=replace(prior114,$a$j->>'code' in ('HOTELARIA_CORE','HOTELARIA_ECO','HOTELARIA_INTEGRA')$a$,$a$j->>'code' in ('HOTELARIA_CORE','HOTELARIA_ECO','HOTELARIA_INTEGRA','RESERVAS_CORE','RESERVAS_ECO','RESERVAS_INTEGRA') /* reservas114 */$a$);
 end if;
 if body114<>prior114 then
 if has_function_privilege('authenticated',f.oid,'execute') or has_function_privilege('anon',f.oid,'execute') then raise exception 'Verifique as permissões de % antes da instalação',f.proname;end if;
 execute body114;
 end if;
 end loop;
end $compat$;
create or replace function public.nexus_online_inventory(p public.nexus_hotel_online_pages,d jsonb,quick boolean default false)
returns jsonb language plpgsql set search_path=pg_catalog,public as $$
declare c jsonb:=p.config; a date:=(d->>'arrival')::date; z date:=(d->>'departure')::date;
 today date:=(now() at time zone (public.nexus_hotel_policy_value(p.org,p.unit)->>'timezone'))::date;
 adults int:=(d->>'adults')::int;kids int:=(d->>'children')::int; cat text:=d->>'category'; quota int; used int;
 rm record; item jsonb; choices jsonb; args jsonb; q jsonb; offers jsonb:='[]'; extra jsonb:='[]'; svc jsonb;
 seen int:=0;has_offer boolean;restricted boolean:=false; sig text; variants text[]:='{}';
begin
 select (x->>'quota')::int into quota from jsonb_array_elements(c->'categories') x where x->>'name'=cat;
 if today is null or quota is null or a is null or z is null or adults is null or kids is null or adults<1 or kids<0 or adults+kids>100
 or a-today not between (c->>'minLead')::int and (c->>'maxLead')::int
 or z-a not between (c->>'minStay')::int and (c->>'maxStay')::int
 or exists(select from jsonb_array_elements(c->'blocked') b where a<=(b->>'end')::date and z>(b->>'start')::date)
 then return '{"state":"closed","offers":[]}';end if;
 select max(cnt) into used from (select count(*) cnt from generate_series(0,z-a-1) i
 join public.nexus_hotel_online_requests t on t.org=p.org and t.unit=p.unit and t.category=cat
 left join public.nexus_hotel_reservations b on b.id=t.reservation and b.organization_id=t.org and b.unit_id=t.unit
 where (t.id::text is distinct from current_setting('plenium.converting_offer',true) and (t.state='holding' or t.state='pending' and t.terms->>'manualHold'='true') and t.expires>clock_timestamp() and t.arrival<=a+i and t.departure>a+i)
 or (t.state='confirmed' and b.status in ('reserved','occupied') and b.arrival<=a+i and b.departure>a+i) group by i) h;
 quota:=quota-coalesce(used,0);
 if quota<=0 then return '{"state":"full","offers":[]}';end if;
 if jsonb_array_length(d->'extras')>10 then raise exception 'Serviços inválidos';end if;
 for svc in select value from jsonb_array_elements(d->'extras') loop
 if not coalesce((c->'services') ? (svc->>'id'),false) or coalesce(svc->>'qty','')!~'^[1-9][0-9]?$' then raise exception 'Serviços inválidos';end if;
 extra:=extra||jsonb_build_object('service_id',svc->>'id','quantity',(svc->>'qty')::int);
 end loop;
 perform set_config('plenium.online','on',true);
 perform set_config('plenium.online_discount',c->>'discount',true);
 for rm in select r.id from public.nexus_hotel_rooms r join public.nexus_hotel_room_states st on st.room_id=r.id
 where r.organization_id=p.org and r.unit_id=p.unit and (d->>'assigned' is null or r.id::text=d->>'assigned') and r.active and r.category=cat and r.capacity>=adults+kids
 and st.state in ('available','occupied','checkout','cleaning')
 and not exists(select from public.nexus_hotel_reservations b where b.organization_id=p.org and b.unit_id=p.unit and b.room_id=r.id and b.status in ('reserved','occupied') and b.arrival<z and b.departure>a)
 and not exists(select from public.nexus_hotel_holds(p.org,p.unit) h where h.room=r.id and h.arrival<z and h.departure>a)
 order by r.id loop
 has_offer:=false;
 args:=jsonb_build_object('room',rm.id,'arrival',a,'departure',z,'adults',adults,'children',kids,'service_items',extra);
 begin
 choices:=public.nexus_hotel_operate(p.org,p.unit,p.manager,'quote_options',args);
 exception when raise_exception then
 if sqlerrm !~* 'indisponível|manutenção|conflito|bloqueio' then restricted:=true;end if;continue;end;
 if exists(select from jsonb_array_elements_text(choices->'issues') i where i !~* 'indisponível|manutenção|conflito|bloqueio|pré-reserva') then restricted:=true;end if;
 for item in select value from jsonb_array_elements(choices->'options') loop
 if item->>'arrival_conflict' is not null then continue; end if;
 if not ((c->'variants') ? (item->>'id')) or exists(select from jsonb_array_elements(item->'nights') n where not coalesce((c->'plans') ? (n->>'plan'),false))
 then restricted:=true;continue;end if;
 begin
 q:=public.nexus_hotel_operate(p.org,p.unit,p.manager,'quote',args||jsonb_build_object('daily_variant',item->>'id'));
 exception when raise_exception then restricted:=true;continue;end;
 if jsonb_array_length(coalesce(q->'nights','[]'))=0 or coalesce((q->>'total')::numeric,0)<=0 or nullif(q->>'quote','') is null or (q->>'planned_checkin_at')::timestamptz<=clock_timestamp()
 or exists(select from jsonb_array_elements(q->'nights') n where not coalesce((c->'plans') ? (n->>'plan'),false)) then continue;end if;
 if exists(select from jsonb_array_elements(q->'nights') night
 cross join lateral jsonb_array_elements(coalesce(night->'services','[]')||coalesce(night->'package_services','[]')) inc
 join public.nexus_hotel_tariff_services ts on ts.organization_id=p.org and ts.unit_id=p.unit and lower(trim(ts.name))=lower(trim(inc->>'name'))
 join jsonb_array_elements(d->'extras') ex on ex->>'id'=ts.id::text)
 or (lower(item->>'name') like 'com café da manhã%' and exists(select from public.nexus_hotel_tariff_services ts join jsonb_array_elements(d->'extras') ex on ex->>'id'=ts.id::text where ts.organization_id=p.org and ts.unit_id=p.unit and lower(trim(ts.name))='café da manhã')) then restricted:=true;continue;end if;
 has_offer:=true;
 sig:=md5(jsonb_build_array(p.unit,p.revision,q-'room'-'quote',item->>'id',extra,cat,adults,kids)::text);
 if not sig=any(variants) then
 offers:=offers||jsonb_build_object('key',sig,'label',item->>'name','quote',q,'args',args||jsonb_build_object('daily_variant',item->>'id'));
 variants:=array_append(variants,sig);
 end if;
 exit when quick;
 end loop;
 if has_offer then seen:=seen+1;end if;
 exit when quick and least(seen,quota)>=2 or quick and seen=1 and quota=1;
 end loop;
 perform set_config('plenium.online','off',true);
 return jsonb_build_object('offers',offers,'count',case when (c->>'showCount')::boolean then least(seen,quota) end,
 'state',case when seen=0 then case when restricted then 'restricted' else 'full' end when least(seen,quota)=1 then 'limited' else 'free' end);
end $$;
create or replace function public.nexus_hotel_online(p_actor uuid,p_unit uuid,p_slug text,p_data jsonb,p_client text)
returns jsonb language plpgsql set search_path=pg_catalog,public set lock_timeout='5s'
as $$
<<person113>>
declare
 p nexus_hotel_online_pages; t nexus_hotel_online_requests; op text:=p_data->>'op'; internal boolean:=p_actor is not null;
 ctx jsonb; o uuid; u uuid; actor uuid; tier int; c jsonb; catalog jsonb; brand jsonb; stats jsonb; history jsonb;
 d jsonb:=p_data->'search'; inv jsonb; opt jsonb; q jsonb; args jsonb; person jsonb; guestid uuid; booked uuid;
 why text:=nullif(trim(p_data->>'reason'),''); detail113 text; receipt jsonb; total_hits int; key113 text; step int;
 calendar jsonb:='[]'; expires113 timestamptz; secret113 text:=p_data->>'secret'; newstate text; automatic boolean; cat114 jsonb; method114 text; cash114 jsonb; amt114 numeric;
begin
 if internal then
 if op not in ('admin','save','approve','reject','link','proof') then raise exception 'Operação inválida';end if;
 actor:=p_actor;u:=p_unit;
 else
 if op not in ('open','calendar','search','hold','submit','report','status','cancel') or p_client is null then raise exception 'Canal inválido';end if;
 key113:=p_client||case when op='hold' then 'H' else 'Q' end;
 delete from nexus_hotel_online_limits where until_at<now() and bucket<>key113;
 insert into nexus_hotel_online_limits as l values(key113,now()+case when op='hold' then interval '15 minutes' else interval '1 minute' end,1)
 on conflict(bucket) do update set hits=case when l.until_at<now() then 1 else l.hits+1 end,until_at=case when l.until_at<now() then excluded.until_at else l.until_at end returning hits into total_hits;
 if total_hits>(case when op='hold' then 5 else 60 end) then return '{"error":"limit"}';end if;
 select * into p from nexus_hotel_online_pages where slug=p_slug;
 if p.unit is null then return '{"error":"closed"}';end if;
 actor:=p.manager;u:=p.unit;
 end if;
 ctx:=public.nexus_hotel_access_context(actor);o:=(ctx->>'organization_id')::uuid;
 select max(case j->>'code' when 'RESERVAS_CORE' then 1 when 'RESERVAS_ECO' then 2 when 'RESERVAS_INTEGRA' then 3 end) into tier from jsonb_array_elements(ctx->'products') j;
 if tier is null and not internal then return '{"error":"closed"}';end if;
 if tier is null or o is null or coalesce(ctx->>'role','') not in ('MANAGER','CLIENT_ADMIN')
 or not exists(select from jsonb_array_elements(ctx->'units') j where j->>'id'=u::text) then raise exception 'Gestão não autorizada';end if;
 if not internal and tier<3 and exists(select from nexus_hotel_online_pages where org=o and unit<>u and config->>'enabled'='true') and op not in ('status','cancel') then return '{"error":"closed"}';end if;
 if op='save' then perform pg_advisory_xact_lock(hashtextextended(o::text,113));end if;
 if op in ('hold','submit','report','link','approve','reject','cancel','save') then
 select * into p from nexus_hotel_online_pages where unit=u and org=o for update;
 else select * into p from nexus_hotel_online_pages where unit=u and org=o;end if;
 c:=p.config;
 if not internal and (p.slug is distinct from p_slug or actor is distinct from p.manager or
 (op not in ('status','cancel') and not coalesce(c @> '{"enabled":true,"published":true}',false))) then return '{"error":"closed"}';end if;
 if op in ('admin','open','save') then
 brand:=public.nexus_hotel_identity(o,u,actor,'{"op":"resolve"}');
 select jsonb_build_object('categories',coalesce((select jsonb_agg(x order by x.name) from
 (select category name,count(*) quota,max(capacity) capacity from nexus_hotel_rooms where organization_id=o and unit_id=u and active and category is not null group by category)x),'[]'),
 'plans',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name) order by name) from nexus_hotel_tariff_plans where organization_id=o and unit_id=u and active and not template_pending),'[]'),
 'variants',coalesce((select jsonb_agg(distinct jsonb_build_object('id',case when m.id is null then 'row:'||s.id else 'id:'||m.id end,'name',coalesce(m.name,s.name)))
 from nexus_hotel_tariff_settings s left join nexus_hotel_tariff_settings m on m.organization_id=o and m.unit_id=u and m.kind='modality' and m.active and m.id::text=s.config->>'modality_id'
 where s.organization_id=o and s.unit_id=u and s.active and s.kind='price' and (m.id is not null or s.config->>'modality_id' is null)),'[]'),
 'services',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name) order by name) from nexus_hotel_tariff_services where organization_id=o and unit_id=u and active),'[]')) into catalog;
 if op='open' then
 return jsonb_build_object('config',c,'logo',brand->'logo','catalog',catalog,'today',(now() at time zone (public.nexus_hotel_policy_value(o,u)->>'timezone'))::date);
 elsif op='save' then
 c:=p_data->'config';
 if exists(select from unnest(array['direct','card']) field where c?field and jsonb_typeof(c->field)<>'boolean') then raise exception 'Configuração de pagamento inválida';end if;
 if c @> '{"direct":true}' then
 if not (c @> '{"auto":false,"manualHold":true}') or (tier<2 and c @> '{"card":true}') or exists(select from unnest(array['beneficiary','city','keyType','keyValue']) k where nullif(trim(c->>k),'') is null) then raise exception 'Confira configuração do pagamento direto.';end if;
 end if;
 if p_data->>'revision' is distinct from coalesce(p.revision,0)::text then raise exception 'Recarregue a configuração.';end if;
 if tier<3 and exists(select from nexus_hotel_online_pages where org=o and unit<>u and config->>'enabled'='true') and c->>'enabled'='true' then raise exception 'Apenas uma unidade neste plano.';end if;
 if coalesce(c->>'slug','')!~'^[a-z0-9][a-z0-9-]{2,62}$' or c->>'paymentMode' is distinct from 'none'
 or not (c ?& array['minLead','maxLead','minStay','maxStay','minutes','discount','categories','plans','services','variants','blocked'])
 or exists(select from unnest(array['minLead','maxLead','minStay','maxStay','minutes','discount']) field where coalesce(c->>field,'')!~'^[0-9]{1,5}$')
 or (c->>'minLead')::int>(c->>'maxLead')::int or (c->>'minStay')::int<1 or (c->>'maxStay')::int not between (c->>'minStay')::int and 365
 or exists(select from unnest(array['enabled','published','auto','showCount','manualHold']) k where c?k and jsonb_typeof(c->k)<>'boolean')
 or exists(select from unnest(array['categories','plans','variants','blocked','services']) k where jsonb_typeof(c->k)<>'array')
 or exists(select from jsonb_array_elements(c->'categories') x group by x->>'name' having count(*)>1)
 or (c->>'minutes')::int not between 2 and 1440 or (c->>'discount')::int>99
 or exists(select from jsonb_array_elements(c->'blocked') b where (b->>'end')::date<(b->>'start')::date or b->>'start' is null or b->>'end' is null)
 then raise exception 'Confira endereço, prazos, datas e desconto.';end if;
 if c->>'enabled'='true' and (
 exists(select from unnest(array['name','contacts','cancel','payment']) field where nullif(trim(c->>field),'') is null)
 or exists(select from unnest(array['categories','plans','variants']) field where coalesce(jsonb_array_length(c->field),0)=0)
 or exists(select from jsonb_array_elements(c->'categories') x where not exists(select from jsonb_array_elements(catalog->'categories') y where x->>'name'=y->>'name' and (x->>'quota')::int between 1 and (y->>'quota')::int))
 or exists(select from unnest(array['plans','variants','services']) field cross join lateral jsonb_array_elements_text(c->field) v where not exists(select from jsonb_array_elements(catalog->field) y where y->>'id'=v)))
 then raise exception 'Confira categorias, quantidades, tarifas, modalidades, serviços e condições.';end if;
 if p.slug<>c->>'slug' and exists(select from nexus_hotel_online_requests where org=o and unit=u and (expires>now() or state='confirmed')) then raise exception 'Endereço vinculado a solicitações ou vouchers.';end if;
 if c->>'enabled'='true' and not exists(select from nexus_hotel_classifications where organization_id=o and kind='channel' and name='Página pública' and unit_id is null) then
 insert into nexus_hotel_classifications(organization_id,kind,name,position) values(o,'channel','Página pública',12) on conflict do nothing;
 end if;
 insert into nexus_hotel_online_pages as pg(org,unit,slug,manager,config) values(o,u,c->>'slug',actor,c)
 on conflict(unit) do update set config=c,slug=excluded.slug,manager=actor,revision=pg.revision+1,changed=now() where pg.org=o;
 return '{"ok":true}';
 end if;
 select jsonb_agg(x) into history from (select id,arrival,departure,category,created,expires,due,method,reported,link,proof is not null has_proof,nexus_hotel_online_requests.person,quote->>'preparation' prep,coalesce(quote->'grand_total',quote->'total') amount,decided_by,decided_at,note,
 case when state='pending' and expires<=now() then 'expired' else state end state from nexus_hotel_online_requests where org=o and unit=u and nexus_hotel_online_requests.person is not null order by (state='pending' and expires>now()) desc,created desc,id limit 50 offset coalesce((p_data->>'offset')::int,0))x;
 if tier>=2 then
 select jsonb_agg(x) into stats from (select b.unit_id,case when req113.id is not null then 'Página pública' when exists(select from nexus_hotel_offers h where h.org=o and h.unit=b.unit_id and h.reservation=b.id) then 'Comercial' else 'Recepção' end channel,count(*) qty
 from nexus_hotel_reservations b left join nexus_hotel_online_requests req113 on req113.reservation=b.id and req113.org=o and req113.unit=b.unit_id
 where b.organization_id=o and (b.unit_id=u or tier=3 and exists(select from jsonb_array_elements(ctx->'units') j where j->>'id'=b.unit_id::text)) and b.status in ('reserved','occupied','checkout') group by 1,2)x;
 end if;
 return jsonb_build_object('catalog',catalog,'name',brand->'name','revision',coalesce(p.revision,0),'config',c,'history',history,'stats',stats);
 end if;
 if op='search' then return public.nexus_online_inventory(p,d);
 elsif op='calendar' then
 for step in 0..6 loop
 if p_data @> '{"overview":true}' then
 for cat114 in select value from jsonb_array_elements(c->'categories') loop
 inv:=public.nexus_online_inventory(p,d||jsonb_build_object('category',cat114->>'name','arrival',(d->>'arrival')::date+step,'departure',(d->>'arrival')::date+step+(c->>'minStay')::int),true);
 exit when inv->>'state' in ('limited','free');
 end loop;
 else
 inv:=public.nexus_online_inventory(p,d||jsonb_build_object('arrival',(d->>'arrival')::date+step,'departure',(d->>'departure')::date+step),true);
 end if;calendar:=calendar||jsonb_build_array(inv->'state');
 end loop;return jsonb_build_object('days',calendar);
 end if;
 if internal then select * into t from nexus_hotel_online_requests where org=o and unit=u and id=(p_data->>'id')::uuid for update;
 if op='proof' then return jsonb_build_object('proof',t.proof);end if;
 if t.id is null or t.state<>'pending' or t.expires<=clock_timestamp() then raise exception 'Solicitação encerrada ou expirada. Atualize a lista.';end if;
 else
 if coalesce(secret113,'')!~'^[a-f0-9]{64}$' then raise exception 'Chave inválida';end if;
 if op='status' then select * into t from nexus_hotel_online_requests where org=o and unit=u and secret=secret113;
 else select * into t from nexus_hotel_online_requests where org=o and unit=u and secret=secret113 for update;end if;
 end if;
 if t.id is null and op='hold' then
 if exists(select from nexus_hotel_online_requests where org=o and unit=u and fingerprint=p_client and (state='holding' or state='pending' and terms->>'manualHold'='true') and expires>now()) then return '{"error":"active"}';end if;
 inv:=public.nexus_online_inventory(p,d);
 select x into opt from jsonb_array_elements(inv->'offers') x where x->>'key'=p_data->>'key';
 if opt is null then return '{"error":"changed"}';end if;
 args:=opt->'args';
 perform 1 from nexus_hotel_rooms where id=(args->>'room')::uuid and organization_id=o and unit_id=u and active for update;
 inv:=public.nexus_online_inventory(p,d||jsonb_build_object('assigned',args->'room'));
 select x into opt from jsonb_array_elements(inv->'offers') x where x->>'key'=p_data->>'key';
 if opt is null then return '{"error":"changed"}';end if;
 q:=opt->'quote';
 expires113:=least(clock_timestamp()+make_interval(mins=>(c->>'minutes')::int),(q->>'planned_checkin_at')::timestamptz);
 insert into nexus_hotel_online_requests(secret,org,unit,room,category,arrival,departure,expires,state,fingerprint,args,quote,terms)
 values(secret113,o,u,(args->>'room')::uuid,d->>'category',(args->>'arrival')::date,(args->>'departure')::date,expires113,'holding',p_client,args,q,
 (c-array['categories','blocked','services','plans','variants'])||jsonb_build_object('search',d,'key',opt->'key','label',opt->'label')) returning * into t;
 elsif t.id is null then return '{"error":"missing"}';
 elsif t.state in ('holding','pending') and t.expires<=clock_timestamp() then
 t.state:='expired';
 elsif op='link' then
 if t.method is distinct from 'card' or t.link is not null or tier<2 or coalesce(p_data->>'link','')!~'^https://[^[:space:]]{5,}$' or length(p_data->>'link')>2048 then raise exception 'Link inválido ou já informado';end if;
 update nexus_hotel_online_requests set link=p_data->>'link',events=events||jsonb_build_object('op',op,'actor',actor,'at',now()) where id=t.id;
 return '{"ok":true}';
 elsif op='report' then
 if t.state<>'pending' or t.due is null or (t.method='card' and t.link is null) then raise exception 'Pagamento indisponível';end if;
 if t.reported is null then
 update nexus_hotel_online_requests set reported=now(),proof=nullif(p_data->>'proof',''),expires=least((t.quote->>'planned_checkin_at')::timestamptz,greatest(t.expires,now()+interval '30 minutes')),events=events||jsonb_build_object('op',op,'at',now()) where id=t.id returning * into t;
 end if;
 elsif op='cancel' and t.reported is not null then raise exception 'Procure a recepção';
 elsif op='cancel' and t.state in ('holding','pending') or op='reject' and t.state='pending' then
 update nexus_hotel_online_requests set events=events||jsonb_build_object('at',now(),'op',op,'actor',p_actor),state=case when internal then 'rejected' else 'cancelled' end,decided_by=p_actor,decided_at=now(),note=why where id=t.id returning * into t;
 elsif op='submit' and t.state='holding' or op='approve' and t.state='pending' then
 if t.terms @> '{"direct":true}' then
 if internal then
 if t.reported is null or t.due is null or (p_data->>'verified')::numeric is distinct from t.due then raise exception 'Confira o crédito no extrato antes de aprovar';end if;
 else
 if coalesce(p_data->>'fraction','') not in ('50','100') or coalesce(p_data->>'mode','') not in ('pix','card') or (p_data->>'mode'='card' and (tier<2 or not coalesce(t.terms @> '{"card":true}',false))) then raise exception 'Selecione sinal ou integral e forma de recebimento.';end if;
 amt114:=ceil(coalesce(t.quote->>'grand_total',t.quote->>'total')::numeric*(p_data->>'fraction')::int)/100;
 if amt114 is null or amt114<=0 then raise exception 'Valor inválido';end if;
 t.due:=amt114;t.method:=p_data->>'mode';
 end if;
 end if;
 person:=case when internal then t.person else p_data->'person' end;
 if not internal and (p_data->'accepted' is distinct from 'true'::jsonb or (t.quote->>'preparation'='B' and p_data->'ack' is distinct from 'true'::jsonb)
 or nullif(trim(person->>'name'),'') is null or coalesce(nullif(person->>'cpf',''),nullif(person->>'passport','')) is null or person->>'email' is null or person->>'phone' is null) then raise exception 'Dados incompletos';end if;
 if internal and not coalesce(c @> '{"enabled":true,"published":true}',false) then raise exception 'Página desativada.';end if;
 if internal and t.quote->>'preparation'='C' and why is null then raise exception 'Justifique a autorização.';end if;
 perform 1 from nexus_hotel_rooms where id=t.room and organization_id=o and unit_id=u and active for update;
 perform set_config('plenium.converting_offer',t.id::text,true);
 inv:=public.nexus_online_inventory(p,t.terms->'search'||jsonb_build_object('assigned',t.room));
 select x into opt from jsonb_array_elements(inv->'offers') x where x->>'key'=t.terms->>'key';
 if opt is null or clock_timestamp()>=t.expires then perform set_config('plenium.converting_offer','',true);return '{"error":"changed"}';end if;
 automatic:=internal or (not coalesce(t.terms @> '{"direct":true}',false) and t.terms @> '{"auto":true}' and coalesce(t.quote->>'preparation','')<>'C');
 if automatic then
 perform pg_advisory_xact_lock(hashtextextended(u::text||coalesce(nullif(person->>'cpf',''),person->>'passport'),113));
 select id into guestid from nexus_hotel_guests where organization_id=o and unit_id=u and
 (nullif(person->>'cpf','') is not null and regexp_replace(coalesce(nullif(cpf,''),document),'[^0-9]','','g')=person->>'cpf'
 or nullif(person->>'passport','') is not null and upper(trim(coalesce(nullif(passport,''),document)))=person->>'passport') order by id limit 1 for update;
 if guestid is not null and not exists(select from nexus_hotel_guests where id=guestid and active and lower(trim(name))=lower(trim(person->>'name'))) then
 if internal then raise exception 'Valide o documento e o nome no cadastro de hóspedes.';end if;
 automatic:=false;
 end if;
 end if;
 if automatic then
 if guestid is null then
 guestid:=gen_random_uuid();
 insert into nexus_hotel_guests(id,organization_id,unit_id,active,name,cpf,document,email,phone,passport)
 values(guestid,o,u,true,person->>'name',nullif(person->>'cpf',''),coalesce(nullif(person->>'cpf',''),person->>'passport'),person->>'email',person->>'phone',nullif(person->>'passport',''));
 end if;
 perform set_config('plenium.online','on',true);
 args:=t.args||jsonb_build_object('guest',guestid,'booking_channel_id',(select id from nexus_hotel_classifications where organization_id=o and kind='channel' and name='Página pública' and unit_id is null and active order by id limit 1));
 q:=public.nexus_hotel_operate(o,u,actor,'quote',args);
 if q-'occupancy'-'quote' is distinct from t.quote-'occupancy'-'quote' then raise exception 'Cotação alterada';end if;
 args:=args||jsonb_build_object('quote',q->'quote');
 begin
 perform public.nexus_hotel_operate(o,u,actor,'reserve',args);
 exception when sqlstate 'P125B' then
 get stacked diagnostics detail113=PG_EXCEPTION_DETAIL;
 if (detail113::jsonb->>'mode') is distinct from t.quote->>'preparation' or t.quote->>'preparation' not in ('B','C') or (not internal and t.quote->>'preparation'='C') then raise;end if;
 perform public.nexus_hotel_operate(o,u,actor,'reserve',args||jsonb_build_object('preparation',jsonb_build_object('confirmed',true,'token',detail113::jsonb->>'token','reason',why)));
 end;
 select id into strict booked from nexus_hotel_reservations where organization_id=o and unit_id=u and room_id=t.room and guest_id=guestid and arrival=t.arrival and departure=t.departure and status='reserved';
 if t.due is not null then
 cash114:=public.nexus_hotel_finance(o,u,actor,'cash_list','{}');
 select k into method114 from jsonb_each_text(cash114->'methods') m(k,v) where
 case when t.method='pix' then lower(k)='pix' or lower(v)='pix' else lower(k) in ('credit','credit_card') or lower(v) in ('crédito','cartão de crédito','cartão crédito') end limit 1;
 if method114 is null then raise exception 'Forma de pagamento indisponível no caixa';end if;
 perform public.nexus_hotel_finance(o,u,actor,'payment',jsonb_build_object('reservation',booked,'request_id',t.id,'amount',t.due,'method',method114,'date',(now() at time zone 'America/Bahia')::date,'payer',person->>'name','reference',left(replace(t.id::text,'-',''),25),'notes','Reserva online • recebimento conferido'));
 cash114:=public.nexus_hotel_finance(o,u,actor,'account',jsonb_build_object('reservation',booked));
 if (cash114->>'paid')::numeric is distinct from t.due then raise exception 'Lançamento não conciliado. Confira o caixa.';end if;
 end if;
 person:=person||jsonb_build_object('guestId',guestid);newstate:='confirmed';
 else newstate:='pending';end if;
 if clock_timestamp()>=t.expires then raise exception 'Prazo encerrado';end if;
 update nexus_hotel_online_requests set due=t.due,method=t.method,person=person113.person,state=newstate,reservation=booked,decided_by=p_actor,decided_at=now(),note=why,
 events=events||jsonb_build_object('at',now(),'op',op,'actor',p_actor,'accepted',p_data->'accepted','ack',p_data->'ack','state',newstate)
 where id=t.id returning * into t;
 end if;
 perform set_config('plenium.converting_offer','',true);perform set_config('plenium.online','off',true);
 if t.state='confirmed' then
 if exists(select from nexus_hotel_reservations where id=t.reservation and organization_id=o and unit_id=u and status in ('reserved','occupied') and (t.person->>'guestId' is null or guest_id::text=t.person->>'guestId')) then
 receipt:=public.nexus_hotel_sales(o,u,actor,jsonb_build_object('op','voucher','reservation',t.reservation,'request',gen_random_uuid()));
 elsif exists(select from nexus_hotel_reservations where id=t.reservation and organization_id=o and unit_id=u and status='checkout') then t.state:='completed';else t.state:='cancelled';end if;
 end if;
 return jsonb_build_object('reference',left(replace(t.id::text,'-',''),25),'due',t.due,'reported',t.reported,'link',t.link,'method',t.method,'state',t.state,'expires',t.expires,'terms',t.terms,'category',t.category,'quote',t.quote,'voucher',receipt,'name',t.person->'name');
end $$;
revoke all on function public.nexus_hotel_online,public.nexus_online_inventory from public,anon,authenticated;
grant execute on function public.nexus_hotel_online,public.nexus_online_inventory to service_role;
notify pgrst,'reload schema';
commit;
