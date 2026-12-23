begin;
set local lock_timeout='6s';
do $$ begin
 if to_regprocedure('public.nexus_hotel_operate(uuid,uuid,uuid,text,jsonb)') is null
 or to_regprocedure('public.nexus_hotel_finance(uuid,uuid,uuid,text,jsonb)') is null
 or to_regprocedure('public.nexus_hotel_policy_value(uuid,uuid)') is null then raise exception 'Confira a instalação da Hotelaria antes de continuar.';end if;
end $$;
drop function if exists public.nexus_hotel_copy_matrix(uuid,uuid,uuid,jsonb);
-- Uma linha por versão ou evento. Nenhum UPDATE ou DELETE para o portal.
create table if not exists public.nexus_hotel_offers(
 org uuid not null, unit uuid not null, number uuid not null, rev integer not null,
 created timestamptz not null, recorded timestamptz not null default clock_timestamp(),
 actor uuid not null, author text not null, request uuid not null, intent jsonb not null,
 state text not null check(state in ('draft','waiting','negotiating','approved','declined','expired','converted','cancelled')),
 reason text, approved integer, expires timestamptz not null, snapshot jsonb not null,
 reservation uuid unique references public.nexus_hotel_reservations(id) on delete restrict,
 primary key(org,unit,number,rev),unique(org,actor,request),
 check((state='converted')=(reservation is not null)));
create index if not exists nexus_hotel_offers_range on public.nexus_hotel_offers(org,unit,created);
alter table public.nexus_hotel_offers enable row level security;
revoke all on public.nexus_hotel_offers from public,anon,authenticated,service_role;
grant select,insert on public.nexus_hotel_offers to service_role;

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
begin
 if ctx->>'organization_id' is distinct from p_org::text or coalesce(role_name,'') not in ('CLIENT_ADMIN','MANAGER','SUPERVISOR','OPERATOR')
 or not exists(select from jsonb_array_elements(ctx->'units') j where j->>'id'=p_unit::text)
 or not exists(select from jsonb_array_elements(ctx->'products') j where j->>'code' in ('HOTELARIA_ECO','HOTELARIA_INTEGRA'))
 then raise exception 'Acesso comercial não autorizado.';end if;
 select to_jsonb(u) into unit_info from public.nexus_organization_units u where u.id=p_unit and u.organization_id=p_org;
 if unit_info is null or unit_info->>'active'='false' then raise exception 'Unidade indisponível.';end if;
 policy:=public.nexus_hotel_policy_value(p_org,p_unit);
 zone:=coalesce(policy->>'timezone','America/Bahia');
 select jsonb_build_object('name',coalesce(unit_info->>'name',o->>'trade_name',o->>'name'),'company',coalesce(o->>'trade_name',o->>'legal_name',o->>'name'),
 'address',coalesce(unit_info->>'address',o->>'address'),'phone',coalesce(unit_info->>'phone',o->>'phone'),'email',coalesce(unit_info->>'email',o->>'email'))
 into brand from (select to_jsonb(t) o from public.nexus_organizations t where t.id=p_org) x;
 select full_name into who from public.nexus_user_profiles where organization_id=p_org and user_id=p_actor limit 1;
 who:=coalesce(nullif(who,''),p_actor::text);
 if op='list' then
  start_day:=(p_data->>'start')::date;end_day:=(p_data->>'end')::date;
  if start_day is null or end_day is null or end_day<start_day or end_day-start_day>366 then raise exception 'Escolha até 367 dias.';end if;
  with latest as (select distinct on (number) * from public.nexus_hotel_offers where org=p_org and unit=p_unit and
    created>=start_day::timestamp at time zone zone and created<(end_day+1)::timestamp at time zone zone order by number,rev desc)
  select coalesce(jsonb_agg(jsonb_build_object('number',number,'created',created,'rev',rev,'name',snapshot->>'name','expires',expires,'state',
    case when state in ('draft','waiting','negotiating','approved') and expires<=now() then 'expired' else state end,
    'value',coalesce(snapshot->'options'->approved->'amount',(select min((v->>'amount')::numeric) from jsonb_array_elements(snapshot->'options') v)::text::jsonb),
    'reservation',reservation) order by created desc),'[]') into response from latest;
  return jsonb_build_object('items',response,'now',now(),'brand',brand,'author',who,'zone',zone);
 elsif op='history' then
  return (select coalesce(jsonb_agg((to_jsonb(h)-'intent'-'actor'-'org'-'unit'-'request'-'next_at')||
   jsonb_build_object('expired_at',case when h.state in ('draft','waiting','negotiating','approved') and h.expires<=coalesce(h.next_at,now()) then h.expires end)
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
  return jsonb_build_object('number',booking,'brand',brand,'name',customer,'room',room_data,'arrival',stay->'arrival','departure',stay->'departure',
   'entry',stay->'planned_checkin_at','exit',stay->'planned_checkout_at','zone',zone,'status',stay->'status','policy',stay->'lodging_policy',
   'amount',coalesce(account->'contracted',stay->'tariff_total'),'nights',account->'nights',
   'payments',(select coalesce(jsonb_agg(jsonb_build_object('date',x->'payment_date','kind',x->'kind','amount',x->'amount')),'[]') from jsonb_array_elements(account->'payments') x),
   'service_lines',(select coalesce(jsonb_agg(jsonb_build_object('name',x#>>'{snapshot,name}','quantity',x#>'{snapshot,quantity}','total',x#>'{snapshot,total}')),'[]')
    from jsonb_array_elements(account->'entries') x where x->>'origin'='reservation' and x->>'cancellation' is null),'paid',account->'paid','balance',account->'balance','credit',account->'credit','total',account->'total',
   'payment',doc->'payment','terms',doc->'options'->selected_idx->'terms','cancel',doc->'cancel','contacts',doc->'contacts','now',now());
 end if;
 if req is null or coalesce(op,'') not in ('save','transition','convert') then raise exception 'Pedido inválido.';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_actor::text||req::text,111));
 select * into rec from public.nexus_hotel_offers where org=p_org and actor=p_actor and request=req;
 if found then
  if rec.unit<>p_unit or rec.intent<>p_data then raise exception 'Chave já utilizada.';end if;
  return jsonb_build_object('number',rec.number,'rev',rec.rev,'reservation',rec.reservation);
 end if;
 if num is not null then
  perform pg_advisory_xact_lock(hashtextextended(p_unit::text||num::text,111));
  select * into prev from public.nexus_hotel_offers where org=p_org and unit=p_unit and number=num order by rev desc limit 1;
  if not found or prev.rev is distinct from (p_data->>'rev')::int or prev.state in ('declined','cancelled','converted') then raise exception 'Versão indisponível. Atualize o histórico.';end if;
  doc:=prev.snapshot;expiry:=prev.expires;previous_state:=prev.state;
  if expiry<=clock_timestamp() then previous_state:='expired';end if;
  if previous_state='expired' and op<>'save' then raise exception 'Orçamento expirado. Prepare nova versão.';end if;
 elsif op<>'save' then raise exception 'Orçamento obrigatório.';
 else num:=gen_random_uuid();end if;
 if op='save' then
  raw:=p_data->'form';dt:=(raw->>'arrival')::date;dz:=(raw->>'departure')::date;
  expiry:=(raw->>'valid')::timestamp at time zone zone;
  if not isfinite(expiry) or expiry is null or expiry<=clock_timestamp() or dt is null or dz is null or dt<(now() at time zone zone)::date or dz<=dt or dz-dt>365
   or coalesce((raw->>'adults')::int,0)<1 or coalesce((raw->>'children')::int,-1)<0
   or nullif(trim(raw->>'name'),'') is null or nullif(trim(raw->>'contacts'),'') is null or nullif(trim(raw->>'payment'),'') is null or nullif(trim(raw->>'cancel'),'') is null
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
  doc:=jsonb_build_object('brand',brand,'contacts',left(raw->>'contacts',500),'name',left(trim(raw->>'name'),160),'guest',guest_id_arg,'phone',left(raw->>'phone',40),'email',left(raw->>'email',255),
   'arrival',dt,'departure',dz,'adults',raw->'adults','children',raw->'children','payment',left(raw->>'payment',600),'cancel',left(raw->>'cancel',1000),'notes',left(raw->>'notes',1500),
   'valid',raw->>'valid','author',who,'options',variants,'zone',zone,'checkin',policy->'checkin','checkout',policy->'checkout');
  state_to:='draft';
 elsif op='transition' then
  if not coalesce((state_to='waiting' and previous_state in ('draft','negotiating')) or
   (state_to='negotiating' and previous_state in ('waiting','approved')) or
   (state_to in ('approved','declined') and previous_state in ('waiting','negotiating')) or state_to='cancelled',false)
   then raise exception 'Mudança de situação inválida.';end if;
  if state_to in ('declined','cancelled') and reason_text is null then raise exception 'Informe o motivo.';end if;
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
  if expiry<=clock_timestamp() then raise exception 'Orçamento expirado.';end if;
  args:=args||jsonb_build_object('guest',guest_id_arg);
  q:=public.nexus_hotel_operate(p_org,p_unit,p_actor,'quote',args);
  if policy->>'checkin' is distinct from doc->>'checkin' or policy->>'checkout' is distinct from doc->>'checkout'
   or (q-'quote'-'occupancy') is distinct from (prior-'quote'-'occupancy') then
   return jsonb_build_object('diverged',true,'previous',choice->'amount','current',coalesce(q->'grand_total',q->'total'),'detail',q);
  end if;
  response:=public.nexus_hotel_operate(p_org,p_unit,p_actor,'reserve',args||jsonb_build_object('quote',q->'quote'));
  if response->>'ok' is distinct from 'true' then raise exception 'A reserva não foi confirmada.';end if;
  select r.id into strict booking from public.nexus_hotel_reservations r where r.organization_id=p_org and r.unit_id=p_unit and r.room_id=(args->>'room')::uuid and r.guest_id=guest_id_arg and r.arrival=(args->>'arrival')::date and r.departure=(args->>'departure')::date and r.status='reserved';
  state_to:='converted';
 end if;
 insert into public.nexus_hotel_offers(org,unit,number,rev,created,actor,author,request,intent,state,reason,approved,expires,snapshot,reservation)
 values(p_org,p_unit,num,coalesce(prev.rev,0)+1,coalesce(prev.created,now()),p_actor,who,req,p_data,state_to,reason_text,selected_idx,expiry,doc,booking)
 returning * into rec;
 return jsonb_build_object('number',num,'rev',rec.rev,'reservation',booking);
end $$;
revoke all on function public.nexus_hotel_sales(uuid,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.nexus_hotel_sales(uuid,uuid,uuid,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
