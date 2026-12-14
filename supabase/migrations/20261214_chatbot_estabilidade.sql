-- Aplicar após V3. Nenhuma mensagem é admitida ou executada por esta migração.
begin;
set local lock_timeout='5s';
create table if not exists public.nexus_chatbot_dispatch_start (
 singleton boolean primary key check(singleton), activated_at timestamptz not null default clock_timestamp()
);
insert into public.nexus_chatbot_dispatch_start(singleton) values(true) on conflict do nothing;
create table if not exists public.nexus_chatbot_dispatch_log (
 job uuid not null, attempt integer not null, org uuid not null, manual boolean not null,
 started timestamptz not null default now(), prior_state text, prior_reason text,
 primary key(job,attempt)
);
alter table public.nexus_chatbot_dispatch_start enable row level security;
alter table public.nexus_chatbot_dispatch_log enable row level security;
revoke all on public.nexus_chatbot_dispatch_start,public.nexus_chatbot_dispatch_log from public,anon,authenticated;
create index if not exists nexus_inbound_contact_processing on public.nexus_chatbot_inbound_jobs(organization_id,phone_number_id,contact_phone) where state='processing';
create index if not exists nexus_inbox_diag_recent on public.nexus_chatbot_inbox_messages(organization_id,sent_at desc) where direction='inbound';

-- Escolhe somente a mensagem do webhook. Recuperação manual requer o UUID exato.
create or replace function public.nexus_chatbot_claim_message(o uuid,c text,m text,recover_id uuid default null)
returns table(job_id uuid,claim_token uuid,organization_id uuid,source_event_id uuid)
language plpgsql security definer set search_path=pg_catalog as $$
declare j public.nexus_chatbot_inbound_jobs%rowtype; stamp timestamptz; ticket uuid:=gen_random_uuid(); cutoff timestamptz;
begin
 select * into strict j from public.nexus_chatbot_inbound_jobs q
 where q.organization_id=o and q.phone_number_id=c and q.message_id=m
 for update skip locked;
 if j.attempts>=3 or j.contact_phone !~ '^[0-9]{7,20}$' then return; end if;
 if recover_id is null then
   if j.state<>'pending' then return; end if;
   select greatest(activated_at,now()-interval '5 minutes') into cutoff from public.nexus_chatbot_dispatch_start where singleton;
   if cutoff is null or j.created_at<cutoff then return; end if;
 else
   if recover_id<>j.id or not coalesce(j.state='pending' or
      (j.state='processing' and j.leased_until<now() and j.lease_token is not null) or
      (j.state in ('blocked','failed') and j.reason in ('commercial_memory_unavailable','revalidation_unavailable','pause_guard_unavailable','pause_guard_db_error','connection_inactive','wallet_unavailable','contract_inactive','chatbot_inactive')),false) then return; end if;
   cutoff:=now()-interval '23 hours 59 minutes';
   if exists(select 1 from public.nexus_chatbot_inbox_messages i where i.organization_id=o and i.channel=c and i.contact=j.contact_phone and i.sent_at>j.created_at and i.meta_id<>m) then return; end if;
 end if;
 select to_timestamp((msg->>'timestamp')::bigint) into strict stamp
 from public.nexus_whatsapp_webhook_events e, lateral jsonb_array_elements(e.event_payload->'entry') en,
 lateral jsonb_array_elements(en->'changes') ch,lateral jsonb_array_elements(ch->'value'->'messages') msg
 where e.id=j.source_event_id and e.organization_id=o and e.phone_number_id=c
 and e.received_at>=cutoff and ch->>'field'='messages' and ch#>>'{value,metadata,phone_number_id}'=c
 and msg->>'id'=m and msg->>'from'=j.contact_phone and msg->>'timestamp' ~ '^[0-9]{10}$';
 if stamp<date_trunc('second',cutoff) or stamp>now() then return; end if;
 perform pg_advisory_xact_lock(hashtextextended(o::text||':'||c||':'||j.contact_phone,8211));
 if exists(select 1 from public.nexus_chatbot_inbound_jobs q where q.organization_id=o and q.phone_number_id=c
    and q.contact_phone=j.contact_phone and q.state='processing' and q.leased_until>now() and q.id<>j.id) then
   if recover_id is null then
    return query select null::uuid,null::uuid,o,j.source_event_id;
   end if;
   return;
 end if;
 if exists(select 1 from public.nexus_chatbot_outbound_operations op where op.idempotency_key='chatbot:inbound:'||o::text||':'||c||':'||m)
 or exists(select 1 from public.nexus_chatbot_handoff_ack a where a.org=o and a.channel=c and a.source_meta=m)
 or exists(select 1 from public.nexus_chatbot_routes_v3 r where r.org=o and r.channel=c and r.source=m and r.kind<>'context')
 then return; end if;
 insert into public.nexus_chatbot_dispatch_log(job,attempt,org,manual,prior_state,prior_reason)
 values(j.id,j.attempts+1,o,recover_id is not null,j.state,j.reason);
 update public.nexus_chatbot_inbound_jobs q set state='processing',attempts=j.attempts+1,lease_token=ticket,
 leased_until=now()+interval '5 minutes',updated_at=now(),reason=null where q.id=j.id;
 return query select j.id,ticket,o,j.source_event_id;
exception when no_data_found then return;
end $$;

-- Identificadores permanecem no servidor. O Portal só consulta a conversa previamente autorizada.
create or replace function public.nexus_chatbot_message_trace(o uuid,a uuid,c text default null,p text default null)
returns table(mid text, channel_id text, received timestamptz, changed timestamptz, job uuid,
 phase text, reason_code text, attempts integer, route_kind text, delivery text, paused boolean)
language sql stable security definer set search_path=pg_catalog as $$
 with recent as (
 select i.meta_id,i.channel,i.contact,i.sent_at from public.nexus_chatbot_inbox_messages i
 where i.organization_id=o and i.direction='inbound' and
 ((c is null and p is null and exists(select 1 from public.nexus_user_profiles u where u.user_id=a and u.active and u.profile='NEXUS_ROOT'))
 or (i.channel=c and i.contact=p and public.nexus_chatbot_team_can_read(o,a,c,p)))
 order by i.sent_at desc limit 100
 )
 select i.meta_id::text,i.channel::text,i.sent_at,greatest(i.sent_at,j.updated_at,r.created,op.updated_at,ack.created_at),j.id,
 j.state::text,j.reason::text,j.attempts::integer,r.kind::text,coalesce(ack.state,op.status)::text,
 coalesce(h.paused or h.mode='human',false)
 from recent i
 left join public.nexus_chatbot_inbound_jobs j on j.organization_id=o and j.phone_number_id=i.channel and j.message_id=i.meta_id and j.contact_phone=i.contact
 left join public.nexus_chatbot_routes_v3 r on r.org=o and r.channel=i.channel and r.source=i.meta_id and r.contact=i.contact
 left join public.nexus_chatbot_handoff_ack ack on ack.org=o and ack.channel=i.channel and ack.source_meta=i.meta_id and ack.contact=i.contact
 left join public.nexus_chatbot_outbound_operations op on op.organization_id=o and op.idempotency_key='chatbot:inbound:'||o::text||':'||i.channel||':'||i.meta_id
 left join public.nexus_chatbot_human_threads h on h.organization_id=o and h.channel=i.channel and h.contact=i.contact
 order by i.sent_at desc
$$;
revoke all on function public.nexus_chatbot_claim_message(uuid,text,text,uuid),public.nexus_chatbot_message_trace(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.nexus_chatbot_claim_message(uuid,text,text,uuid),public.nexus_chatbot_message_trace(uuid,uuid,text,text) to service_role;
-- Evita tratar como novas mensagens antigas no mesmo lote. Manter a lógica V3 local.
do $guard$
declare ddl text; anchor text:='phone:=msg->>''from''; meta:=msg->>''id'';';
begin
 ddl:=pg_get_functiondef('public.nexus_chatbot_route_client_event(text)'::regprocedure);
 if strpos(ddl,'dispatch_start')=0 then
   if strpos(ddl,anchor)=0 or strpos(ddl,'nexus_chatbot_v3_decide')=0 then raise exception 'Verifique a versão do roteamento V3'; end if;
   execute replace(ddl,anchor,anchor||$body$
   if coalesce(msg->>'timestamp','') !~ '^[0-9]{10}$' then continue; end if;
   inbound_at:=to_timestamp((msg->>'timestamp')::bigint);
   if inbound_at>now() or inbound_at<now()-interval '5 minutes'
     or inbound_at<(select date_trunc('second',activated_at) from public.nexus_chatbot_dispatch_start where singleton)
     then continue; end if;
   if not exists(select 1 from public.nexus_chatbot_configs v3config where v3config.organization_id=event_row.organization_id and v3config.active) then continue; end if;
$body$);
 end if;
end $guard$;
grant select on public.nexus_chatbot_dispatch_start to service_role;
commit;
