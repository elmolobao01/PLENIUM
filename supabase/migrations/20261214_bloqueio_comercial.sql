-- Requer Gestão V3 e Estabilidade. Nenhuma escrita em oportunidades ou filas antigas.
begin;
set local lock_timeout='5s';
do $$ begin
 if to_regprocedure('public.nexus_chatbot_claim_message(uuid,text,text,uuid)') is null
 or to_regprocedure('public.nexus_chatbot_human_manage(uuid,text,text,uuid,text,jsonb)') is null
 then raise exception 'Aplique primeiro V3 e Estabilidade'; end if;
end $$;

-- Serviço interno. A Central fornece apenas chaves já autorizadas pela RPC de histórico.
-- O Monitoramento usa o identificador de mensagem já retornado pela consulta ROOT.
create or replace function public.nexus_chatbot_automation_state(o uuid,items jsonb,check_plan boolean default true)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare result jsonb; plan_issue text;
begin
 if o is null or jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items)>100 then
  raise exception 'invalid_scope';
 end if;
 if check_plan then
  select case when not exists(select 1 from public.nexus_chatbot_configs cf where cf.organization_id=o and cf.active) then 'inactive'
   when w.plan_code is null or w.plan_code not in ('CHATBOT_BASIC','CHATBOT_AI') then 'wallet'
   when public.nexus_chatbot_has_active_contract(o,w.plan_code) is not true then 'contract'
   when (w.cycle_start<=current_date and current_date<w.cycle_end and (w.included_remaining>0 or w.prepaid_remaining>0)) is not true then 'wallet'
   end into plan_issue
  from (select 1) seed left join public.nexus_chatbot_message_wallets w on w.organization_id=o;
 end if;
 with keys as (
  select x.n,x.v->>'channel' c,coalesce(x.v->>'contact',
   (select i.contact from public.nexus_chatbot_inbox_messages i where i.organization_id=o and i.channel=x.v->>'channel'
    and i.meta_id=x.v->>'mid' and i.direction='inbound' limit 1)) p
  from jsonb_array_elements(items) with ordinality x(v,n)
 ), states as (
 select k.*,h.queued_at,h.owner_id,pause.started,pause.until_at,
 case when k.c is null or k.p is null or k.c !~ '^[0-9]{5,30}$' or k.p !~ '^[0-9]{5,24}$' then 'unknown'
 when h.mode='human' and h.owner_id is null then 'waiting'
 when h.mode='human' then 'human'
 when h.paused then 'manual'
 when pause.num>1 or (pause.num=1 and (pause.until_at=pause.started+interval '30 minutes') is not true) then 'invalid_pause'
 when pause.until_at>now() then 'recent'
 when h.lock_id is not null then 'busy'
 when check_plan and not exists(select 1 from public.nexus_meta_whatsapp_connections mc where mc.organization_id=o and mc.phone_number_id=k.c and mc.connection_status='active' and mc.credential_reference is not null) then 'connection'
 else coalesce(plan_issue,'available') end as code
 from keys k
 left join public.nexus_chatbot_human_threads h on h.organization_id=o and h.channel=k.c and h.contact=k.p
 left join lateral (select count(*) num,max(hp.last_human_at) started,max(hp.pause_until) until_at
 from public.nexus_chatbot_human_pauses hp where hp.organization_id=o and hp.phone_number_id=k.c and hp.contact_phone=k.p) pause on true
 )
 select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
 'code',s.code,'since',case when s.code='recent' then s.started when s.code='waiting' then s.queued_at else ev.occurred_at end,
 'until',case when s.code='recent' then s.until_at end,
 'responsible',case when s.code in ('human','manual') then public.nexus_chatbot_agent_display_name(coalesce(s.owner_id,ev.actor)) end
 )) order by s.n),'[]'::jsonb) into result
 from states s left join lateral (
 select e.actor,e.occurred_at from public.nexus_chatbot_human_audit e where e.organization_id=o and e.channel=s.c and e.contact=s.p
 and ((s.code='manual' and e.action='pause') or (s.code='human' and e.action in ('assume','reopen','transfer','auto_assign') and coalesce(e.target,e.actor)=s.owner_id))
 order by e.id desc limit 1) ev on true;
 return result;
end $$;

create table if not exists public.nexus_chatbot_release_receipts(
 org uuid not null,actor uuid not null,request_id uuid not null,channel text not null,contact text not null,
 operation text not null check(operation in ('resume','close')),recorded_at timestamptz not null default now(),
 primary key(org,actor,request_id));
alter table public.nexus_chatbot_release_receipts enable row level security;
revoke all on public.nexus_chatbot_release_receipts from public,anon,authenticated;

create or replace function public.nexus_chatbot_release(o uuid,c text,p text,a uuid,op text,rid uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare prior public.nexus_chatbot_release_receipts; h public.nexus_chatbot_human_threads; answer jsonb;
begin
 if rid is null or op is null or op not in ('resume','close') or public.nexus_chatbot_team_role(o,a) is null then
  return '{"error":"Operação não autorizada."}'; end if;
 perform pg_advisory_xact_lock(hashtextextended(o::text,63210));
 if public.nexus_chatbot_team_can_read(o,a,c,p) is not true then return '{"error":"Acesso indisponível."}'; end if;
 select * into prior from public.nexus_chatbot_release_receipts where org=o and actor=a and request_id=rid;
 if found then
  if prior.channel=c and prior.contact=p and prior.operation=op then return '{"ok":true,"duplicate":true}'; end if;
  return '{"error":"Identificação de operação incompatível."}';
 end if;
 select * into h from public.nexus_chatbot_human_threads where organization_id=o and channel=c and contact=p for update;
 if op='resume' and h.mode='human' then return '{"error":"Encerre o atendimento humano pela Central."}'; end if;
 if h.lock_id is not null then return '{"error":"Envio em andamento. Aguarde."}'; end if;
 -- A V3 aplica vínculo, equipe, propriedade, permissão individual, auditoria e confirmação opcional.
 answer:=public.nexus_chatbot_human_manage(o,c,p,a,op,'{}'::jsonb);
 if answer->>'ok' is distinct from 'true' then return coalesce(answer,'{"error":"Operação indisponível."}'::jsonb); end if;
 if exists(select 1 from public.nexus_chatbot_human_threads t where t.organization_id=o and t.channel=c and t.contact=p
   and (t.mode='human' or t.paused or t.owner_id is not null)) then
  raise exception 'release_not_confirmed';
 end if;
 delete from public.nexus_chatbot_human_pauses hp where hp.organization_id=o and hp.phone_number_id=c and hp.contact_phone=p and hp.last_human_at<=now();
 insert into public.nexus_chatbot_release_receipts(org,actor,request_id,channel,contact,operation) values(o,a,rid,c,p,op);
 return answer;
end $$;
revoke all on function public.nexus_chatbot_automation_state(uuid,jsonb,boolean),public.nexus_chatbot_release(uuid,text,text,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.nexus_chatbot_automation_state(uuid,jsonb,boolean),public.nexus_chatbot_release(uuid,text,text,uuid,text,uuid) to service_role;
commit;
