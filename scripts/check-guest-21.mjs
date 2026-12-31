import {PGlite} from '@electric-sql/pglite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite()
try{
const sql=fs.readFileSync(process.argv[2],'utf8')
const original=fs.readFileSync('supabase/migrations/PLENIUM-11.4.sql','utf8')
const legacy=original.slice(original.indexOf(' if automatic then\n perform pg_advisory_xact_lock'),original.indexOf(' args:=t.args||jsonb_build_object(\'guest\',guestid'))
await db.exec(`create role anon;create role authenticated;create role service_role;
create table nexus_hotel_guests(id uuid primary key,organization_id uuid,unit_id uuid,name text,active boolean,phone text,email text,cpf text,passport text,document text,birth_date date,street text,address_number text,city text,uf text,country text,nationality text,rg text,cep text,complement text,district text,capture_channel_id uuid,updated_at timestamptz);
create table nexus_hotel_online_requests(id uuid primary key default gen_random_uuid(),org uuid,unit uuid,person jsonb,state text,reservation uuid);
create table nexus_hotel_reservations(id uuid primary key default gen_random_uuid(),organization_id uuid,unit_id uuid,guest_id uuid,status text,actual_checkin_at timestamptz,tariff_total numeric default 650);
create table ctx(c jsonb);
create function nexus_hotel_access_context(uuid) returns jsonb language sql as $$ select c from public.ctx $$;
create function nexus_hotel_online(a uuid,u uuid,s text,person jsonb,t text) returns uuid language plpgsql as $$
declare o uuid:=a;automatic boolean:=true;internal boolean:=t='manual';guestid uuid;
begin
${legacy}
return guestid;end if;return null;end $$;`)
await db.exec(sql);await db.exec(sql)
const q=async(s,...a)=>(await db.query(s,a)).rows[0]
const [o,u,b,a]=Array.from({length:4},()=>crypto.randomUUID())
const d={cpf:'529.982.247-25',name:'Pessoa Teste',phone:'71999999999'}
const c={organization_id:o,role:'MANAGER',products:[{code:'HOTELARIA_ECO'}],units:[{id:u},{id:b}]}
await q('insert into ctx values($1)',c)
const resolve=async(data=d,unit=u,org=o)=>(await q('select p21_resolve($1,$2,$3,true) x',org,unit,data)).x
await assert.rejects(resolve({...d,cpf:'11111111111'}))
const request=await q("insert into nexus_hotel_online_requests(org,unit,person,state) values($1,$2,$3,'pending') returning *",o,u,d)
const g=await resolve()
assert.equal(g.id,request.linked_guest)
for(const mode of ['manual','auto'])assert.equal((await q("select nexus_hotel_online($1,$2,'',$3,$4) x",o,u,d,mode)).x,g.id)
assert.equal((await resolve({...d,cpf:'52998224725'})).id,g.id)
assert.equal((await resolve({...d,name:'Outra Pessoa'})).review,true)
const other=await resolve(d,b)
assert.equal(other.root,g.id)
assert.notEqual((await resolve(d,b,a)).root,g.id)
const passport={...d,cpf:'',passport:'AB-12345',issuer:'US',doc_kind:'passport'}
assert.notEqual((await resolve(passport)).id,(await resolve({...passport,issuer:'AR'})).id)
const r=await q("insert into nexus_hotel_reservations(organization_id,unit_id,guest_id,status) values($1,$2,$3,'reserved') returning id",o,u,g.id)
await q("update nexus_hotel_online_requests set state='confirmed',reservation=$1",r.id)
const enter=()=>q("update nexus_hotel_reservations set status='occupied' returning tariff_total,status")
await assert.rejects(enter(),/Complete/)
const complete=()=>q('select p21_save($1,$2,$3,$4,$5,$6,true)',a,o,u,g.id,{birth_date:'1980-01-01',city:'Salvador',street:'Rua A',nationality:'Brasileira',country:'Brasil'},r.id)
await q('update ctx set c=$1',{...c,role:'OPERATOR'})
await assert.rejects(complete(),/gestão/)
await q('update ctx set c=$1',{...c,role:'OPERATOR',permissions:['hotel.guest.complete']})
await complete()
assert.equal((await q("select registration_state s from nexus_hotel_guests where id=$1",other.id)).s,'complete')
assert.equal((await q('select status from nexus_hotel_reservations')).status,'reserved')
assert.equal(Number((await enter()).tariff_total),650)
for(const state of ['cancelled','expired']){
await q('update nexus_hotel_online_requests set state=$1',state)
assert.equal((await resolve()).id,g.id)}
assert.equal((await q("select has_function_privilege('anon','p21_resolve(uuid,uuid,jsonb,boolean)','EXECUTE') flag")).flag,false)
assert.equal((await q("select has_function_privilege('service_role','p21_resolve(uuid,uuid,jsonb,boolean)','EXECUTE') flag")).flag,true)
await db.exec("drop function nexus_hotel_online(uuid,uuid,text,jsonb,text);create table nexus_hotel_online_pages(config jsonb)")
const rpc=original.slice(original.indexOf('create or replace function public.nexus_hotel_online('),original.indexOf('revoke all on function public.nexus_hotel_online,'))
await db.exec(rpc)
await db.exec(sql)
const patched=(await q("select prosrc from pg_proc where proname='nexus_hotel_online'")).prosrc
assert.ok(patched.includes('public.p21_resolve(')&&patched.includes('nexus_hotel_finance(')&&!patched.includes('insert into nexus_hotel_guests'))
if(process.argv[3])await db.exec(fs.readFileSync(process.argv[3],'utf8'))
console.log('OK')
}catch(e){console.log(e.message,e.where,e.position,e.stack.slice(0,255));process.exit(1)}
process.exit()
