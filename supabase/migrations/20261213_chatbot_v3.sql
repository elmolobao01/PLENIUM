-- PLENIUM Chatbots V3. Pré-requisito: Gestão de Atendentes e Equipes V2.
begin;
set local lock_timeout='5s';
do $$ begin
 if to_regprocedure('plenium_chatbot_private.nexus_chatbot_human_manage_base(uuid,text,text,uuid,text,jsonb)') is null then raise exception 'Instale a V2 primeiro'; end if;
end $$;
alter table public.nexus_chatbot_handoff_ack add column if not exists purpose text not null default 'internal';
create table if not exists public.nexus_chatbot_routes_v3(
 org uuid, channel text, contact text, source text, kind text, rule jsonb, team uuid, created timestamptz default now(), primary key(org,channel,source));
alter table public.nexus_chatbot_routes_v3 enable row level security;
revoke all on public.nexus_chatbot_routes_v3 from public,anon,authenticated;
grant select,insert,delete on public.nexus_chatbot_routes_v3 to service_role;
create index if not exists chatbot_context_v3 on public.nexus_chatbot_routes_v3(org,channel,contact,created desc);

create table if not exists public.nexus_chatbot_v3_changes(org uuid,actor uuid,operation text,snapshot jsonb,changed_at timestamptz default now());
alter table public.nexus_chatbot_v3_changes enable row level security;
revoke all on public.nexus_chatbot_v3_changes from public,anon,authenticated;
create or replace function public.nexus_chatbot_v3_decide(o uuid,ctx jsonb,policy jsonb) returns jsonb
language plpgsql stable set search_path=pg_catalog,public as $$
declare x jsonb; t uuid; m text; cfg jsonb; reason text; dest jsonb:=policy->'external'; eligible boolean; full_team boolean; online boolean; direct boolean;
begin
 select value into x from jsonb_array_elements(policy->'rules') with ordinality rr(value,n)
 where value->>'active' is distinct from 'false' and lower(trim(value->>'value'))=lower(trim(ctx->>(value->>'field')))
 order by coalesce((value->>'priority')::int,100),n limit 1;
 direct:=coalesce(x->>'human'='true',false);
 if x is null and ctx ? 'previous' then
 select value into x from jsonb_array_elements(policy->'rules') where value=ctx->'previous' and value->>'active' is distinct from 'false' limit 1;
 end if;
 m:=coalesce(x->>'mode',case when x is not null then 'internal' else policy->>'mode' end,'internal');
 if m in ('internal','hybrid') then
 t:=case when x is null then nullif(policy->>'team','')::uuid else nullif(x->>'team','')::uuid end;
 select settings into cfg from public.nexus_chatbot_teams where org=o and id=t and settings->>'active' is distinct from 'false';
 if cfg is null then t:=null; end if;
 end if;
 cfg:=coalesce(cfg,policy,'{}');
 select count(*)>=coalesce((cfg->>'capacity')::int,100000) into full_team from public.nexus_chatbot_human_threads where organization_id=o and team_id is not distinct from t and mode='human' and owner_id is not null;
 select exists(select 1 from public.nexus_chatbot_agents g where g.org=o and public.nexus_chatbot_team_eligible(o,g.user_id,t,true)) into eligible;
 select exists(select 1 from public.nexus_chatbot_agents g where g.org=o and (t is null or g.settings->'teams' ? t::text)
 and g.settings->>'active' is distinct from 'false' and g.settings->>'assume' is distinct from 'false' and public.nexus_chatbot_team_role(o,g.user_id) is not null and g.presence_until>now() and g.settings->>'availability'='available' and public.nexus_chatbot_team_open(g.settings)) into online;
 reason:=case when m='external' then case when public.nexus_chatbot_team_open(policy) then 'external' else 'hours' end
 when m='hybrid' and policy->'fallback' ? 'choice' and lower(trim(ctx->>'subject'))='whatsapp externo' then 'choice'
 when not public.nexus_chatbot_team_open(cfg) then 'hours'
 when full_team or (online and not eligible) then 'capacity' when not eligible then 'away' else 'open' end;
 return jsonb_build_object('rule',x,'team',t,'mode',m,'reason',reason,'direct',direct,
 'outside',coalesce((m='external' and (reason='external') and public.nexus_chatbot_team_open(policy)) or (m='hybrid' and policy->'fallback' ? reason and reason<>'open'),false),
 'message',case when reason='hours' then coalesce(nullif(cfg->>'after_hours',''),'Estamos fora do horário de atendimento. Sua solicitação foi registrada.')
 when reason in ('capacity','away') then coalesce(nullif(cfg->>'unavailable',''),nullif(cfg->>'waiting',''),nullif(cfg->>'handoff',''),policy->>'unavailable',policy->>'handoff') else coalesce(nullif(cfg->>'handoff',''),nullif(cfg->>'waiting',''),policy->>'handoff',policy->>'waiting') end);
end $$;

create or replace function public.nexus_chatbot_v3_safe(o uuid,num text) returns boolean language sql stable set search_path=pg_catalog,public as $$
 select coalesce(num ~ '^[1-9][0-9]{7,14}$' and (num not like '55%' or num ~ '^55[1-9][1-9]([2-5][0-9]{7}|9[0-9]{8})$')
 and exists(select 1 from public.nexus_meta_whatsapp_connections where organization_id=o and connection_status='active')
 and not exists(select 1 from public.nexus_meta_whatsapp_connections where organization_id=o and connection_status='active'
 and (coalesce(regexp_replace(display_phone_number,'[^0-9]','','g'),'') in ('',num) or right(num,10)=right(regexp_replace(display_phone_number,'[^0-9]','','g'),10))),false)
$$;
create or replace function public.nexus_chatbot_team_settings(o uuid,a uuid,cmd text,d jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare r text:=public.nexus_chatbot_team_role(o,a); k uuid; s jsonb:=coalesce(d->'settings','{}'); item jsonb; start_at timestamptz; end_at timestamptz; tid uuid; uid uuid;
begin
 if r is null then return jsonb_build_object('error','Acesso indisponível.'); end if;
 if cmd in ('policy','agent','team') and (jsonb_typeof(s) is distinct from 'object' or exists(select 1 from jsonb_each(s) e where e.key in ('handoff','waiting','unavailable','closing','after_hours') and (jsonb_typeof(e.value)<>'string' or length(e.value#>>'{}')>1024))) then return jsonb_build_object('error','Revise as mensagens e os campos.'); end if;
 if cmd='profile' then
 if length(trim(coalesce(d->>'name',''))) not between 3 and 100 or d->>'name' ~* '^(usuário plenium|atendente · [a-f0-9]{8})$' or jsonb_typeof(d->'name')<>'string' then return jsonb_build_object('error','Informe seu nome completo.'); end if;
 update public.nexus_user_profiles set full_name=trim(d->>'name') where user_id=a and active and (organization_id=o or profile='NEXUS_ROOT');
 return '{"ok":true}';
 end if;
 if cmd='simulate' and r='admin' then return public.nexus_chatbot_v3_decide(o,(d->'context')-'previous',(select settings from public.nexus_chatbot_team_policy where org=o)); end if;
 if cmd='presence' then
  perform pg_advisory_xact_lock(hashtextextended(o::text,63210));
  if d->>'availability' is not null and d->>'availability' not in ('available','busy','away','offline') then return jsonb_build_object('error','Disponibilidade inválida.'); end if;
  update public.nexus_chatbot_agents set presence_until=now()+interval '90 seconds',
   settings=case when d ? 'availability' then jsonb_set(settings,'{availability}',d->'availability') else settings end
   where org=o and user_id=a and coalesce((settings->>'active')::boolean,true);
  if found then perform public.nexus_chatbot_dispatch(o); end if;
  return '{"ok":true}';
 end if;
 if cmd='list' then
  return jsonb_build_object('changes',case when r='admin' then (select jsonb_agg(z) from (select actor,operation,changed_at from public.nexus_chatbot_v3_changes where org=o and operation like '%_saved' order by changed_at desc limit 25) z) end,'role',r,'actor',a,'policy',(select settings from public.nexus_chatbot_team_policy where org=o),
   'options',coalesce((select jsonb_agg(jsonb_build_object('id',coalesce(q->>'id',q->>'question',q->>'pergunta'),'title',coalesce(q->>'title',q->>'question',q->>'pergunta'),'field',case when q ? 'id' then 'option' else 'subject' end)) from public.nexus_chatbot_configs c cross join lateral jsonb_array_elements(case when jsonb_typeof(c.faq::jsonb)='array' then c.faq::jsonb else '[]' end) q where c.organization_id=o and c.active and coalesce(q->>'question',q->>'pergunta',q->>'title') is not null and q->>'active' is distinct from 'false'),'[]'),
   'teams',coalesce((select jsonb_agg((to_jsonb(t)-'org')||jsonb_build_object('load',(select count(*) from public.nexus_chatbot_human_threads h where h.organization_id=o and h.team_id=t.id and h.mode='human' and h.owner_id is not null),'available',(select count(*) from public.nexus_chatbot_agents g where g.org=o and public.nexus_chatbot_team_eligible(o,g.user_id,t.id,true))) order by name) from public.nexus_chatbot_teams t where t.org=o),'[]'),
   'agents',coalesce((select jsonb_agg(jsonb_build_object('id',p.user_id,'name',coalesce(case when trim(p.full_name) !~* '^(usuário plenium|atendente · [a-f0-9]{8})$' then nullif(nullif(trim(p.full_name),''),p.profile) end,nullif(trim(u.raw_user_meta_data->>'full_name'),''),nullif(trim(u.raw_user_meta_data->>'name'),''),nullif(trim(u.raw_user_meta_data->>'display_name'),''),nullif(trim(u.raw_user_meta_data->>'nome'),''),nullif(trim(concat_ws(' ',u.raw_user_meta_data->>'given_name',u.raw_user_meta_data->>'family_name')),''),public.nexus_chatbot_agent_display_name(p.user_id),'Nome pendente'),
    'role',public.nexus_chatbot_team_role(o,p.user_id),'settings',g.settings,'present',coalesce(g.presence_until>now(),false),'active_count',(select count(*) from public.nexus_chatbot_human_threads h where h.organization_id=o and h.owner_id=p.user_id and h.mode='human')))
    from (select distinct on(user_id) * from public.nexus_user_profiles where (organization_id=o and profile in ('CLIENT_ADMIN','MANAGER','SUPERVISOR','OPERATOR')) or user_id=a and profile='NEXUS_ROOT' order by user_id,active desc) p
    left join auth.users u on u.id=p.user_id left join public.nexus_chatbot_agents g on g.org=o and g.user_id=p.user_id where p.active or g.user_id is not null),'[]'));
 end if;
 if cmd='metrics' then
  if r='agent' then return jsonb_build_object('error','Indicadores restritos à supervisão.'); end if;
  perform set_config('TimeZone',coalesce((select settings->>'timezone' from public.nexus_chatbot_team_policy where org=o),'America/Sao_Paulo'),true);
  start_at:=coalesce((d->>'from')::date,current_date-30); end_at:=coalesce((d->>'to')::date,current_date)+interval '1 day';
  tid:=nullif(d->>'team','')::uuid; uid:=nullif(d->>'agent','')::uuid;
  if end_at<=start_at or end_at-start_at>interval '367 days' then return jsonb_build_object('error','Selecione um período de até um ano.'); end if;
  return (with external_events as (select * from public.nexus_chatbot_routes_v3 where org=o and kind='external' and created>=start_at and created<end_at and uid is null and (tid is null or team=tid) and coalesce(d->>'mode','')<>'internal'), events as (
   select e.* from public.nexus_chatbot_human_audit e where coalesce(d->>'mode','')<>'external' and e.organization_id=o and occurred_at>=start_at and occurred_at<end_at
   and (tid is null or e.team_id=tid) and (uid is null or coalesce(e.target,e.actor)=uid)
  ), grouped as (select team_id,coalesce(target,actor) agent,action,count(*) n from events group by 1,2,3),
  times as (
   select e.action,e.occurred_at,e.id,e.channel,e.contact,
    (select max(b.occurred_at) from public.nexus_chatbot_human_audit b
     where b.organization_id=o and b.channel=e.channel and b.contact=e.contact and b.id<e.id and b.action='queue_human'
     and not exists(select 1 from public.nexus_chatbot_human_audit ended where ended.organization_id=o and ended.channel=e.channel
       and ended.contact=e.contact and ended.action in ('close','resume') and ended.id>b.id and ended.id<e.id)) as queued,
    (select max(b.occurred_at) from public.nexus_chatbot_human_audit b
     where b.organization_id=o and b.channel=e.channel and b.contact=e.contact and b.id<e.id and b.action in ('assume','auto_assign','reopen')
     and not exists(select 1 from public.nexus_chatbot_human_audit ended where ended.organization_id=o and ended.channel=e.channel
       and ended.contact=e.contact and ended.action in ('close','resume') and ended.id>b.id and ended.id<e.id)) as started
   from events e where e.action in ('assume','auto_assign','accepted','close'))
  select jsonb_build_object('volume',coalesce((select jsonb_agg(to_jsonb(grouped)) from grouped),'[]'),
    'received',case when uid is null and tid is null and coalesce(d->>'mode','')='' then (select count(distinct (channel,contact)) from public.nexus_chatbot_inbox_messages where organization_id=o and direction='inbound' and sent_at>=start_at and sent_at<end_at) end,
    'external',(select count(*) from external_events),
    'daily',(select jsonb_agg(jsonb_build_array(day,n) order by day) from (select day,count(*) n from (select occurred_at::date as day from events where action='queue_human' union all select created::date from external_events) z group by day) y),
    'waiting',(select count(*) from public.nexus_chatbot_human_threads where organization_id=o and mode='human' and owner_id is null and uid is null and (tid is null or team_id=tid) and coalesce(d->>'mode','')<>'external'),
    'active',(select count(*) from public.nexus_chatbot_human_threads h where coalesce(d->>'mode','')<>'external' and h.organization_id=o and h.mode='human' and h.owner_id is not null and (tid is null or h.team_id=tid) and (uid is null or h.owner_id=uid)),
    'waiting_seconds',avg(extract(epoch from occurred_at-queued)) filter(where action in ('assume','auto_assign')),
    'first_response_seconds',avg(extract(epoch from occurred_at-queued)) filter(where action='accepted' and queued is not null and not exists(
     select 1 from public.nexus_chatbot_human_audit previous where previous.organization_id=o and previous.channel=times.channel
       and previous.contact=times.contact and previous.action='accepted' and previous.occurred_at>=times.queued and previous.id<times.id)),
    'duration_seconds',avg(extract(epoch from occurred_at-started)) filter(where action='close')) from times);
 end if;
 if r<>'admin' then return jsonb_build_object('error','Operação restrita à administração.'); end if;
 if exists(select 1 from jsonb_each(s) x where x.key in ('active','assume','reopen','transfer','send','close','pause','resume') and jsonb_typeof(x.value)<>'boolean') then
  return jsonb_build_object('error','Permissões inválidas.'); end if;
 if s ? 'availability' and s->>'availability' not in ('available','busy','away','offline') then return jsonb_build_object('error','Disponibilidade inválida.'); end if;
 if jsonb_typeof(s)<>'object' or length(s::text)>16000 then return jsonb_build_object('error','Configuração inválida.'); end if;
 perform pg_advisory_xact_lock(hashtextextended(o::text,63210));
 if s ? 'capacity' and ((s->>'capacity')::int not between 1 and 10000) then return jsonb_build_object('error','Capacidade inválida.'); end if;
 if s ? 'method' and s->>'method' not in ('manual','sequential','least') then return jsonb_build_object('error','Método inválido.'); end if;
 if s ? 'timezone' and not exists(select 1 from pg_timezone_names where name=s->>'timezone') then return jsonb_build_object('error','Fuso horário inválido.'); end if;
 for item in select value from jsonb_array_elements(coalesce(s->'hours','[]')) union all
  select v from jsonb_each(coalesce(s->'exceptions','{}')) d cross join lateral jsonb_array_elements(case when jsonb_typeof(d.value)='array' then d.value else '[]' end) v loop
  if (item->>'day')::int not between 1 and 7 or (item->>'start')::time >= (item->>'end')::time or item->>'start' is null or item->>'end' is null then
   return jsonb_build_object('error','Horário inválido.');
  end if;
 end loop;
 if cmd='agent' then
  k:=(d->>'id')::uuid;
  if public.nexus_chatbot_team_role(o,k) is null or (public.nexus_chatbot_team_role(o,k)='admin' and k<>a and not exists(select 1 from public.nexus_user_profiles where organization_id=o and user_id=k and active)) then
   return jsonb_build_object('error','Usuário indisponível.'); end if;
  if exists(select 1 from jsonb_array_elements_text(coalesce(s->'teams','[]')) x where not exists(select 1 from public.nexus_chatbot_teams t where t.org=o and t.id=x::uuid)) then
   return jsonb_build_object('error','Equipe inválida.'); end if;
  if d ? 'expected' and d->'expected' is distinct from coalesce((select settings from public.nexus_chatbot_agents where org=o and user_id=k),'null'::jsonb) then return jsonb_build_object('error','O vínculo mudou. Reabra a edição.'); end if;
  insert into public.nexus_chatbot_agents as g(org,user_id,settings) values(o,k,s)
  on conflict(org,user_id) do update set settings=(g.settings-'capacity'-'hours')||excluded.settings;
 elsif cmd='team' then
  k:=nullif(d->>'id','')::uuid;
  if k is not null and d ? 'expected' and d->'expected' is distinct from (select settings from public.nexus_chatbot_teams where org=o and id=k) then return jsonb_build_object('error','A equipe mudou. Reabra a edição.'); end if;
  if nullif(s->>'supervisor','') is not null and coalesce(public.nexus_chatbot_team_role(o,(s->>'supervisor')::uuid),'invalid') not in ('supervisor','admin') then
   return jsonb_build_object('error','Supervisor inválido.'); end if;
  if k is null then insert into public.nexus_chatbot_teams(org,name,settings) values(o,btrim(d->>'name'),s);
  else update public.nexus_chatbot_teams set name=btrim(d->>'name'),settings=s where org=o and id=k;
   if not found then return jsonb_build_object('error','Equipe indisponível.'); end if;
  end if;
 elsif cmd='policy' then
  if s->>'mode' not in ('internal','hybrid','external','general') or (nullif(s->>'team','') is not null and not exists(select 1 from public.nexus_chatbot_teams where org=o and id=(s->>'team')::uuid))
   or (s ? 'fallback' and (jsonb_typeof(s->'fallback')<>'array' or not (s->'fallback' <@ '["choice","hours","away","capacity"]'::jsonb)))
   or exists(select 1 from jsonb_array_elements(s->'rules') x where x->>'field' is null or jsonb_typeof(x->'value') is distinct from 'string' or (x ? 'human' and jsonb_typeof(x->'human')<>'boolean') or (x ? 'active' and jsonb_typeof(x->'active')<>'boolean')) then return jsonb_build_object('error','Confira os destinos e condições.'); end if;
  if d ? 'expected' and d->'expected' is distinct from coalesce((select settings from public.nexus_chatbot_team_policy where org=o),'null'::jsonb) then return jsonb_build_object('error','A configuração mudou. Recarregue antes de salvar.'); end if;
  if (s->>'mode' in ('external','hybrid') or exists(select 1 from jsonb_array_elements(s->'rules') where value->>'mode' in ('external','hybrid'))) and
   (not public.nexus_chatbot_v3_safe(o,s#>>'{external,phone}') or length(trim(coalesce(s#>>'{external,name}',''))) not between 1 and 80 or length(coalesce(s#>>'{external,message}',''))>650 or concat(s#>>'{external,name}',s#>>'{external,message}') ~* '(https?:|www[.]|wa[.]me|[{}])') then return jsonb_build_object('error','Confira o contato externo, o DDI e a conexão ativa. Não inclua links ou variáveis.'); end if;
  if exists(select 1 from jsonb_array_elements(s->'rules') where value->>'active' is distinct from 'false' group by value->>'field',lower(trim(value->>'value')) having count(*)>1) then return jsonb_build_object('error','Há regras ativas duplicadas.'); end if;
  if exists(select 1 from jsonb_array_elements(coalesce(s->'rules','[]')) x where length(btrim(coalesce(x->>'value',''))) not between 1 and 250
   or x->>'field' not in ('subject','intent','option') or x->>'mode' not in ('internal','general','hybrid','external') or (x->>'priority')::int not between 1 and 999 or (nullif(x->>'team','') is not null and not exists(select 1 from public.nexus_chatbot_teams t where t.org=o and t.id=nullif(x->>'team','')::uuid))) then
   return jsonb_build_object('error','Regra de encaminhamento inválida.'); end if;
  insert into public.nexus_chatbot_v3_changes(org,actor,operation,snapshot) select o,a,cmd,settings from public.nexus_chatbot_team_policy where org=o;
  insert into public.nexus_chatbot_team_policy(org,settings) values(o,s) on conflict(org) do update set settings=excluded.settings;
 else return jsonb_build_object('error','Operação inválida.'); end if;
 insert into public.nexus_chatbot_v3_changes(org,actor,operation,snapshot) values(o,a,cmd||'_saved',d-'expected');
 return '{"ok":true}';
exception when data_exception or integrity_constraint_violation then return jsonb_build_object('error','Confira os dados informados e a duplicidade de nomes.');
end $$;


create or replace function public.nexus_chatbot_team_handoff(o uuid,c text,p text,l uuid,context jsonb) returns jsonb
language plpgsql set search_path=pg_catalog,public as $$
declare chosen uuid; cfg jsonb; policy jsonb; decision jsonb; prev jsonb; num text; src text:=coalesce(context->>'source',l::text);
begin
 perform pg_advisory_xact_lock(hashtextextended(o::text,63210));
 if not exists(select 1 from public.nexus_chatbot_human_threads where organization_id=o and channel=c and contact=p and lock_id=l and owner_id is null and mode<>'human') or exists(select 1 from public.nexus_chatbot_routes_v3 where org=o and channel=c and source=src) then return '{"ok":false}'; end if;
 select settings into policy from public.nexus_chatbot_team_policy where org=o;
 select rule into prev from public.nexus_chatbot_routes_v3 where org=o and channel=c and contact=p and created>now()-interval '24 hours' order by created desc limit 1;
 decision:=public.nexus_chatbot_v3_decide(o,context||jsonb_build_object('previous',prev),policy);
 chosen:=(decision->>'team')::uuid;
 if decision->>'mode'='external' and decision->>'outside'='false' then
 insert into public.nexus_chatbot_routes_v3(org,channel,contact,source,kind) values(o,c,p,src,'closed_hours');
 return jsonb_build_object('ok',true,'purpose','notice','message',coalesce(nullif(policy->>'after_hours',''),'Estamos fora do horário. Entre em contato mais tarde.'));
 end if;
 if decision->>'outside'='true' then
 num:=policy#>>'{external,phone}';
 if not public.nexus_chatbot_v3_safe(o,num) then return '{"ok":false}'; end if;
 insert into public.nexus_chatbot_routes_v3(org,channel,contact,source,kind,team) values(o,c,p,src,'external',chosen);
 return jsonb_build_object('ok',true,'purpose','external','message',concat(coalesce(nullif(policy#>>'{external,message}',''),'Inicie uma nova conversa pelo link abaixo.'),E'
',policy#>>'{external,name}',E'
https://wa.me/',num,'?text=Ol%C3%A1%2C%20gostaria%20de%20atendimento.'));
 end if;
 if public.nexus_chatbot_human_gate(o,c,p,l,'queue_human') is not true then return '{"ok":false}'; end if;
 insert into public.nexus_chatbot_routes_v3(org,channel,contact,source,kind,team) values(o,c,p,src,'internal',chosen);
 update public.nexus_chatbot_human_threads set queued_at=now(),team_id=chosen where organization_id=o and channel=c and contact=p;
 update public.nexus_chatbot_human_audit set team_id=chosen where id=(
  select id from public.nexus_chatbot_human_audit where organization_id=o and channel=c and contact=p and action='queue_human' order by id desc limit 1);
 return jsonb_build_object('ok',true,'purpose','internal','message',decision->>'message');
end $$;
create or replace function public.nexus_chatbot_ack_claim(p_id uuid) returns jsonb
language plpgsql set search_path=pg_catalog,public as $$
declare job public.nexus_chatbot_handoff_ack; receipt jsonb;
begin
 select * into job from public.nexus_chatbot_handoff_ack where id=p_id and state='pending' and next_attempt<=now() for update skip locked;
 if not found then return null; end if;
 if job.received_at<=now()-interval '24 hours' or job.received_at>now() or (job.purpose='external' and not public.nexus_chatbot_v3_safe(job.org,substring(job.body from 'wa[.]me/([0-9]+)')))
 or ((public.nexus_chatbot_has_active_contract(job.org,'CHATBOT_BASIC') or public.nexus_chatbot_has_active_contract(job.org,'CHATBOT_AI')) is not true)
 or not exists(select 1 from public.nexus_chatbot_human_threads where organization_id=job.org and channel=job.channel and contact=job.contact and ((job.purpose='internal' and mode='human') or (job.purpose<>'internal' and mode<>'human' and not coalesce(paused,false)))) or not exists(
  select 1 from public.nexus_meta_whatsapp_connections where organization_id=job.org and phone_number_id=job.channel and connection_status='active'
 ) then
  update public.nexus_chatbot_handoff_ack set state='blocked' where id=p_id;
  return null;
 end if;
 receipt:=public.nexus_chatbot_reserve_outbound(job.org,'chatbot:handoff:'||job.id::text);
 if receipt->>'allowed' is distinct from 'true' or receipt->>'duplicate'='true' or receipt->>'status' is distinct from 'reserved' then
  update public.nexus_chatbot_handoff_ack set state='blocked' where id=p_id;
  return null;
 end if;
 update public.nexus_chatbot_handoff_ack set state='reserved',operation_id=(receipt->>'operation_id')::uuid where id=p_id;
 return to_jsonb(job);
end $$;

create or replace function public.nexus_chatbot_route_client_event(event_key text) returns integer
language plpgsql set search_path=pg_catalog,public as $$
declare event_row record; msg jsonb; option_id text; subject_text text; intent_text text; ctx jsonb; l uuid;
 total int:=0; res jsonb; cfg jsonb; phone text; meta text; inbound_at timestamptz;
begin
 select organization_id,phone_number_id,event_payload into event_row
 from public.nexus_whatsapp_webhook_events where event_hash=event_key;
 if not found then return 0; end if;

 if not exists(select 1 from public.nexus_meta_whatsapp_connections c where c.organization_id=event_row.organization_id
 and c.phone_number_id=event_row.phone_number_id and c.connection_status='active') then return 0; end if;
 if (public.nexus_chatbot_has_active_contract(event_row.organization_id,'CHATBOT_BASIC') or
         public.nexus_chatbot_has_active_contract(event_row.organization_id,'CHATBOT_AI')) is not true then return 0; end if;
 perform pg_advisory_xact_lock(hashtextextended(event_row.organization_id::text,63210));
 select settings into cfg from public.nexus_chatbot_team_policy where org=event_row.organization_id;
 for msg in select m from jsonb_array_elements(event_row.event_payload->'entry') e,
  jsonb_array_elements(e->'changes') ch, jsonb_array_elements(coalesce(ch->'value'->'messages','[]')) m
  where ch->>'field'='messages' and ch->'value'->'metadata'->>'phone_number_id'=event_row.phone_number_id limit 25 loop
  phone:=msg->>'from'; meta:=msg->>'id';
  if phone is null or phone !~ '^[0-9]{5,24}$' or meta is null then continue; end if;
  subject_text:=msg->'text'->>'body';
  option_id:=coalesce(msg->'interactive'->'list_reply'->>'id',msg->'interactive'->'button_reply'->>'id');
  intent_text:=lower(regexp_replace(translate(trim(coalesce(subject_text,option_id,'')),
    'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ','aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC'),'[^[:alnum:] ]','','g'));
  ctx:=jsonb_build_object('subject',subject_text,'intent',intent_text,'option',option_id,'source',meta);
  if exists(select 1 from public.nexus_chatbot_routes_v3 where org=event_row.organization_id and channel=event_row.phone_number_id and source=meta) then continue; end if;
  if intent_text='whatsapp externo' then
   ctx:=ctx||jsonb_build_object('previous',(select rule from public.nexus_chatbot_routes_v3 where org=event_row.organization_id and channel=event_row.phone_number_id and contact=phone and created>now()-interval '24 hours' order by created desc limit 1));
  end if;
  res:=public.nexus_chatbot_v3_decide(event_row.organization_id,ctx,cfg);
  if option_id is distinct from 'pl:human' and intent_text !~ '^(ola )?((quero|preciso de|gostaria de|solicito) )?(falar com (um |uma )?(atendente|pessoa|humano)|atendimento humano|atendente humano|atendente)$'
   and not coalesce(intent_text='whatsapp externo' and cfg->'fallback' ? 'choice' and res->>'mode'='hybrid',false) and res->>'direct'='false' then
   if res->'rule'<>'null'::jsonb then
    insert into public.nexus_chatbot_routes_v3(org,channel,contact,source,kind,rule) values(event_row.organization_id,event_row.phone_number_id,phone,meta,'context',res->'rule') on conflict do nothing;
   end if;
   continue;
  end if;
  if event_row.organization_id='11de735a-4dfb-4b8d-b817-bda83d6df03a' and event_row.phone_number_id='1453993444467017' then continue; end if;
  if exists(select 1 from public.nexus_chatbot_human_audit h where h.organization_id=event_row.organization_id
    and h.channel=event_row.phone_number_id and h.contact=phone and h.action='queue_human' and h.details->>'source_meta'=meta) then continue; end if;
  l:=gen_random_uuid();
  if public.nexus_chatbot_human_gate(event_row.organization_id,event_row.phone_number_id,phone,l,'automatic') is not true then continue; end if;
  res:=public.nexus_chatbot_team_handoff(event_row.organization_id,event_row.phone_number_id,phone,l,ctx);
  if res->>'ok'='true' then
   if res->>'purpose'='internal' then
   update public.nexus_chatbot_human_audit set details=jsonb_build_object('source_meta',meta,'acknowledgement',res->>'message')
   where id=(select id from public.nexus_chatbot_human_audit where organization_id=event_row.organization_id
    and channel=event_row.phone_number_id and contact=phone and action='queue_human' order by id desc limit 1);
   end if;
   if coalesce(msg->>'timestamp','') ~ '^[0-9]{1,10}$' then
    inbound_at:=to_timestamp((msg->>'timestamp')::bigint);
    if inbound_at>now()-interval '24 hours' and inbound_at<=now() then
     insert into public.nexus_chatbot_handoff_ack(org,channel,contact,source_meta,received_at,body,purpose)
     values(event_row.organization_id,event_row.phone_number_id,phone,meta,inbound_at,
      left(coalesce(nullif(btrim(res->>'message'),''),'Sua solicitação de atendimento foi registrada. Aguarde um atendente por aqui.'),1024),res->>'purpose')
     on conflict(org,channel,source_meta) do nothing;
    end if;
   end if;
   total:=total+1;
  end if;
  perform public.nexus_chatbot_human_gate(event_row.organization_id,event_row.phone_number_id,phone,l,'release');
 end loop;
 if total>0 then perform public.nexus_chatbot_dispatch(event_row.organization_id); end if;
 return total;
end $$;

create or replace function public.nexus_chatbot_v3_can_assign(o uuid,a uuid,t uuid,p text default null,c text default null)
returns boolean language sql stable set search_path=pg_catalog,public as $$
 with rules as (select coalesce(case when t is null then (select settings from public.nexus_chatbot_team_policy where org=o) else (select settings from public.nexus_chatbot_teams where org=o and id=t) end,'{}') cfg)
 select public.nexus_chatbot_team_eligible(o,a,t,true) and public.nexus_chatbot_team_open(cfg)
 and (select count(*) from public.nexus_chatbot_human_threads h where h.organization_id=o and h.team_id is not distinct from t and h.mode='human' and h.owner_id is not null and (p is null or h.contact<>p or h.channel<>c))<coalesce((cfg->>'capacity')::int,100000) from rules
$$;

create or replace function public.nexus_chatbot_human_manage(p_org uuid,p_channel text,p_contact text,p_actor uuid,p_action text,p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare h public.nexus_chatbot_human_threads; cfg jsonb; r text; team uuid; target_user uuid; answer jsonb; event_id bigint;
begin
 if p_action='seen' and not public.nexus_chatbot_team_can_read(p_org,p_actor,p_channel,p_contact) then return jsonb_build_object('error','Atendimento indisponível.'); end if;
 if p_action='seen' then return plenium_chatbot_private.nexus_chatbot_human_manage_base(p_org,p_channel,p_contact,p_actor,p_action,p_data); end if;
 if p_action='finish_send' then
  answer:=plenium_chatbot_private.nexus_chatbot_human_manage_base(p_org,p_channel,p_contact,p_actor,p_action,p_data);
  if answer->>'ok'='true' then
   update public.nexus_chatbot_human_audit e set team_id=h1.team_id from public.nexus_chatbot_human_threads h1
   where h1.organization_id=p_org and h1.channel=p_channel and h1.contact=p_contact and e.id=(
    select id from public.nexus_chatbot_human_audit where organization_id=p_org and channel=p_channel and contact=p_contact and actor=p_actor
    and action=p_data->>'outcome' order by id desc limit 1);
  end if;
  return answer;
 end if;
 r:=public.nexus_chatbot_team_role(p_org,p_actor);
 if r is null or p_action not in ('assume','reopen','transfer','close','pause','resume','send') or not public.nexus_chatbot_team_can_read(p_org,p_actor,p_channel,p_contact) then return jsonb_build_object('error','Acesso indisponível.'); end if;
 perform pg_advisory_xact_lock(hashtextextended(p_org::text,63210));
 select * into h from public.nexus_chatbot_human_threads where organization_id=p_org and channel=p_channel and contact=p_contact for update;
 select settings into cfg from public.nexus_chatbot_agents where org=p_org and user_id=p_actor;
 if r='supervisor' and h.team_id is not null and h.owner_id is distinct from p_actor
 and not exists(select 1 from public.nexus_chatbot_teams t where t.org=p_org and t.id=h.team_id and
  (t.settings->>'supervisor'=p_actor::text or coalesce(cfg->'teams' ? h.team_id::text,false))) then
  return jsonb_build_object('error','Atendimento fora das equipes autorizadas.'); end if;
 if coalesce((cfg->>'active')::boolean,true)=false or coalesce((cfg->>p_action)::boolean,true)=false then
  return jsonb_build_object('error','Ação desabilitada para este atendente.');
 end if;
 if (p_action in ('assume','reopen') and h.owner_id is distinct from p_actor and not public.nexus_chatbot_v3_can_assign(p_org,p_actor,h.team_id))
 or (p_action='reopen' and h.team_id is not null and r<>'admin' and not coalesce(cfg->'teams' ? h.team_id::text,false)) then
  return jsonb_build_object('error','Atendente não elegível para a fila.');
 end if;
 if p_action='close' and h.mode is distinct from 'human' then return jsonb_build_object('error','Atendimento já finalizado ou inativo.'); end if;
 if p_action='transfer' then
  team:=case when p_data->>'team'='00000000-0000-0000-0000-000000000000' then null else coalesce(nullif(p_data->>'team','')::uuid,h.team_id) end;
  target_user:=nullif(p_data->>'target','')::uuid;
  if length(btrim(coalesce(p_data->>'reason',''))) not between 1 and 250 or length(coalesce(p_data->>'notes',''))>1000 then return jsonb_build_object('error','Informe um motivo válido.'); end if;
  if team is not null and not exists(select 1 from public.nexus_chatbot_teams t where t.org=p_org and t.id=team and coalesce((t.settings->>'active')::boolean,true)) then return jsonb_build_object('error','Equipe indisponível.'); end if;
  if h.mode is distinct from 'human' or h.lock_id is not null or (r='agent' and h.owner_id is distinct from p_actor)
   or not exists(select 1 from public.nexus_meta_whatsapp_connections where organization_id=p_org and phone_number_id=p_channel and connection_status='active') then
   return jsonb_build_object('error','Transferência indisponível.');
  end if;
  if target_user is not null and not public.nexus_chatbot_v3_can_assign(p_org,target_user,team,p_contact,p_channel) then
   return jsonb_build_object('error','Atendente não elegível para a equipe.');
  end if;
  if h.team_id is not distinct from team and h.owner_id is not distinct from target_user then return '{"ok":true}'; end if;
  update public.nexus_chatbot_human_threads set team_id=team,owner_id=target_user,queued_at=case when target_user is null then now() else queued_at end,paused=true where organization_id=p_org and channel=p_channel and contact=p_contact;
  insert into public.nexus_chatbot_human_audit(organization_id,channel,contact,actor,target,team_id,action,details)
  values(p_org,p_channel,p_contact,p_actor,target_user,team,'transfer',jsonb_build_object('reason',btrim(p_data->>'reason'),'notes',p_data->>'notes','previous_owner',h.owner_id));
  perform public.nexus_chatbot_dispatch(p_org);
  return '{"ok":true}';
 end if;
 answer:=plenium_chatbot_private.nexus_chatbot_human_manage_base(p_org,p_channel,p_contact,p_actor,p_action,p_data);
 if answer->>'ok'='true' and p_action in ('assume','reopen','close','resume','pause') then
  select id into event_id from public.nexus_chatbot_human_audit where organization_id=p_org and channel=p_channel and contact=p_contact and actor=p_actor and action=p_action order by id desc limit 1;
  update public.nexus_chatbot_human_audit set team_id=h.team_id where id=event_id;
  if p_action in ('close','resume') then
   if p_action='close' then
    update public.nexus_chatbot_human_threads set paused=false,owner_id=null where organization_id=p_org and channel=p_channel and contact=p_contact;
    if to_regclass('public.nexus_chatbot_human_pauses') is not null then
     delete from public.nexus_chatbot_human_pauses where organization_id=p_org and phone_number_id=p_channel and contact_phone=p_contact and last_human_at<=now();
    end if;
    begin
     insert into public.nexus_chatbot_handoff_ack(org,channel,contact,source_meta,received_at,body,purpose)
     select p_org,p_channel,p_contact,'close:'||event_id,i.sent_at,left(q.settings->>'closing',1024),'close'
     from public.nexus_chatbot_team_policy q cross join lateral (select sent_at from public.nexus_chatbot_inbox_messages where organization_id=p_org and channel=p_channel and contact=p_contact and direction='inbound' order by sent_at desc limit 1) i
     where q.org=p_org and q.settings->>'sendClose'='true' and nullif(trim(q.settings->>'closing'),'') is not null and i.sent_at>now()-interval '24 hours' and i.sent_at<=now() on conflict do nothing;
    exception when others then raise warning 'Falha ao agendar confirmação de encerramento'; end;
   end if;
   update public.nexus_chatbot_human_threads set team_id=null,queued_at=null where organization_id=p_org and channel=p_channel and contact=p_contact;
   perform public.nexus_chatbot_dispatch(p_org);
  end if;
 end if;
 return answer;
exception when data_exception then return jsonb_build_object('error','Parâmetros inválidos.');
end $$;

do $acl$
declare f regprocedure;
begin
 foreach f in array array[
 'public.nexus_chatbot_v3_can_assign(uuid,uuid,uuid,text,text)'::regprocedure,
 'public.nexus_chatbot_v3_safe(uuid,text)'::regprocedure,
 'public.nexus_chatbot_v3_decide(uuid,jsonb,jsonb)'::regprocedure,
 'public.nexus_chatbot_team_role(uuid,uuid)'::regprocedure,
 'public.nexus_chatbot_team_open(jsonb,timestamptz)'::regprocedure,
 'public.nexus_chatbot_team_eligible(uuid,uuid,uuid,boolean)'::regprocedure,
 'public.nexus_chatbot_dispatch(uuid)'::regprocedure,
 'public.nexus_chatbot_dispatch_due()'::regprocedure,
 'public.nexus_chatbot_ack_claim(uuid)'::regprocedure,
 'public.nexus_chatbot_ack_defer(uuid)'::regprocedure,
 'public.nexus_chatbot_ack_finish(uuid,text,text,text,text)'::regprocedure,
 'public.nexus_chatbot_team_inbox_visible(uuid,uuid,jsonb)'::regprocedure,
 'public.nexus_chatbot_team_visible(uuid,uuid,uuid,uuid)'::regprocedure,
 'public.nexus_chatbot_team_can_read(uuid,uuid,text,text)'::regprocedure,
 'public.nexus_chatbot_route_client_event(text)'::regprocedure,
 'public.nexus_chatbot_team_settings(uuid,uuid,text,jsonb)'::regprocedure,
 'public.nexus_chatbot_team_handoff(uuid,text,text,uuid,jsonb)'::regprocedure,
 'public.nexus_chatbot_team_history(uuid,uuid,text,text,text,timestamptz,text,integer,text,uuid,uuid)'::regprocedure,
 'public.nexus_chatbot_human_manage(uuid,text,text,uuid,text,jsonb)'::regprocedure] loop
 execute format('revoke all on function %s from public,anon,authenticated',f);
 execute format('grant execute on function %s to service_role',f);
 end loop;
end $acl$;
commit;
