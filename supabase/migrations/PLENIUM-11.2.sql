begin;
set local lock_timeout='8s';
-- A configuração padrão permanece na fonte que atende às versões anteriores.
create table if not exists public.nexus_hotel_profiles(
 id uuid primary key default gen_random_uuid(), organization_id uuid not null,unit_id uuid not null,
 name text not null check(length(trim(name)) between 1 and 100), description text check(length(description)<=500),
 enabled boolean not null default true, revision bigint not null default 1,
 params jsonb, check(params is not null or enabled),check(not(params?'timezone')),
 unique(organization_id,unit_id,id),
 foreign key(organization_id,unit_id) references public.nexus_hotel_unit_policy(organization_id,unit_id)
);
create unique index if not exists nexus_one_default on public.nexus_hotel_profiles(organization_id,unit_id) where params is null;
create unique index if not exists nexus_profile_label on public.nexus_hotel_profiles(organization_id,unit_id,lower(trim(name)));
alter table public.nexus_hotel_profiles enable row level security;
revoke all on public.nexus_hotel_profiles from public,anon,authenticated;
grant select,insert,update,delete on public.nexus_hotel_profiles to service_role;
insert into public.nexus_hotel_profiles(organization_id,unit_id,name)
 select p.organization_id,p.unit_id,coalesce(nullif(left(trim(u.name),100),''),'Padrão')
 from public.nexus_hotel_unit_policy p join public.nexus_organization_units u on (u.organization_id,u.id)=(p.organization_id,p.unit_id)
 on conflict do nothing;
do $$ declare t text;begin
 foreach t in array array['nexus_hotel_tariff_plans','nexus_hotel_tariff_settings'] loop
 execute format('alter table public.%I add column if not exists policy_id uuid,add column if not exists policy_default boolean not null default false',t);
 if not exists(select from pg_constraint where conrelid=('public.'||t)::regclass and conname='hotel_profile_fk') then
 execute format('alter table public.%I add constraint hotel_profile_fk foreign key(organization_id,unit_id,policy_id) references public.nexus_hotel_profiles(organization_id,unit_id,id)',t);
 end if;
 end loop;
end $$;
-- Reutiliza as validações da política instalada para as variantes sem gravar a padrão.
do $$ declare s text;begin
 s:=pg_get_functiondef('public.nexus_hotel_policy_manage(uuid,uuid,uuid,jsonb)'::regprocedure);
 if strpos(s,'_validate112')=0 then
 if strpos(s,'insert into public.nexus_hotel_unit_policy')=0 then raise exception 'Revisar função de política instalada';end if;
 execute replace(s,'insert into public.nexus_hotel_unit_policy',$x$if p_data->>'_validate112'='true' then return jsonb_build_object('config',cfg);end if;
 insert into public.nexus_hotel_unit_policy$x$);
 end if;
end $$;

create or replace function public.nexus_hotel_profiles_manage(p_org uuid,p_unit uuid,p_actor uuid,p_data jsonb)
returns jsonb language plpgsql set search_path=pg_catalog,public as $$
declare ctx jsonb:=public.nexus_hotel_access_context(p_actor); multi boolean; base jsonb; cfg jsonb; result jsonb;
 op text:=coalesce(p_data->>'op','list'); key uuid:=nullif(p_data->>'id','')::uuid; prev public.nexus_hotel_profiles;
 nm text:=trim(p_data->>'name'); descr text:=nullif(trim(p_data->>'description'),''); why text:=left(trim(p_data->>'gap_reason'),500);
begin
 if ctx->>'organization_id' is distinct from p_org::text or coalesce(ctx->>'role','') not in ('CLIENT_ADMIN','MANAGER')
 or not exists(select from jsonb_array_elements(ctx->'units') j where j->>'id'=p_unit::text)
 or not exists(select from jsonb_array_elements(ctx->'products') j where j->>'code' in ('HOTELARIA_CORE','HOTELARIA_ECO','HOTELARIA_INTEGRA')) then raise exception 'Unidade ou perfil sem autorização.';end if;
 multi:=exists(select from jsonb_array_elements(ctx->'products') j where j->>'code' in ('HOTELARIA_ECO','HOTELARIA_INTEGRA'));
 if op<>'list' then
 perform 1 from public.nexus_organization_units where organization_id=p_org and id=p_unit and active for update;
 if not found then raise exception 'Unidade inválida.';end if;
 end if;
 result:=public.nexus_hotel_policy_manage(p_org,p_unit,p_actor,'{}');base:=result->'config';
 if op='list' then
 return result||jsonb_build_object('multi',multi,'profiles',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'description',description,'active',enabled,'standard',params is null,'revision',revision,'config',coalesce(params,base-'timezone')) order by params is null desc,name)
 from public.nexus_hotel_profiles where organization_id=p_org and unit_id=p_unit and (multi or params is null)),'[]'));
 end if;
 if key is null and p_data->>'new'='true' and not exists(select from public.nexus_hotel_profiles where organization_id=p_org and unit_id=p_unit and params is null) then raise exception 'Configure a política padrão primeiro.';end if;
 if key is not null then
 select * into prev from public.nexus_hotel_profiles where organization_id=p_org and unit_id=p_unit and id=key for update;
 if not found or prev.revision is distinct from (p_data->>'revision')::bigint then raise exception 'Cadastro alterado. Reabra a política.';end if;
 elsif op<>'save' then raise exception 'Selecione a política.';end if;
 if not multi and (op<>'save' or prev.params is not null or key is null and exists(select from public.nexus_hotel_profiles where organization_id=p_org and unit_id=p_unit)) then raise exception 'Recurso exclusivo do ECO e INTEGRA.';end if;
 if op='save' then
 if coalesce(nm,'')='' or jsonb_typeof(p_data->'config') is distinct from 'object' then raise exception 'Informe o nome e os parâmetros.';end if;
 cfg:=p_data->'config';
 if cfg-array['checkin','checkout','cleaning_minutes','notice_days','early','late','early_minutes','late_minutes','early_service','late_service','admin_required','exceptions','timezone']<>'{}' then raise exception 'Parâmetro inválido.';end if;
 if key is null and exists(select from public.nexus_hotel_profiles where organization_id=p_org and unit_id=p_unit) then
 if not multi or p_data->>'new' is distinct from 'true' then raise exception 'Reabra a política padrão.';end if;
 prev.params:='{}';
 end if;
 if prev.params is not null then cfg:=jsonb_build_object('early_service','','late_service','')||cfg||jsonb_build_object('timezone',base->'timezone');end if;
 cfg:=(public.nexus_hotel_policy_manage(p_org,p_unit,p_actor,jsonb_build_object('config',cfg,'gap_reason',why,'_validate112',prev.params is not null))->'config')-'timezone';
 if prev.params is null then cfg:=null;end if;
 if key is null then
 insert into public.nexus_hotel_profiles(organization_id,unit_id,name,description,params) values(p_org,p_unit,nm,descr,cfg) returning id into key;
 else
 update public.nexus_hotel_profiles set name=nm,description=descr,params=cfg,revision=revision+1 where id=key;
 end if;
 elsif op='default' and prev.enabled and prev.params is not null then
 perform public.nexus_hotel_policy_manage(p_org,p_unit,p_actor,jsonb_build_object('config',jsonb_build_object('early_service','','late_service','')||prev.params,'gap_reason',why));
 update public.nexus_hotel_profiles set params=base-'timezone',revision=revision+1 where organization_id=p_org and unit_id=p_unit and params is null;
 update public.nexus_hotel_profiles set params=null,revision=revision+1 where id=key;
 elsif op in ('disable','delete','enable') and prev.params is not null then
 if op<>'enable' and (exists(select from public.nexus_hotel_tariff_settings where policy_id=key) or exists(select from public.nexus_hotel_tariff_plans where policy_id=key)) then raise exception 'Altere os vínculos tarifários primeiro.';end if;
 if op='delete' then
 if exists(select from public.nexus_hotel_reservations where organization_id=p_org and unit_id=p_unit and lodging_policy::text like '%'||key::text||'%')
 or exists(select from public.nexus_hotel_offers where org=p_org and unit=p_unit and snapshot::text like '%'||key::text||'%') then raise exception 'Política vinculada ao histórico. Desative-a.';end if;
 delete from public.nexus_hotel_profiles where id=key;
 else update public.nexus_hotel_profiles set enabled=op='enable',revision=revision+1 where id=key;end if;
 else raise exception 'Ação inválida. Mantenha uma política padrão ativa.';end if;
 insert into public.nexus_hotel_catalog_audit(organization_id,unit_id,actor,kind,record_id,action)
 values(p_org,p_unit,p_actor,'lodging_policy',key,jsonb_build_object('event',op,'before',prev,'after',(select to_jsonb(t) from public.nexus_hotel_profiles t where t.id=key),'reason',why)::text);
 return public.nexus_hotel_profiles_manage(p_org,p_unit,p_actor,'{}');
end $$;
create or replace function public.nexus_hotel_bind_profile(p_org uuid,p_unit uuid,p_actor uuid,target uuid,kind_in text,ref text)
returns void language plpgsql set search_path=pg_catalog,public as $$
declare ctx jsonb:=public.nexus_hotel_access_context(p_actor);pid uuid; direct boolean:=ref='default';
begin
 if ref is null then return;end if;
 if ctx->>'organization_id' is distinct from p_org::text or coalesce(ctx->>'role','') not in ('CLIENT_ADMIN','MANAGER')
 or not exists(select from jsonb_array_elements(ctx->'units') j where j->>'id'=p_unit::text)
 or not exists(select from jsonb_array_elements(ctx->'products') j where j->>'code' in ('HOTELARIA_ECO','HOTELARIA_INTEGRA')) then raise exception 'Vínculo de política não autorizado.';end if;
 if ref not in ('','default') then
 select id into pid from public.nexus_hotel_profiles where organization_id=p_org and unit_id=p_unit and id=ref::uuid and enabled for share;
 if not found then raise exception 'Política inativa ou de outra unidade.';end if;
 end if;
 if kind_in='plan' then
 update public.nexus_hotel_tariff_plans set policy_id=pid,policy_default=false where id=target and organization_id=p_org and unit_id=p_unit;
 else
 update public.nexus_hotel_tariff_settings set policy_id=pid,policy_default=direct where id=target and organization_id=p_org and unit_id=p_unit and kind=kind_in and kind in ('period','package');
 end if;
 if not found then raise exception 'Tarifa, vigência ou pacote inválido.';end if;
 insert into public.nexus_hotel_catalog_audit(organization_id,unit_id,actor,kind,record_id,action) values(p_org,p_unit,p_actor,'lodging_policy',target,jsonb_build_object('binding',kind_in,'policy',ref)::text);
end $$;
create or replace function public.nexus_hotel_edge(p_org uuid,p_unit uuid,n jsonb,advanced boolean)
returns jsonb language plpgsql stable set search_path=pg_catalog,public as $$
declare k text; pid uuid; direct boolean; src text:='unit'; base jsonb:=public.nexus_hotel_policy_value(p_org,p_unit); row_cfg public.nexus_hotel_profiles;
begin
 if advanced then
 foreach k in array array['package','period','plan'] loop
 if nullif(n->>k,'') is null then continue;end if;
 if k='plan' then select policy_id,policy_default into pid,direct from public.nexus_hotel_tariff_plans where organization_id=p_org and unit_id=p_unit and id::text=n->>k;
 else select policy_id,policy_default into pid,direct from public.nexus_hotel_tariff_settings where organization_id=p_org and unit_id=p_unit and kind=k and id::text=n->>k;end if;
 if pid is not null or direct then src:=k;exit;end if;
 end loop;
 end if;
 select * into row_cfg from public.nexus_hotel_profiles where organization_id=p_org and unit_id=p_unit and enabled and (case when pid is null then params is null else id=pid end);
 if not found and pid is not null then raise exception 'Política indisponível. Revise o vínculo da tarifa.';end if;
 return coalesce(row_cfg.params,base)||jsonb_build_object('timezone',base->'timezone','source',src,'profile',row_cfg.id,'revision',row_cfg.revision,'label',row_cfg.name,'instructions',row_cfg.description);
end $$;
create or replace function public.nexus_hotel_resolve(p_org uuid,p_unit uuid,nights jsonb,advanced boolean,prior jsonb default null)
returns jsonb language plpgsql stable set search_path=pg_catalog,public as $$
declare first_edge jsonb; last_edge jsonb; package_night jsonb;
begin
 if advanced then
 select n into package_night from jsonb_array_elements(nights) n join public.nexus_hotel_tariff_settings s on s.organization_id=p_org and s.unit_id=p_unit and s.id::text=n->>'package' and s.kind='package' and (s.policy_id is not null or s.policy_default) limit 1;
 end if;
 first_edge:=coalesce(prior->'entry_policy',prior,public.nexus_hotel_edge(p_org,p_unit,coalesce(package_night,nights->0),advanced));
 last_edge:=public.nexus_hotel_edge(p_org,p_unit,coalesce(package_night,nights->-1),advanced);
 if first_edge->>'timezone' is distinct from last_edge->>'timezone' then raise exception 'Fuso de entrada e saída incompatível.';end if;
 return first_edge||jsonb_build_object('entry_policy',first_edge,'exit_policy',last_edge,'checkout',last_edge->'checkout',
 'cleaning_minutes',last_edge->'cleaning_minutes','late',last_edge->'late','late_minutes',last_edge->'late_minutes','late_service',last_edge->'late_service',
 'exceptions',coalesce((first_edge->>'exceptions')::boolean,false) or coalesce((last_edge->>'exceptions')::boolean,false));
end $$;

-- Uma retenção utiliza a opção aprovada, incluindo o intervalo após a saída.
create or replace function public.nexus_hotel_hold_guard(o uuid,u uuid,r uuid,a timestamptz,z timestamptz,pol jsonb)
returns void language plpgsql set search_path=pg_catalog,public as $$
begin
 if exists(select from public.nexus_hotel_holds(o,u) h
 join lateral (select snapshot d,approved i from public.nexus_hotel_offers where org=o and unit=u and number=h.offer order by rev desc limit 1) s on true
 cross join lateral (select d->'options'->i->'quote' q) t
 where h.room=r and h.offer::text is distinct from current_setting('plenium.converting_offer',true)
 and a<coalesce((q->>'planned_checkout_at')::timestamptz,(h.departure+(d->>'checkout')::time) at time zone (d->>'zone'))+make_interval(mins=>coalesce((q#>>'{lodging_policy,cleaning_minutes}')::int,(pol->>'cleaning_minutes')::int,0))
 and z+make_interval(mins=>(pol->>'cleaning_minutes')::int)>coalesce((q->>'planned_checkin_at')::timestamptz,(h.arrival+(d->>'checkin')::time) at time zone (d->>'zone')))
 then raise exception 'Pré-reserva incompatível com o horário ou a preparação.';end if;
end $$;

do $$ declare src text:=pg_get_functiondef('public.nexus_hotel_tariff_plan(uuid,uuid,uuid,text,jsonb)'::regprocedure);begin
 if strpos(src,'/* profiles112 */')>0 then return;end if;
 if strpos(src,$old$period_config:=(item-'id'-'active')$old$)=0 then raise exception 'Definição incompatível de tariff_plan, ponto 1. Migração interrompida.';end if;
 src:=replace(src,$old$period_config:=(item-'id'-'active')$old$,$new$/* profiles112 */ period_config:=(item-'id'-'active'-'policyRef')$new$);
 if strpos(src,$old$if coalesce((item->>'active')$old$)=0 then raise exception 'Definição incompatível de tariff_plan, ponto 2. Migração interrompida.';end if;
 src:=replace(src,$old$if coalesce((item->>'active')$old$,$new$perform public.nexus_hotel_bind_profile(p_org,p_unit,p_actor,(resulting->>'id')::uuid,'period',item->>'policyRef');
 if coalesce((item->>'active')$new$);
 if strpos(src,$old$return jsonb_build_object('ok',true,'id',rid);$old$)=0 then raise exception 'Definição incompatível de tariff_plan, ponto 3. Migração interrompida.';end if;
 src:=replace(src,$old$return jsonb_build_object('ok',true,'id',rid);$old$,$new$if p_action in ('create','edit') then perform public.nexus_hotel_bind_profile(p_org,p_unit,p_actor,rid,'plan',p_data->>'policyRef');end if;
 return jsonb_build_object('ok',true,'id',rid);$new$);
 execute src;end $$;

do $$ declare src text:=pg_get_functiondef('public.nexus_hotel_tariff_settings_manage(uuid,uuid,uuid,text,jsonb)'::regprocedure);begin
 if strpos(src,'/* profiles112 */')>0 then return;end if;
 if strpos(src,$old$values(p_org,p_unit,p_actor,'tariff_'||k,rid,p_action);$old$)=0 then raise exception 'Definição incompatível de tariff_settings_manage, ponto 1. Migração interrompida.';end if;
 src:=replace(src,$old$values(p_org,p_unit,p_actor,'tariff_'||k,rid,p_action);$old$,$new$/* profiles112 */ values(p_org,p_unit,p_actor,'tariff_'||k,rid,p_action);
 if k='package' and p_action in ('create','edit') then perform public.nexus_hotel_bind_profile(p_org,p_unit,p_actor,rid,k,p_data->>'policyRef');end if;$new$);
 execute src;end $$;

do $$ declare src text:=pg_get_functiondef('public.nexus_hotel_schedule_guard(uuid,uuid,uuid,uuid,timestamptz,timestamptz,jsonb)'::regprocedure);begin
 if strpos(src,'/* profiles112 */')>0 then return;end if;
 if strpos(src,$old$if p_in is null$old$)=0 then raise exception 'Definição incompatível de schedule_guard, ponto 1. Migração interrompida.';end if;
 src:=replace(src,$old$if p_in is null$old$,$new$/* profiles112 */ perform public.nexus_hotel_hold_guard(p_org,p_unit,p_room,p_in,p_out,p_policy);
 if exists(select 1 from public.nexus_hotel_reservations hist where hist.organization_id=p_org and hist.unit_id=p_unit and hist.room_id=p_room and hist.status='checkout'
 and hist.actual_checkout_at<=p_out and hist.actual_checkout_at+make_interval(mins=>(hist.lodging_policy->>'cleaning_minutes')::int)>p_in)
 then raise exception 'Tempo de preparação pendente após saída efetiva.'; end if;
 if p_in is null$new$);
 if strpos(src,'nexus_hotel_work_assert_available')=0 then
 src:=replace(src,'/* profiles112 */','/* profiles112 */ perform public.nexus_hotel_work_assert_available(p_org,p_unit,p_room,p_in,p_out);');
 end if;
 execute src;end $$;

do $$ declare src text:=pg_get_functiondef('public.nexus_hotel_work_after_checkout()'::regprocedure);begin
 if strpos(src,'/* profiles112 */')>0 then return;end if;
 if strpos(src,$old$coalesce((template.config->>'minutes')::integer,(public.nexus_hotel_policy_value(new.organization_id,new.unit_id)->>'cleaning_minutes')::integer,60)$old$)=0 then raise exception 'Definição incompatível de work_after_checkout, ponto 1. Migração interrompida.';end if;
 src:=replace(src,$old$coalesce((template.config->>'minutes')::integer,(public.nexus_hotel_policy_value(new.organization_id,new.unit_id)->>'cleaning_minutes')::integer,60)$old$,$new$/* profiles112 */ greatest(coalesce((template.config->>'minutes')::integer,(public.nexus_hotel_policy_value(new.organization_id,new.unit_id)->>'cleaning_minutes')::integer,60), (new.lodging_policy->>'cleaning_minutes')::integer)$new$);
 execute src;end $$;

do $$ declare src text:=pg_get_functiondef('public.nexus_hotel_operate(uuid,uuid,uuid,text,jsonb)'::regprocedure);begin
 if strpos(src,'/* profiles112 */')>0 then return;end if;
 if strpos(src,$old$in_at:=public.nexus_hotel_local_slot(a,policy,'checkin');$old$)=0 then raise exception 'Definição incompatível de operate, ponto 1. Migração interrompida.';end if;
 src:=replace(src,$old$in_at:=public.nexus_hotel_local_slot(a,policy,'checkin');$old$,$new$/* profiles112 */ if nullif(current_setting('plenium.approved_policy',true),'') is not null then
    policy:=current_setting('plenium.approved_policy')::jsonb;
   elsif amend is null or original.lodging_policy is null or original.arrival<>a or original.departure<>z
    or (select jsonb_agg(jsonb_build_array(night->'plan',night->'period',night->'package',night->'price') order by i) from jsonb_array_elements(original.tariff_nights) with ordinality t(night,i))
    is distinct from (select jsonb_agg(jsonb_build_array(night->'plan',night->'period',night->'package',night->'price') order by i) from jsonb_array_elements(quote->'nights') with ordinality t(night,i)) then
    policy:=public.nexus_hotel_resolve(p_org,p_unit,quote->'nights',exists(select from jsonb_array_elements(ctx->'products') j where j->>'code' in ('HOTELARIA_ECO','HOTELARIA_INTEGRA')));
   end if;
   quote:=quote||jsonb_build_object('lodging_policy',policy);
 in_at:=public.nexus_hotel_local_slot(a,policy,'checkin');$new$);
 if strpos(src,$old$'total',quote->'total','nights',quote->'nights'$old$)=0 then raise exception 'Definição incompatível de operate, ponto 2. Migração interrompida.';end if;
 src:=replace(src,$old$'total',quote->'total','nights',quote->'nights'$old$,$new$'lodging_policy',quote->'lodging_policy',
 'total',quote->'total','nights',quote->'nights'$new$);
 if strpos(src,$old$if not (policy->>'exceptions')::boolean then$old$)=0 then raise exception 'Definição incompatível de operate, ponto 3. Migração interrompida.';end if;
 src:=replace(src,$old$if not (policy->>'exceptions')::boolean then$old$,$new$policy:=coalesce(case p_data->>'kind' when 'late' then policy->'exit_policy' when 'early' then policy->'entry_policy' end,policy)||jsonb_build_object('cleaning_minutes',policy->'cleaning_minutes');
 if not (policy->>'exceptions')::boolean then$new$);
 if strpos(src,$old$if not (policy->>'early')::boolean or not (policy->>'exceptions')::boolean$old$)=0 then raise exception 'Definição incompatível de operate, ponto 4. Migração interrompida.';end if;
 src:=replace(src,$old$if not (policy->>'early')::boolean or not (policy->>'exceptions')::boolean$old$,$new$if not (policy->>'early')::boolean or not coalesce((policy#>>'{entry_policy,exceptions}')::boolean,(policy->>'exceptions')::boolean)$new$);
 if strpos(src,$old$policy:=coalesce(original.lodging_policy,policy);
   perform public.nexus_hotel_schedule_guard$old$)=0 then raise exception 'Definição incompatível de operate, ponto 5. Migração interrompida.';end if;
 src:=replace(src,$old$policy:=coalesce(original.lodging_policy,policy);
   perform public.nexus_hotel_schedule_guard$old$,$new$policy:=public.nexus_hotel_resolve(p_org,p_unit,quote->'nights',exists(select from jsonb_array_elements(ctx->'products') j where j->>'code' in ('HOTELARIA_ECO','HOTELARIA_INTEGRA')),coalesce(original.lodging_policy,policy));
   quote:=quote||jsonb_build_object('lodging_policy',policy,'planned_checkout_at',public.nexus_hotel_local_slot(z,policy,'checkout'));
   perform public.nexus_hotel_schedule_guard$new$);
 if strpos(src,$old$set departure=z,
     tariff_nights=saved_nights$old$)=0 then raise exception 'Definição incompatível de operate, ponto 6. Migração interrompida.';end if;
 src:=replace(src,$old$set departure=z,
     tariff_nights=saved_nights$old$,$new$set departure=z,lodging_policy=policy,planned_checkout_at=public.nexus_hotel_local_slot(z,policy,'checkout'),
     tariff_nights=saved_nights$new$);
 if strpos(src,'room_ops:=coalesce(room_ops')=0 then raise exception 'Verifique o estado operacional da acomodação';end if;
 src:=replace(src,$old$room_ops:=coalesce(room_ops,'{}');$old$,$new$room_ops:=coalesce(room_ops,'{}');
 if p_action in ('cleaning','start_cleaning') then
 select greatest(w.estimated_minutes,(b.lodging_policy->>'cleaning_minutes')::integer) into occupant_count
 from public.nexus_hotel_work_orders w join public.nexus_hotel_reservations b on b.id=w.reservation_id and b.organization_id=w.organization_id and b.unit_id=w.unit_id
 where w.organization_id=p_org and w.unit_id=p_unit and w.room_id=rid and w.source='checkout' and w.status not in ('done','cancelled')
 order by b.actual_checkout_at desc nulls last limit 1;
 if occupant_count is not null then policy:=policy||jsonb_build_object('cleaning_minutes',occupant_count);end if;
 end if;$new$);
 src:=replace(src,$old$'departure',original.departure,'total',original.tariff_total),'total',saved_total$old$,
 $new$'departure',original.departure,'total',original.tariff_total,'lodging_policy',original.lodging_policy,'entry',original.planned_checkin_at,'exit',original.planned_checkout_at),'total',saved_total,'lodging_policy',policy,'entry',in_at,'exit',out_at,'authorized_by',p_actor$new$);
 src:=replace(src,$old$update nexus_hotel_reservations set departure=z,$old$,$new$payload:=jsonb_build_object('reservation',res,'before',original.lodging_policy,'old_exit',original.planned_checkout_at,'after',policy,'exit',quote->'planned_checkout_at','authorized_by',p_actor);
   update nexus_hotel_reservations set departure=z,$new$);
 execute src;end $$;

do $$ declare src text:=pg_get_functiondef('public.nexus_hotel_sales(uuid,uuid,uuid,jsonb)'::regprocedure);begin
 if strpos(src,'/* profiles112 */')>0 then return;end if;
 if strpos(src,$old$deadline:=least(expiry,((doc->>'arrival')::date+(doc->>'checkin')::time) at time zone (doc->>'zone'),$old$)=0 then raise exception 'Definição incompatível de sales, ponto 1. Migração interrompida.';end if;
 src:=replace(src,$old$deadline:=least(expiry,((doc->>'arrival')::date+(doc->>'checkin')::time) at time zone (doc->>'zone'),$old$,$new$/* profiles112 */ deadline:=least(expiry,coalesce((choice#>>'{quote,planned_checkin_at}')::timestamptz,((doc->>'arrival')::date+(doc->>'checkin')::time) at time zone (doc->>'zone')),$new$);
 if strpos(src,$old$cutoff:=((doc->>'arrival')::date+(policy->>'checkin')::time) at time zone zone;$old$)=0 then raise exception 'Definição incompatível de sales, ponto 2. Migração interrompida.';end if;
 src:=replace(src,$old$cutoff:=((doc->>'arrival')::date+(policy->>'checkin')::time) at time zone zone;$old$,$new$select min(coalesce((v#>>'{quote,planned_checkin_at}')::timestamptz,((doc->>'arrival')::date+(policy->>'checkin')::time) at time zone zone)) into cutoff from jsonb_array_elements(doc->'options') v;$new$);
 if strpos(src,$old$args:=args||jsonb_build_object('guest',guest_id_arg);$old$)=0 then raise exception 'Definição incompatível de sales, ponto 3. Migração interrompida.';end if;
 src:=replace(src,$old$args:=args||jsonb_build_object('guest',guest_id_arg);$old$,$new$args:=args||jsonb_build_object('guest',guest_id_arg);
 perform set_config('plenium.converting_offer',num::text,true);perform set_config('plenium.approved_policy',coalesce((prior->'lodging_policy')::text,(policy||jsonb_build_object('checkin',coalesce(doc->>'checkin',policy->>'checkin'),'checkout',coalesce(doc->>'checkout',policy->>'checkout'),'timezone',coalesce(doc->>'zone',zone)))::text),true);$new$);
 if strpos(src,$old$if policy->>'checkin' is distinct from doc->>'checkin' or policy->>'checkout' is distinct from doc->>'checkout'$old$)=0 then raise exception 'Definição incompatível de sales, ponto 4. Migração interrompida.';end if;
 src:=replace(src,$old$if policy->>'checkin' is distinct from doc->>'checkin' or policy->>'checkout' is distinct from doc->>'checkout'$old$,$new$perform set_config('plenium.approved_policy','',true);perform set_config('plenium.converting_offer','',true);
  if not prior?'lodging_policy' then q:=q-'lodging_policy';end if;
  if (not prior?'lodging_policy' and (doc->>'checkin' is null or doc->>'checkout' is null))$new$);
 if strpos(src,$old$response:=public.nexus_hotel_operate(p_org,p_unit,p_actor,'reserve',args$old$)=0 then raise exception 'Definição incompatível de sales, ponto 5. Migração interrompida.';end if;
 src:=replace(src,$old$response:=public.nexus_hotel_operate(p_org,p_unit,p_actor,'reserve',args$old$,$new$perform set_config('plenium.approved_policy',coalesce((prior->'lodging_policy')::text,(policy||jsonb_build_object('checkin',coalesce(doc->>'checkin',policy->>'checkin'),'checkout',coalesce(doc->>'checkout',policy->>'checkout'),'timezone',coalesce(doc->>'zone',zone)))::text),true);
 response:=public.nexus_hotel_operate(p_org,p_unit,p_actor,'reserve',args$new$);
 if strpos(src,$old$if response->>'ok' is distinct from 'true'$old$)=0 then raise exception 'Definição incompatível de sales, ponto 6. Migração interrompida.';end if;
 src:=replace(src,$old$if response->>'ok' is distinct from 'true'$old$,$new$perform set_config('plenium.approved_policy','',true);
 if response->>'ok' is distinct from 'true'$new$);
 if strpos(src,$old$doc:=doc||jsonb_build_object('brand',brand,'contacts',contact,'zone',zone$old$)=0 then raise exception 'Definição incompatível de sales, ponto 7. Migração interrompida.';end if;
 src:=replace(src,$old$doc:=doc||jsonb_build_object('brand',brand,'contacts',contact,'zone',zone$old$,$new$variants:='[]';
  for choice in select value from jsonb_array_elements(doc->'options') loop
   q:=public.nexus_hotel_operate(p_org,p_unit,p_actor,'quote',choice->'input');
   if (q-'quote'-'lodging_policy'-'planned_checkin_at'-'planned_checkout_at') is distinct from ((choice->'quote')-'quote'-'lodging_policy'-'planned_checkin_at'-'planned_checkout_at') then raise exception 'Tarifas alteradas. Edite o rascunho para revisar os valores.';end if;
   variants:=variants||jsonb_build_array(choice||jsonb_build_object('quote',q));
  end loop;
  doc:=doc||jsonb_build_object('options',variants,'brand',brand,'contacts',contact,'zone',zone$new$);
 execute src;end $$;

do $$ declare f regprocedure;begin
 for f in select p.oid::regprocedure from pg_proc p where pronamespace='public'::regnamespace and proname in ('nexus_hotel_profiles_manage','nexus_hotel_edge','nexus_hotel_resolve','nexus_hotel_bind_profile','nexus_hotel_hold_guard') loop
 execute format('revoke all on function %s from public,anon,authenticated',f);
 execute format('grant execute on function %s to service_role',f);
 end loop;
end $$;
notify pgrst,'reload schema';
commit;
