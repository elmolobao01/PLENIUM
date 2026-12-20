-- CORE 10.1 • aplicar em homologação antes do aplicativo
begin;
set local lock_timeout='5s';
set local search_path=pg_catalog,public;
do $guard$
declare
 obs text:=pg_get_functiondef('public.nexus_hotel_983_observe()'::regprocedure);
 inv text:=pg_get_functiondef('public.nexus_hotel_983_inventory(uuid,uuid,uuid,date,date,text)'::regprocedure);
begin
 if position('nexus_hotel_inventory_observations' in obs)=0 or position('nexus_hotel_require_scope' in inv)=0
 or position('nexus_hotel_policy_value' in inv)=0 or not exists(select from pg_class where oid='public.nexus_hotel_inventory_observations'::regclass and relrowsecurity)
 or (select count(*) from pg_trigger where tgfoid='public.nexus_hotel_983_observe()'::regprocedure
 and tgname in ('nexus_hotel_983_rooms','nexus_hotel_983_states') and tgenabled in ('O','A'))<>2 then
 raise exception 'Pré-requisitos do inventário divergentes. Confira a versão instalada.';end if;
 if exists(select from pg_trigger t where t.tgrelid='public.nexus_hotel_work_orders'::regclass and not t.tgisinternal
 and t.tgname<>'nexus_hotel_101_orders' and pg_get_functiondef(t.tgfoid) ilike '%nexus_hotel_inventory_observations%')
 then raise exception 'Já existe observação de ordens. Revisar antes de prosseguir.';end if;
end $guard$;
lock table public.nexus_hotel_work_orders,public.nexus_hotel_rooms,public.nexus_hotel_room_states in share row exclusive mode;
-- NULL designa a série antiga sem evidência das ordens. [] indica ausência observada.
alter table public.nexus_hotel_inventory_observations add column if not exists maintenance_windows jsonb;

create or replace function public.nexus_hotel_983_observe() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
declare rid uuid; targets uuid[]:='{}';
begin
 if tg_relid='public.nexus_hotel_rooms'::regclass then
  if tg_op='DELETE' or (tg_op='UPDATE' and (old.organization_id,old.unit_id) is distinct from (new.organization_id,new.unit_id)) then
   insert into public.nexus_hotel_inventory_observations(organization_id,unit_id,room_id,category,active,state,blocked,source,maintenance_windows)
    values(old.organization_id,old.unit_id,old.id,old.category,false,null,false,'retirada','[]');
  end if;
  if tg_op='DELETE' then return old;end if;
  targets:=array[new.id];
 elsif tg_relid='public.nexus_hotel_work_orders'::regclass then
  if tg_op<>'INSERT' and (old.area='maintenance' or old.source='post_maintenance') then targets:=array_append(targets,old.room_id);end if;
  if tg_op<>'DELETE' and (new.area='maintenance' or new.source='post_maintenance') then targets:=array_append(targets,new.room_id);end if;
 elsif tg_relid='public.nexus_hotel_room_states'::regclass then
  if tg_op='UPDATE' and old.state is not distinct from new.state and old.operations->'blocked' is not distinct from new.operations->'blocked' then return null;end if;
  targets:=array[case when tg_op='DELETE' then old.room_id else new.room_id end];
 else raise exception 'Origem não autorizada';end if;
 for rid in select distinct x from unnest(targets) x where x is not null order by x loop
  perform pg_advisory_xact_lock(hashtextextended(rid::text,101));
  insert into public.nexus_hotel_inventory_observations(organization_id,unit_id,room_id,category,active,state,blocked,source,maintenance_windows)
  select r.organization_id,r.unit_id,r.id,r.category,r.active,s.state,coalesce(s.operations->>'blocked'='true',false),tg_table_name||'.'||tg_op,
   coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'area',w.area,'start',case when w.area='cleaning' then w.created_at else w.block_from end,'end',w.block_until,'status',w.status) order by w.id)
   from public.nexus_hotel_work_orders w where (w.organization_id,w.unit_id,w.room_id)=(r.organization_id,r.unit_id,r.id)
    and ((w.area='maintenance' and w.block_from is not null and w.block_until is not null) or (w.area='cleaning' and w.source='post_maintenance')) and w.status not in ('done','cancelled')),'[]'::jsonb)
  from public.nexus_hotel_rooms r left join public.nexus_hotel_room_states s on s.room_id=r.id where r.id=rid;
 end loop;
 return null;
end $$;
revoke all on function public.nexus_hotel_983_observe() from public,anon,authenticated,service_role;
drop trigger if exists nexus_hotel_101_orders on public.nexus_hotel_work_orders;
create trigger nexus_hotel_101_orders after insert or delete or update of room_id,organization_id,unit_id,area,source,status,block_from,block_until
 on public.nexus_hotel_work_orders for each row execute function public.nexus_hotel_983_observe();

-- Linha de base contemporânea sem adulterar a instalação anterior.
insert into public.nexus_hotel_inventory_observations(organization_id,unit_id,room_id,category,active,state,blocked,source,maintenance_windows)
select r.organization_id,r.unit_id,r.id,r.category,r.active,s.state,coalesce(s.operations->>'blocked'='true',false),'10.1',
 coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'area',w.area,'start',case when w.area='cleaning' then w.created_at else w.block_from end,'end',w.block_until,'status',w.status) order by w.id)
 from public.nexus_hotel_work_orders w where (w.organization_id,w.unit_id,w.room_id)=(r.organization_id,r.unit_id,r.id)
 and ((w.area='maintenance' and w.block_from is not null and w.block_until is not null) or (w.area='cleaning' and w.source='post_maintenance')) and w.status not in ('done','cancelled')),'[]'::jsonb)
from public.nexus_hotel_rooms r left join public.nexus_hotel_room_states s on s.room_id=r.id
where not exists(select from public.nexus_hotel_inventory_observations o where (o.organization_id,o.unit_id,o.room_id)=(r.organization_id,r.unit_id,r.id) and o.maintenance_windows is not null);

create or replace function public.nexus_hotel_983_inventory(p_org uuid,p_unit uuid,p_actor uuid,p_from date,p_to date,p_category text)
returns jsonb language plpgsql stable security invoker set search_path=pg_catalog,public as $$
declare zone text; result jsonb;
begin
 if not coalesce(public.nexus_hotel_require_scope(p_org,p_unit,p_actor,false) in ('CLIENT_ADMIN','MANAGER') and p_to-p_from between 0 and 731,false)
 then raise exception 'Escopo ou período inválido';end if;
 zone:=coalesce(public.nexus_hotel_policy_value(p_org,p_unit)->>'timezone','America/Bahia');
 with timeline as (
 select o.*,lead(observed_at,1,'infinity'::timestamptz) over(partition by room_id order by observed_at,id) until_at
 from public.nexus_hotel_inventory_observations o where organization_id=p_org and unit_id=p_unit
 ), segments as (
 select t.*, (active and state is not null and maintenance_windows is not null
   and (nullif(p_category,'') is null or category is not distinct from p_category)) as valid
 from timeline t
 ), changes as (
 select s.*,min(observed_at) over(partition by room_id) as first_seen,
  max(until_at) filter(where not valid) over(partition by room_id order by observed_at,id rows between unbounded preceding and 1 preceding) as last_gap
 from segments s
 ), dates as (
 select p_from+n as day, (p_from+n)::timestamp at time zone zone as opening,
 (p_from+n+1)::timestamp at time zone zone as cutoff from generate_series(0,p_to-p_from) n
 ), positions as (
 select d.*,c.*,
 (c.state='maintenance' or exists(select 1 from jsonb_array_elements(c.maintenance_windows) w
  where w->>'area'='maintenance' and (w->>'start')::timestamptz<d.cutoff)) as maint,
 exists(select from jsonb_array_elements(c.maintenance_windows) w where w->>'area'='cleaning') as post_cleaning,
 (c.valid and c.first_seen<=d.opening and (c.last_gap is null or c.last_gap<=d.opening)) as known
 from dates d join changes c on c.observed_at<d.cutoff and c.until_at>=d.cutoff
 where c.active and d.cutoff<=now() and (nullif(p_category,'') is null or c.category=p_category)
 ), daily as (
 select day,count(*) rooms,count(*) filter(where state is null) missing,
 count(*) filter(where state='occupied') occupied,
 count(*) filter(where blocked or maint or post_cleaning) unavailable,count(*) filter(where maint) maintenance,
 count(*) filter(where state='occupied' and (blocked or maint or post_cleaning)) conflicts,
 bool_and(known and maintenance_windows is not null and state is not null) as complete,
 array_agg(room_id order by room_id) as room_ids,
 coalesce(array_agg(room_id order by room_id) filter(where blocked or maint or post_cleaning),'{}'::uuid[]) as blocked_ids
 from positions group by day)
 select coalesce(jsonb_agg(to_jsonb(daily) order by day),'[]') into result from daily;
 return jsonb_build_object('days',result,'timezone',zone,'version','10.1');
end $$;
revoke all on function public.nexus_hotel_983_inventory(uuid,uuid,uuid,date,date,text) from public,anon,authenticated;
grant execute on function public.nexus_hotel_983_inventory(uuid,uuid,uuid,date,date,text) to service_role;
notify pgrst,'reload schema';
commit;
