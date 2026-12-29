import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite({onNotice:n=>{if(n.severity==='WARNING') console.log(n.message)}})
try{
await db.exec(`create role anon; create role authenticated;create role service_role;create table nexus_hotel_online_requests(id uuid primary key default gen_random_uuid(),org uuid,unit uuid,person jsonb,events jsonb,state text,arrival date,departure date,quote jsonb,expires timestamptz,reported timestamptz,link text,due numeric,method text,reservation uuid,decided_by uuid);create table nexus_hotel_reservations(id uuid primary key default gen_random_uuid(),organization_id uuid,unit_id uuid,status text,arrival date,departure date,planned_checkin_at timestamptz,planned_checkout_at timestamptz,guest_id uuid,room_id uuid,lodging_policy jsonb,occupancy_snapshot jsonb,tariff_total numeric);create table nexus_hotel_guests(id uuid,organization_id uuid,unit_id uuid,name text,phone text,email text,active boolean,updated_at timestamptz);create table nexus_hotel_rooms(id uuid,organization_id uuid,unit_id uuid,capacity int);create table nexus_hotel_online_pages(org uuid,unit uuid,config jsonb);create table nexus_user_profiles(user_id uuid,organization_id uuid,profile text,active boolean);create table nexus_chatbot_configs(organization_id uuid,active boolean,notifications jsonb);create table nexus_meta_whatsapp_connections(organization_id uuid,phone_number_id text,connection_status text,portal_mode text);create table nexus_chatbot_human_threads(organization_id uuid,channel text,contact text,paused boolean,mode text);create table mock(ctx jsonb,contract boolean,wallet boolean);create function nexus_hotel_access_context(uuid) returns jsonb language sql as $$ select ctx from public.mock $$;create function nexus_chatbot_has_active_contract(uuid,text) returns boolean language sql as $$ select contract from public.mock $$;create function nexus_chatbot_reserve_outbound(uuid,text)returns jsonb language sql as $$ select jsonb_build_object('operation_id',gen_random_uuid(),'status','reserved','allowed',wallet) from public.mock $$;create function nexus_chatbot_finalize_outbound(uuid,text,text,text) returns boolean language sql as $$select true$$;`)
const migration=process.argv[2]+'/PLENIUM-12.2.4.sql'
for(const f of [...['11.6.1-Avisos','12.2','12.2.1-horarios','12.2.2'].map(x=>process.argv[2]+'/PLENIUM-'+x+'.sql'),migration,migration]){console.log(f);await db.exec(readFileSync(f,'utf8'))}
const q=async(sql,...args)=>(await db.query(sql,args)).rows[0]
const [org,u,a,id,room,g,who]=Array.from({length:7},()=>crypto.randomUUID())
const expected={id:g,name:'Teste',phone:'71999990000',email:null}
const ctx={organization_id:org,role:'CLIENT_ADMIN',products:[{code:'HOTELARIA_ECO'}],units:[{id:u}]}
const cfg={enabled:true,live:true,items:Object.fromEntries(['pre_invite','pre_remind','pre_received','confirmed'].map(k=>[k,{enabled:true,template:'test'}]))}
await q('insert into mock values($1,false,true)',ctx)
await q('insert into nexus_chatbot_configs values($1,true,$2)',org,cfg)
await q("insert into nexus_meta_whatsapp_connections values($1,'123','active','normal')",org)
await q("insert into nexus_hotel_rooms values($1,$2,$3,2)",room,org,u)
await q("insert into nexus_hotel_guests values($1,$2,$3,'Teste','71999990000',null,true,now())",g,org,u)
await q(`insert into nexus_hotel_reservations values($1,$2,$3,'reserved',current_date+1,current_date+2,now()+interval '12 hours',now()+interval '36 hours',$4,$5,'{}','{"adults":2}',100)`,id,org,u,g,room)
const act=async(op,data={},hash=null,actor=a,unit=u)=>(await q('select plenium_precheckin_action($1,$2,$3,$4,$5,$6) x',actor,unit,id,hash,op,data)).x
const h='a'.repeat(64),b='b'.repeat(64)
await q("update mock set contract=true,ctx=$1",{...ctx,products:[{code:'HOTELARIA_CORE'}]})
await assert.rejects(act('issue',{},h),/Acesso/)
await q('update mock set contract=false,ctx=$1',ctx)
await act('issue',{},h)
await assert.rejects(act('issue',{},b),/ativo/)
await act('consent',{expected})
await act('consent',{expected})
const job=async(k='pre_invite')=>await q('select * from plenium_booking_jobs where stay_id=$1 and event_key=$2',id,k)
const jid=(await job()).id
const claim=async(v=null)=>(await q('select plenium_booking_claim($1,$2) x',jid,v)).x
for(const [sql,why] of [['select 1','contract'],["update nexus_meta_whatsapp_connections set connection_status='off'",'channel'],['update mock set wallet=false','wallet']]){
await q(sql)
let x=await claim()
if(x)await claim(x.version+':'+b)
assert.equal((await job()).reason,why)
await db.exec("update mock set contract=true,wallet=true;update nexus_meta_whatsapp_connections set connection_status='active';update plenium_booking_jobs set state='pending',reason=null;")
}
let x=await claim()
assert.ok(await claim(x.version+':'+b))
assert.equal(await claim(),null)
for(const t of [h,b])assert.equal((await act('open',{},t,null)).state,'pending')
const person={name:'Fulano',type:'adult'},submission={name:'Teste',phone:'71999990000',email:'teste@example.org',accepted:true,companions:[person]}
await assert.rejects(act('submit',{...submission,companions:[person,person]},h,null))
await act('submit',submission,h,null)
assert.equal((await job('pre_remind')).state,'obsolete')
assert.equal((await job('pre_received')).state,'pending')
const stamp=(await q('select submitted_at::text stamp from plenium_precheckin')).stamp
await assert.rejects(act('link_people',{stamp,ids:[who]}),/Cadastro/)
await q("insert into nexus_hotel_guests values($1,$2,$3,'Fulano',null,null,true,now())",who,org,u)
await act('link_people',{stamp,ids:[who]})
await act('withdraw')
await act('revoke')
await assert.rejects(act('open',{},h,null),/indisponível/)
await q('update mock set ctx=$1',{...ctx,organization_id:who})
await assert.rejects(act('status'),/Reserva/)
await q('update mock set ctx=$1',{...ctx,products:[{code:'HOTELARIA_INTEGRA'}],units:[{id:u},{id:who}]})
await assert.rejects(act('status',{},null,a,who),/Reserva/)
await act('issue',{},h)
await q("update plenium_precheckin set expires=now()-interval '1 hour'")
await assert.rejects(act('open',{},h,null),/indisponível/)
await act('issue',{},b)
await act('consent',{expected})
const prev=await job('pre_remind')
await q("update nexus_hotel_reservations set arrival=arrival+1,departure=departure+1,planned_checkin_at=planned_checkin_at+interval '1 day'")
assert.ok((await job('pre_remind')).due_at>prev.due_at)
await assert.rejects(act('open',{},b,null),/indisponível/)
await q("update nexus_hotel_reservations set status='cancelled'")
assert.equal((await job('pre_remind')).state,'obsolete')
const online=crypto.randomUUID()
await q(`insert into nexus_hotel_reservations values($1,$2,$3,'reserved',current_date+1,current_date+2,now()+interval '12 hours',now()+interval '36 hours',$4,$5,'{}','{"adults":2}',100)`,online,org,u,g,room)
await q(`insert into nexus_hotel_online_requests(org,unit,person,state,arrival,departure,quote,reservation,decided_by) values($1,$2,'{"notifyWhatsApp":true,"phone":"71999990000"}','pending',current_date+1,current_date+2,'{}',$3,$4)`,org,u,online,a)
await db.exec("update nexus_hotel_online_requests set state='confirmed';update nexus_hotel_online_requests set state='confirmed'")
assert.equal((await q("select count(*) n from plenium_booking_jobs where event_key='pre_invite' and stay_id=$1",online)).n,1)
assert.equal((await q("select count(*) n from plenium_booking_jobs where event_key='confirmed' and stay_id is null")).n,1)
await q("select plenium_precheckin_action($1,$2,$3,null,'withdraw')",a,u,online)
assert.equal((await q("select count(*) n from plenium_booking_jobs where state='pending' and (stay_id=$1 or source_id in(select id from nexus_hotel_online_requests))",online)).n,0)
await q("select plenium_precheckin_action($1,$2,$3,null,'consent',$4)",a,u,online,{expected})
assert.equal((await q("select count(*) n from plenium_booking_jobs where state='pending' and stay_id=$1",online)).n,2)
await q("update nexus_hotel_reservations set status='occupied' where id=$1",online)
assert.equal((await q("select count(*) n from plenium_booking_jobs where stay_id=$1 and state='pending'",online)).n,0)
assert.equal((await q("select plenium_booking_test($1,$2,'pre_invite','5571999990000') ok",a,org)).ok,true)
assert.equal((await q("select plenium_booking_test($1,$2,'pre_invite','5571999990000') ok",a,org)).ok,false)
assert.equal((await q("select has_table_privilege('anon','plenium_stay_permission','SELECT') ok")).ok,false)
assert.equal((await q("select has_function_privilege('authenticated','plenium_booking_claim(uuid,text,text)','EXECUTE') ok")).ok,false)
console.log("SQL 12.2.4 OK")
}catch(e){console.error(e.message,e.where,e.detail,e.stack.slice(0,200));process.exit(1)}process.exit()
