begin;
set local lock_timeout='6s';
alter table public.nexus_organization_units add column if not exists hotel_identity jsonb not null default '{}';
-- Dados efetivos. A unidade armazena somente campos próprios.
create or replace function public.nexus_hotel_identity(p_org uuid,p_unit uuid,p_actor uuid,p_data jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare
 ctx jsonb:=public.nexus_hotel_access_context(p_actor); o jsonb; u jsonb; c jsonb; b jsonb; own jsonb; effective jsonb; v text;
 op text:=p_data->>'op'; fields jsonb:=p_data->'fields'; row_version text; unit_version text; k text;
 keys text[]:=array['name','phone','whatsapp','email','website','cep','street','house','extra','district','city','uf','logo'];
begin
 if ctx->>'organization_id' is distinct from p_org::text or not exists(select from jsonb_array_elements(ctx->'products') j where j->>'code' in ('HOTELARIA_CORE','HOTELARIA_ECO','HOTELARIA_INTEGRA'))
 or (p_unit is not null and not exists(select from jsonb_array_elements(ctx->'units') j where j->>'id'=p_unit::text))
 or coalesce(op,'') not in ('read','save','resolve','create')
 or (coalesce(ctx->>'role','') not in ('CLIENT_ADMIN','MANAGER') and not (op='resolve' and p_unit is not null and ctx->>'role' in ('SUPERVISOR','OPERATOR')))
 then raise exception 'Acesso cadastral não autorizado.';end if;
 if op in ('save','create') then
  perform 1 from public.nexus_organizations where id=p_org for update;
  if p_unit is not null then perform 1 from public.nexus_organization_units where organization_id=p_org and id=p_unit for update;end if;
 end if;
 select to_jsonb(t),xmin::text into o,row_version from public.nexus_organizations t where id=p_org;
 if o is null then raise exception 'Organização não encontrada.';end if;
 if op='create' then
  if coalesce((p_data->>'limit')::int,0)<1 or (select count(*) from public.nexus_organization_units where organization_id=p_org and active)>=(p_data->>'limit')::int then raise exception 'Limite de unidades do plano atingido.';end if;
  if nullif(trim(p_data->>'name'),'') is null then raise exception 'Informe a unidade.';end if;
  insert into public.nexus_organization_units(organization_id,name,code,is_main) values(p_org,trim(p_data->>'name'),nullif(trim(p_data->>'code'),''),coalesce((p_data->>'isMain')::boolean,false)) returning jsonb_build_object('id',id,'organization_id',organization_id,'name',name,'code',code,'is_main',is_main,'active',active) into u;
  return u;
 end if;
 if p_unit is not null then
  select to_jsonb(t),xmin::text into u,unit_version from public.nexus_organization_units t where organization_id=p_org and id=p_unit and active;
  if not found then raise exception 'Unidade não autorizada.';end if;
 end if;
 select to_jsonb(t) into c from public.nexus_clients t where organization_id=p_org;
 b:=jsonb_strip_nulls(jsonb_build_object('name',coalesce(o#>>'{settings,hotel_name}',nullif(c->>'trade_name',''),o->>'trade_name',o->>'name'),
  'email',coalesce(nullif(o->>'email',''),c->>'email'),'phone',coalesce(nullif(o->>'phone',''),c->>'phone'),'logo',o->>'logo_url'));
 foreach k in array keys[3:array_length(keys,1)] loop
  if k not in ('email','logo') then
   v:=coalesce(o#>>array['settings',k],o->>k,c->>k);
   if v is not null then b:=b||jsonb_build_object(k,v);end if;
  end if;
 end loop;
 own:=coalesce(u->'hotel_identity','{}');
 if op='save' then
  if (p_data->>'version') is distinct from coalesce(unit_version,row_version) then raise exception 'Dados alterados. Reabra o cadastro.';end if;
  if jsonb_typeof(fields) is distinct from 'object' or fields-keys<>'{}'::jsonb then raise exception 'Campo não autorizado.';end if;
  if fields?'logo' and (length(fields->>'logo')>100000 or fields->>'logo' !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$') then raise exception 'Logomarca inválida.';end if;
  if p_unit is null then
   if nullif(trim(fields->>'name'),'') is null then raise exception 'Informe o nome fantasia.';end if;
   update public.nexus_organizations set
    email=case when fields->>'email' is distinct from b->>'email' then nullif(fields->>'email','') else email end,
    phone=case when fields->>'phone' is distinct from b->>'phone' then nullif(fields->>'phone','') else phone end,
    logo_url=coalesce(fields->>'logo',logo_url),
    settings=(coalesce(settings,'{}')|| (fields-'name'-'logo'-'phone'-'email') ||case when fields->>'name' is distinct from b->>'name' then jsonb_build_object('hotel_name',fields->>'name') else '{}'::jsonb end)
   where id=p_org;
  else
   update public.nexus_organization_units set hotel_identity=case when p_data->>'inherit'='true' then '{}'::jsonb
     else (own||fields||'{"custom":true}'::jsonb) end where organization_id=p_org and id=p_unit;
  end if;
  return public.nexus_hotel_identity(p_org,p_unit,p_actor,'{"op":"read"}');
 end if;
 if own='{}' and p_unit is not null then
  foreach k in array keys loop
   if k<>'name' and nullif(u->>k,'') is not null then own:=own||jsonb_build_object(k,u->>k);end if;
  end loop;
  if u->>'logo_url' is not null then own:=own||jsonb_build_object('logo',u->>'logo_url');end if;
 end if;
 effective:=b||own;
 if op='resolve' then
  return effective||jsonb_build_object('address',coalesce(nullif(concat_ws(', ',nullif(effective->>'street',''),nullif(effective->>'house',''),nullif(effective->>'extra',''),nullif(effective->>'district',''),nullif(effective->>'city',''),nullif(effective->>'uf',''),nullif(effective->>'cep','')),''),u->>'address',o->>'address',o#>>'{settings,address}',o#>>'{settings,endereco}'));
 end if;
 return jsonb_build_object('version',coalesce(unit_version,row_version),'business',b,'own',own-'custom','inherit',own='{}',
  'legal',coalesce(c->>'legal_name',o->>'legal_name'),'document',coalesce(c->>'document_number',o->>'document_number'),
  'segment',coalesce(c->>'segment',o->>'segment'),'organizationSegment',o->>'segment',
  'products',(select jsonb_agg(j->>'code') from jsonb_array_elements(ctx->'products') j));
end $$;
revoke all on function public.nexus_hotel_identity(uuid,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.nexus_hotel_identity(uuid,uuid,uuid,jsonb) to service_role;

-- Código permanente para reservas diretas ou convertidas, sem regravar a hospedagem.
create table if not exists public.nexus_hotel_voucher_codes(
 reservation uuid primary key references public.nexus_hotel_reservations(id) on delete cascade,
 serial_id bigint generated always as identity unique);
alter table public.nexus_hotel_voucher_codes enable row level security;
revoke all on public.nexus_hotel_voucher_codes from public,anon,authenticated;
grant select,insert on public.nexus_hotel_voucher_codes to service_role;
create or replace function public.nexus_hotel_sales(p_org uuid,p_unit uuid,p_actor uuid,p_data jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public set lock_timeout='6s' as $$
declare
 ctx jsonb:=public.nexus_hotel_access_context(p_actor); role_name text:=ctx->>'role'; op text:=p_data->>'op';
 num uuid:=nullif(p_data->>'number','')::uuid; req uuid:=(p_data->>'request')::uuid;
 prev public.nexus_hotel_offers; rec public.nexus_hotel_offers; who text;
 policy jsonb; zone text; start_day date; end_day date; unit_info jsonb; brand jsonb;
 state_to text:=p_data->>'state'; reason_text text:=left(nullif(trim(p_data->>'reason'),''),500);
 doc jsonb; variants jsonb:='[]'; choice jsonb; args jsonb; q jsonb; prior jsonb; opt jsonb;
 stay jsonb; account jsonb; room_data jsonb; guest_id_arg uuid; booking uuid; selected_idx int;
 expiry timestamptz; dt date; dz date; response jsonb; raw jsonb; customer text; previous_state text;
 cfg jsonb; ver int; methods jsonb; pay text; contact text; serial text; prefix text; seq bigint; issued timestamptz; cutoff timestamptz; persisted boolean; voucher_no bigint;
begin
 if ctx->>'organization_id' is distinct from p_org::text or coalesce(role_name,'') not in ('CLIENT_ADMIN','MANAGER','SUPERVISOR','OPERATOR')
 or not exists(select from jsonb_array_elements(ctx->'units') j where j->>'id'=p_unit::text)
 or not exists(select from jsonb_array_elements(ctx->'products') j where j->>'code' in ('HOTELARIA_ECO','HOTELARIA_INTEGRA'))
 then raise exception 'Acesso comercial não autorizado.';end if;
 select to_jsonb(u) into unit_info from public.nexus_organization_units u where u.id=p_unit and u.organization_id=p_org;
 if unit_info is null or unit_info->>'active'='false' then raise exception 'Unidade indisponível.';end if;
 policy:=public.nexus_hotel_policy_value(p_org,p_unit);
 zone:=nullif(trim(policy->>'timezone'),'');
 select exists(select from public.nexus_hotel_unit_policy where organization_id=p_org and unit_id=p_unit and nullif(config->>'checkin','') is not null and nullif(config->>'checkout','') is not null and nullif(config->>'timezone','') is not null) into persisted;
 policy:=policy||jsonb_build_object('checkin',substring(trim(policy->>'checkin') from '^([0-2][0-9]:[0-5][0-9])(:00)?$'),'checkout',substring(trim(policy->>'checkout') from '^([0-2][0-9]:[0-5][0-9])(:00)?$'));
 brand:=public.nexus_hotel_identity(p_org,p_unit,p_actor,'{"op":"resolve"}');
 who:=nullif(trim(p_data->>'_operator'),'');
 p_data:=p_data-'_operator';
 if who is null then select nullif(trim(full_name),'') into who from public.nexus_user_profiles where organization_id=p_org and user_id=p_actor limit 1;end if;
 if who is null and op in ('save','transition','refresh','convert','configure') then raise exception 'Nome do operador ausente. Confira Configurações → Usuários e permissões.';end if;
 if op in ('preview','save','refresh') or (op='transition' and state_to='waiting') then
  if zone is null or not exists(select from pg_timezone_names where name=zone) then raise exception 'Fuso inválido. Confira Configurações → Política de Hospedagem.';end if;
  if policy->>'checkin' is null or left(policy->>'checkin',2)::int>23 then raise exception 'Entrada padrão inválida. Confira Configurações → Política de Hospedagem.';end if;
  if policy->>'checkout' is null or left(policy->>'checkout',2)::int>23 then raise exception 'Limite de saída inválido. Confira Configurações → Política de Hospedagem.';end if;
 end if;
 contact:=concat_ws(' · ',brand->>'address',brand->>'phone',brand->>'whatsapp',brand->>'email',brand->>'website');
 if op='configure' then
  if role_name not in ('MANAGER','CLIENT_ADMIN') or req is null then raise exception 'Configuração restrita à gestão.';end if;
  perform pg_advisory_xact_lock(hashtextextended(p_unit::text,1111));
 end if;
 select config,version into cfg,ver from public.nexus_hotel_sales_settings where org=p_org and unit=p_unit order by version desc limit 1;
 ver:=coalesce(ver,0);
 if op in ('settings','configure') then
  if role_name not in ('MANAGER','CLIENT_ADMIN') then raise exception 'Configuração restrita à gestão.';end if;
  methods:=public.nexus_hotel_finance(p_org,p_unit,p_actor,'cash_list','{}')->'methods';
  if op='configure' then
   raw:=p_data->'config';
   if jsonb_typeof(raw) is distinct from 'object' or jsonb_typeof(raw->'accepted') is distinct from 'array'
    or (raw-'duration'-'scale'-'cancel'-'accepted'-'deposit'-'amount'-'confirmation'-'balance'-'instructions'-'payment')<>'{}'::jsonb
    or greatest(length(raw->>'confirmation'),length(raw->>'instructions'),length(raw->>'balance'))>1000
    then raise exception 'Revise os campos comerciais.';end if;
   if exists(select from public.nexus_hotel_sales_settings where org=p_org and unit=p_unit and actor=p_actor and request=req and (config-'payment')=(raw-'payment')) then return jsonb_build_object('version',ver,'config',cfg,'methods',methods);end if;
   if ver is distinct from (p_data->>'version')::int then raise exception 'Configuração alterada. Reabra a unidade.';end if;
   if coalesce(raw->>'duration','') !~ '^[1-9][0-9]{0,4}$' or coalesce(raw->>'scale','') not in ('hours','days')
    or nullif(trim(raw->>'cancel'),'') is null or length(raw->>'cancel')>1000
    or coalesce(raw->>'deposit','') not in ('none','percent','fixed')
    or (raw->>'deposit'<>'none' and (coalesce(raw->>'amount','') !~ '^[0-9]{1,9}([.][0-9]{1,2})?$' or (raw->>'amount')::numeric<=0 or (raw->>'deposit'='percent' and (raw->>'amount')::numeric>100)))
    or nullif(trim(raw->>'confirmation'),'') is null or coalesce(jsonb_array_length(raw->'accepted'),0)=0
    or methods is null or exists(select from jsonb_array_elements_text(raw->'accepted') k where methods->>k is null)
    then raise exception 'Confira prazo, política, formas de pagamento, confirmação e sinal.';end if;
   pay:=(select string_agg(methods->>k,', ' order by k) from jsonb_array_elements_text(raw->'accepted') k);
   pay:=concat_ws(' · ',pay,raw->>'confirmation',case when raw->>'deposit'<>'none' then 'Sinal: '||case when raw->>'deposit'='fixed' then 'R$ ' else '' end||replace(round((raw->>'amount')::numeric,2)::text,'.',',')||case when raw->>'deposit'='percent' then '%' else '' end end,nullif(raw->>'balance',''),nullif(raw->>'instructions',''));
   ver:=ver+1;cfg:=raw||jsonb_build_object('payment',pay);
   insert into public.nexus_hotel_sales_settings(org,unit,version,actor,request,config) values(p_org,p_unit,ver,p_actor,req,cfg);
  end if;
  return jsonb_build_object('config',cfg,'version',ver,'methods',methods,'brand',brand,'zone',zone,'policy',jsonb_build_object('persisted',persisted,'checkin',policy->>'checkin','checkout',policy->>'checkout'));
 elsif op='preview' then
  if cfg is null then raise exception 'Defina o prazo em Configurações → Comercial.';end if;
  cutoff:=((p_data->>'arrival')::date+(policy->>'checkin')::time) at time zone zone;
  return jsonb_build_object('expires',least(cutoff,now()+case cfg->>'scale' when 'hours' then interval '1 hour' else interval '24 hours' end*(cfg->>'duration')::int));
 elsif op='list' then
  start_day:=(p_data->>'start')::date;end_day:=(p_data->>'end')::date;
  if (start_day is null)<>(end_day is null) or end_day<start_day or end_day-start_day>366 then raise exception 'Escolha até 367 dias.';end if;
  with latest as (select distinct on (number) * from public.nexus_hotel_offers where org=p_org and unit=p_unit and
    (start_day is null or created>=start_day::timestamp at time zone zone and created<(end_day+1)::timestamp at time zone zone) order by number,rev desc)
  select coalesce(jsonb_agg(jsonb_build_object('number',number,'code',code,'created',created,'updated',recorded,'author',snapshot->>'author',
    'arrival',snapshot->>'arrival','departure',snapshot->>'departure','phone',snapshot->>'phone','email',snapshot->>'email',
    'maximum',(select max((v->>'amount')::numeric) from jsonb_array_elements(snapshot->'options') v),'rev',rev,'name',snapshot->>'name','expires',case when state<>'draft' then expires end,'state',
    case when state in ('waiting','negotiating','approved') and expires<=now() then 'expired' else state end,
    'value',coalesce(snapshot->'options'->approved->'amount',(select min((v->>'amount')::numeric) from jsonb_array_elements(snapshot->'options') v)::text::jsonb),
    'reservation',reservation,'bookingCode',(select 'RES-'||vc.serial_id from public.nexus_hotel_voucher_codes vc where vc.reservation=latest.reservation)) order by created desc),'[]') into response from latest;
  return jsonb_build_object('persisted',persisted,'items',response,'config',cfg,'version',ver,'contacts',contact,'checkin',policy->>'checkin','checkout',policy->>'checkout','now',now(),'brand',brand,'author',who,'zone',zone);
 elsif op='history' then
  return (select coalesce(jsonb_agg((to_jsonb(h)-'intent'-'actor'-'org'-'unit'-'request'-'next_at')||
   jsonb_build_object('expired_at',case when h.state in ('waiting','negotiating','approved') and h.expires<=coalesce(h.next_at,now()) then h.expires end)
   order by rev desc),'[]') from (select *,lead(recorded) over(order by rev) next_at from public.nexus_hotel_offers
   where org=p_org and unit=p_unit and number=num) h);
 elsif op='voucher' then
  booking:=(p_data->>'reservation')::uuid;
  select to_jsonb(r),g.name,jsonb_build_object('name',h.name,'category',h.category,'occupancy',h.occupancy_type,'type',h.accommodation_type)
   into stay,customer,room_data from public.nexus_hotel_reservations r join public.nexus_hotel_guests g on g.id=r.guest_id and g.unit_id=r.unit_id and g.organization_id=r.organization_id
   join public.nexus_hotel_rooms h on h.id=r.room_id and h.unit_id=r.unit_id and h.organization_id=r.organization_id
   where r.id=booking and r.organization_id=p_org and r.unit_id=p_unit and r.status in ('reserved','occupied') for share of r;
  if not found then raise exception 'Voucher indisponível para esta reserva.';end if;
  account:=public.nexus_hotel_finance(p_org,p_unit,p_actor,'account',jsonb_build_object('reservation',booking));
  if account->>'paid' is null or account->>'balance' is null then raise exception 'Conta indisponível.';end if;
  select snapshot,approved into doc,selected_idx from public.nexus_hotel_offers where reservation=booking and org=p_org and unit=p_unit;
  select serial_id into voucher_no from public.nexus_hotel_voucher_codes where reservation=booking;
  if not found then
   insert into public.nexus_hotel_voucher_codes(reservation) values(booking) on conflict do nothing;
   select serial_id into strict voucher_no from public.nexus_hotel_voucher_codes where reservation=booking;
  end if;
  return jsonb_build_object('adults',stay#>>'{occupancy_snapshot,adults}','children',stay#>>'{occupancy_snapshot,children}','offerTotal',doc->'options'->selected_idx->'amount','number',booking,'code','VCH-'||voucher_no,'bookingCode',coalesce(nullif(stay->>'reservation_number',''),'RES-'||voucher_no),
   'variant',doc->'options'->selected_idx->>'variant','deposit',doc->'deposit','depositAmount',doc->'depositAmount','notes',doc->>'notes','brand',coalesce(doc->'brand',brand),'name',customer,'room',room_data,'arrival',stay->'arrival','departure',stay->'departure',
   'entry',stay->'planned_checkin_at','exit',stay->'planned_checkout_at','zone',zone,'status',stay->'status','policy',stay->'lodging_policy',
   'amount',coalesce(account->'contracted',stay->'tariff_total'),'nights',account->'nights',
   'payments',(select coalesce(jsonb_agg(jsonb_build_object('date',x->'payment_date','kind',x->'kind','amount',x->'amount')),'[]') from jsonb_array_elements(account->'payments') x),
   'service_lines',(select coalesce(jsonb_agg(jsonb_build_object('name',x#>>'{snapshot,name}','quantity',x#>'{snapshot,quantity}','total',x#>'{snapshot,total}')),'[]')
    from jsonb_array_elements(account->'entries') x where x->>'origin'='reservation' and x->>'cancellation' is null),'paid',account->'paid','balance',account->'balance','credit',account->'credit','total',account->'total',
   'payment',coalesce(doc->>'payment',cfg->>'payment'),'terms',doc->'options'->selected_idx->'terms','cancel',coalesce(doc->>'cancel',stay#>>'{lodging_policy,cancellation_policy}',cfg->>'cancel'),'contacts',coalesce(nullif(doc->>'contacts',''),contact),'now',now());
 end if;
 if req is null or coalesce(op,'') not in ('save','transition','convert','refresh') then raise exception 'Pedido inválido.';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_actor::text||req::text,111));
 select * into rec from public.nexus_hotel_offers where org=p_org and actor=p_actor and request=req;
 if found then
  if rec.unit<>p_unit or rec.intent<>p_data then raise exception 'Chave já utilizada.';end if;
  return jsonb_build_object('code',rec.code,'number',rec.number,'rev',rec.rev,'reservation',rec.reservation);
 end if;
 if num is not null then
  perform pg_advisory_xact_lock(hashtextextended(p_unit::text||num::text,111));
  select * into prev from public.nexus_hotel_offers where org=p_org and unit=p_unit and number=num order by rev desc limit 1;
  if not found or prev.rev is distinct from (p_data->>'rev')::int or prev.state in ('declined','cancelled','converted') then raise exception 'Versão indisponível. Atualize o histórico.';end if;
  doc:=prev.snapshot;expiry:=prev.expires;previous_state:=prev.state;
  if prev.state='draft' then expiry:=null;elsif expiry<=clock_timestamp() then previous_state:='expired';end if;
  if previous_state='expired' and op<>'save' then raise exception 'Orçamento expirado. Prepare nova versão.';end if;
 elsif op<>'save' then raise exception 'Orçamento obrigatório.';
 else num:=gen_random_uuid();end if;
 if op='save' then
  raw:=p_data->'form';dt:=(raw->>'arrival')::date;dz:=(raw->>'departure')::date;
  expiry:=null;
  if nullif(trim(raw->>'cancel'),'') is not null and raw->>'cancel' is distinct from cfg->>'cancel' and role_name not in ('CLIENT_ADMIN','MANAGER') then raise exception 'Personalização da política restrita à gestão.';end if;
  if raw ? 'version' and (raw->>'version')::int is distinct from ver then raise exception 'Condições alteradas. Atualize a proposta.';end if;
  if not isfinite(dt) or not isfinite(dz) or dt is null or dz is null or dt<(now() at time zone zone)::date or dz<=dt or dz-dt>365
   or coalesce((raw->>'adults')::int,0)<1 or coalesce((raw->>'children')::int,-1)<0
   or nullif(trim(raw->>'name'),'') is null
   or coalesce(jsonb_array_length(raw->'options'),0) not between 1 and 12 then raise exception 'Confira cliente, datas, condições e alternativas.';end if;
  guest_id_arg:=nullif(raw->>'guest','')::uuid;
  if guest_id_arg is not null and not exists(select from public.nexus_hotel_guests g where g.id=guest_id_arg and g.organization_id=p_org and g.unit_id=p_unit and g.active and trim(g.name)=trim(raw->>'name')) then raise exception 'Confira o hóspede selecionado.';end if;
  for choice in select * from jsonb_array_elements(raw->'options') loop
   select jsonb_build_object('name',r.name,'category',r.category,'type',r.accommodation_type,'occupancy',r.occupancy_type)
    into room_data from public.nexus_hotel_rooms r where r.id=(choice->>'room')::uuid and r.unit_id=p_unit and r.organization_id=p_org and active
    and r.capacity>=(raw->>'adults')::int+(raw->>'children')::int;
   if not found then raise exception 'Confira a acomodação e a capacidade.';end if;
   args:=jsonb_build_object('room',choice->>'room','arrival',dt,'departure',dz,'adults',raw->>'adults','children',raw->>'children','companions','[]'::jsonb,
     'daily_variant',choice->>'daily_variant','rate_override',false,'service_items',coalesce(choice->'service_items','[]'));
   if jsonb_array_length(args->'service_items')>40 or exists(select from jsonb_array_elements(args->'service_items') j where (j-'service_id'-'quantity')<>'{}'::jsonb or coalesce((j->>'quantity')::int,0) not between 1 and 999)
    then raise exception 'Serviço inválido.';end if;
   response:=public.nexus_hotel_operate(p_org,p_unit,p_actor,'quote_options',args-'service_items'-'daily_variant');
   select j into opt from jsonb_array_elements(response->'options') j where j->>'id'=choice->>'daily_variant';
   if not found then raise exception 'Diária indisponível. Consulte novamente.';end if;
   if choice->>'manual'='true' then
    if role_name not in ('CLIENT_ADMIN','MANAGER') or nullif(trim(choice->>'reason'),'') is null or coalesce(choice->>'nightly','') !~ '^[0-9]{1,8}([.][0-9]{1,2})?$' then raise exception 'Diária ajustada exige gestor, valor e justificativa.';end if;
    args:=args||jsonb_build_object('rate_override',true,'nightly',choice->>'nightly','daily_variant','','override_reason',choice->>'reason');
   end if;
   q:=public.nexus_hotel_operate(p_org,p_unit,p_actor,'quote',args);
   if q->>'quote' is null or q->>'total' is null then raise exception 'Cotação incompleta.';end if;
   variants:=variants||jsonb_build_array(jsonb_build_object('room',room_data,'variant',opt->>'name','base',opt->'total','variantId',choice->>'daily_variant','terms',left(choice->>'terms',1000),
    'input',args,'quote',q,'amount',coalesce(q->'grand_total',q->'total')));
  end loop;
  doc:=jsonb_build_object('deposit',cfg->'deposit','depositAmount',cfg->'amount','brand',brand,'contacts',contact,'name',left(trim(raw->>'name'),160),'guest',guest_id_arg,'phone',left(raw->>'phone',40),'email',left(raw->>'email',255),
   'arrival',dt,'departure',dz,'adults',raw->'adults','children',raw->'children','payment',cfg->>'payment','cancel',coalesce(nullif(trim(left(raw->>'cancel',1000)),''),cfg->>'cancel'),'notes',left(raw->>'notes',1500),
   'configVersion',ver,'author',who,'options',variants,'zone',zone,'checkin',policy->'checkin','checkout',policy->'checkout');
  state_to:='draft';
 elsif op='refresh' then
  if prev.state<>'draft' then raise exception 'Apenas rascunhos podem ser atualizados.';end if;
  if cfg is null then raise exception 'Defina prazo e pagamento em Configurações → Comercial.';end if;
  if doc->>'configVersion' is distinct from ver::text then raise exception 'Condições comerciais alteradas. Edite o rascunho e confira os valores.';end if;
  doc:=doc||jsonb_build_object('brand',brand,'contacts',contact,'zone',zone,'checkin',policy->'checkin','checkout',policy->'checkout','deposit',cfg->'deposit','depositAmount',cfg->'amount','author',who);
  state_to:='draft';expiry:=null;
 elsif op='transition' then
  if not coalesce((state_to='waiting' and previous_state in ('draft','negotiating')) or
   (state_to='negotiating' and previous_state in ('waiting','approved')) or
   (state_to in ('approved','declined') and previous_state in ('waiting','negotiating')) or state_to='cancelled',false)
   then raise exception 'Mudança de situação inválida.';end if;
  if state_to in ('declined','cancelled') and reason_text is null then raise exception 'Informe o motivo.';end if;
  if previous_state='draft' and state_to='waiting' then
   if not persisted then raise exception 'Horários ainda padrão. Salve Configurações → Política de Hospedagem e atualize o rascunho.';end if;
   if cfg is null then raise exception 'Prazo ausente. Confira Configurações → Comercial.';end if;
   if doc->>'configVersion' is distinct from ver::text then raise exception 'Condições comerciais alteradas. Edite o rascunho.';end if;
   if nullif(trim(brand->>'name'),'') is null then raise exception 'Nome fantasia ausente. Confira Configurações → Dados do negócio.';end if;
   if coalesce(nullif(trim(brand->>'phone'),''),nullif(trim(brand->>'whatsapp'),''),nullif(trim(brand->>'email'),'')) is null then raise exception 'Falta telefone, WhatsApp ou e-mail. Confira Configurações → Dados do negócio ou Unidades.';end if;
   if doc->'brand' is distinct from brand or doc->>'checkin' is distinct from policy->>'checkin' or doc->>'checkout' is distinct from policy->>'checkout' or doc->>'zone' is distinct from zone or doc->>'author'='Responsável sem nome cadastrado' or not doc?'deposit'
    then raise exception 'Dados do estabelecimento ou do operador mudaram. Clique em Atualizar dados do rascunho.';end if;
   methods:=public.nexus_hotel_finance(p_org,p_unit,p_actor,'cash_list','{}')->'methods';
   if exists(select from jsonb_array_elements_text(cfg->'accepted') k where methods->>k is null)
    then raise exception 'Forma de pagamento indisponível. Atualize Configurações → Comercial e revise o rascunho.';end if;
   for choice in select * from jsonb_array_elements(doc->'options') loop
    q:=public.nexus_hotel_operate(p_org,p_unit,p_actor,'quote',choice->'input');
    if (q-'quote'-'occupancy') is distinct from ((choice->'quote')-'quote'-'occupancy') then raise exception 'Cotação alterada. Revise o orçamento.';end if;
   end loop;
   if cfg->>'deposit'='fixed' and exists(select from jsonb_array_elements(doc->'options') j where (j->>'amount')::numeric<(cfg->>'amount')::numeric) then raise exception 'Sinal maior que o total. Confira Configurações → Comercial.';end if;
   issued:=clock_timestamp();
   cutoff:=((doc->>'arrival')::date+(policy->>'checkin')::time) at time zone zone;
   expiry:=least(cutoff,issued+case cfg->>'scale' when 'hours' then interval '1 hour' else interval '24 hours' end*(cfg->>'duration')::int);
   if expiry<=issued then raise exception 'Horário de entrada ultrapassado. Revise as datas.';end if;
   doc:=doc||jsonb_build_object('issued',issued);
  end if;
  if state_to='approved' then
   selected_idx:=(p_data->>'index')::integer;
   if selected_idx is null or selected_idx<0 or selected_idx>=jsonb_array_length(doc->'options') then raise exception 'Escolha a alternativa aprovada.';end if;
  end if;
 else
  if previous_state<>'approved' then raise exception 'Aprovação necessária.';end if;
  selected_idx:=prev.approved;choice:=doc->'options'->selected_idx;args:=choice->'input';prior:=choice->'quote';
  guest_id_arg:=coalesce((doc->>'guest')::uuid,(p_data->>'guest')::uuid);
  if not exists(select from public.nexus_hotel_guests g where g.id=guest_id_arg and g.organization_id=p_org and g.unit_id=p_unit and g.active) then raise exception 'Selecione um hóspede ativo.';end if;
  perform 1 from public.nexus_hotel_rooms r where r.id=(args->>'room')::uuid and r.unit_id=p_unit and r.organization_id=p_org and active
   and r.capacity>=(doc->>'adults')::int+(doc->>'children')::int and r.category=choice#>>'{room,category}' and r.occupancy_type=choice#>>'{room,occupancy}' and r.accommodation_type=choice#>>'{room,type}' for update;
  if not found then raise exception 'Acomodação ou capacidade alterada.';end if;
  if expiry is null or expiry<=clock_timestamp() then raise exception 'Orçamento expirado.';end if;
  args:=args||jsonb_build_object('guest',guest_id_arg);
  q:=public.nexus_hotel_operate(p_org,p_unit,p_actor,'quote',args);
  if policy->>'checkin' is distinct from doc->>'checkin' or policy->>'checkout' is distinct from doc->>'checkout'
   or (q-'quote'-'occupancy') is distinct from (prior-'quote'-'occupancy') then
   return jsonb_build_object('diverged',true,'previous',choice->'amount','current',coalesce(q->'grand_total',q->'total'),'detail',q);
  end if;
  if expiry<=clock_timestamp() then raise exception 'Orçamento expirado.';end if;
  response:=public.nexus_hotel_operate(p_org,p_unit,p_actor,'reserve',args||jsonb_build_object('quote',q->'quote'));
  if response->>'ok' is distinct from 'true' then raise exception 'A reserva não foi confirmada.';end if;
  select r.id into strict booking from public.nexus_hotel_reservations r where r.organization_id=p_org and r.unit_id=p_unit and r.room_id=(args->>'room')::uuid and r.guest_id=guest_id_arg and r.arrival=(args->>'arrival')::date and r.departure=(args->>'departure')::date and r.status='reserved';
  if expiry<=clock_timestamp() then raise exception 'Orçamento expirado.';end if;
  insert into public.nexus_hotel_voucher_codes(reservation) values(booking) on conflict do nothing;
  state_to:='converted';
 end if;
 serial:=prev.code;
 if serial is null then
  prefix:='ORC-'||to_char(now() at time zone zone,'YYYY')||'-';
  perform pg_advisory_xact_lock(hashtextextended(p_org::text||prefix,1111));
  select coalesce(max(split_part(code,'-',3)::bigint),0)+1 into seq from public.nexus_hotel_offers where org=p_org and rev=1 and code like prefix||'%';
  serial:=prefix||lpad(seq::text,greatest(6,length(seq::text)), '0');
 end if;
 insert into public.nexus_hotel_offers(code,org,unit,number,rev,created,actor,author,request,intent,state,reason,approved,expires,snapshot,reservation)
 values(serial,p_org,p_unit,num,coalesce(prev.rev,0)+1,coalesce(prev.created,now()),p_actor,who,req,p_data,state_to,reason_text,selected_idx,expiry,doc,booking)
 returning * into rec;
 return jsonb_build_object('code',serial,'number',num,'rev',rec.rev,'reservation',booking);
end $$;
revoke all on function public.nexus_hotel_sales(uuid,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.nexus_hotel_sales(uuid,uuid,uuid,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
