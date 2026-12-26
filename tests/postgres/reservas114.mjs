import {PGlite} from '@electric-sql/pglite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite()
const read=v=>fs.readFileSync('supabase/migrations/PLENIUM-'+v+'.sql','utf8')
const run=async(sql,args=[])=> (await db.query(sql,args)).rows[0]?.v
try{
await db.exec(`create role anon;create role authenticated;create role service_role;
create table nexus_products(id uuid primary key default gen_random_uuid(),code text unique,name text,category text,product_type text,segment text,description text,monthly_price numeric,annual_price numeric,implementation_fee numeric,standalone bool,combo_eligible bool,active bool);
create table nexus_contracts(id uuid primary key default gen_random_uuid(),client_id uuid,start_date date,end_date date,status text,gross_value numeric,net_value numeric,value numeric,discount_pct numeric,discount_value numeric);
create table nexus_contract_items(contract_id uuid,product_id uuid,catalog_snapshot jsonb);
create table nexus_hotel_reservations(id uuid primary key);
create function nexus_create_contract_with_due_day(p_product_ids uuid[],p_payment_due_day integer,p_client_id uuid,p_start_date date,p_duration_months integer) returns jsonb language plpgsql as $$
declare k uuid;
begin
 insert into nexus_contracts(client_id,start_date,status,gross_value) select p_client_id,p_start_date,'active',sum(monthly_price)*p_duration_months from nexus_products where id=any(p_product_ids) returning id into k;
 insert into nexus_contract_items select k,unnest(p_product_ids),'{}'::jsonb;return jsonb_build_object('id',k);
end $$;
create table scope(ctx jsonb);
create function nexus_hotel_access_context(uuid) returns jsonb language sql as $$select ctx from scope$$;
create function nexus_hotel_identity(uuid,uuid,uuid,jsonb) returns jsonb language sql as $$select '{}'::jsonb$$;
create function nexus_hotel_policy_value(uuid,uuid) returns jsonb language sql as $$select '{"timezone":"America/Bahia"}'::jsonb$$;
`+read('11.3').split('create table if not exists public.nexus_hotel_online_pages')[1].split('alter table public.nexus_hotel_online_pages')[0].replace(/^/,'create table public.nexus_hotel_online_pages'))
for(let i=0;i<2;i++)await db.exec(read('11.4'))
console.log('migration x2 OK')
await db.exec("insert into nexus_products(code,monthly_price,active,standalone) values ('HOTELARIA_ECO',179.90,true,true),('WEBSITE_PRO',199.90,true,true)")
const ids=(await db.query('select id,code from nexus_products')).rows;
const create=(...codes)=>run("select nexus_contract114($1) v",[{p_client_id:client,p_product_ids:ids.filter(x=>codes.includes(x.code)).map(x=>x.id),p_payment_due_day:1,p_start_date:'2026-12-26',p_duration_months:12,p_billing_cycle:'monthly'}])
let client=crypto.randomUUID();
await create('RESERVAS_CORE');assert.equal(+await run('select gross_value v from nexus_contracts'),1078.8)
client=crypto.randomUUID();
assert.equal((await create('HOTELARIA_ECO','RESERVAS_ECO','WEBSITE_PRO')).net_value,3356.4)
assert.equal((await create('RESERVAS_CORE')).net_value,598.8)
console.log('prices OK')
const org=crypto.randomUUID(),u=crypto.randomUUID(),actor=crypto.randomUUID(),id=crypto.randomUUID(),secret='a'.repeat(64)
const ctx={organization_id:org,role:'MANAGER',products:[{code:'HOTELARIA_ECO'}],units:[{id:u}]}
await db.query('insert into scope values ($1)',[ctx])
await db.query("insert into nexus_hotel_online_pages(org,unit,manager,slug,config) values ($1,$2,$3,'teste',$4)",[org,u,actor,{enabled:true,published:true}])
const guest=(op,data={})=>run("select nexus_hotel_online(null,null,'teste',$1,'abc') v",[{op,secret,...data}])
const admin=(op,data={})=>run('select nexus_hotel_online($1,$2,null,$3,null) v',[actor,u,{op,id,...data}])
assert.equal((await guest('open')).error,'closed')
ctx.products.push({code:'RESERVAS_ECO'})
await db.query('update scope set ctx=$1',[ctx])
await db.query(`insert into nexus_hotel_online_requests(id,org,unit,secret,room,category,arrival,departure,expires,state,fingerprint,args,quote,terms,due,method) values ($1,$2,$3,$4,gen_random_uuid(),'A',current_date+1,current_date+2,now()+interval '10 minutes','pending','abc','{}',$5,'{"direct":true}',80,'card')`,[id,org,u,secret,{planned_checkin_at:'2099-12-31'}])
await assert.rejects(admin('approve',{verified:80}),/extrato/)
await admin('link',{link:'https://www.asaas.com/teste'})
const result=await guest('report',{proof:'example'})
assert.ok(result.reported)
assert.equal((await guest('report')).expires,result.expires)
assert.equal((await admin('proof')).proof,'example')
await assert.rejects(admin('approve',{verified:79}),/extrato/)
console.log('license, pending, proof, replay and wrong amount OK')
await db.exec(`alter table nexus_hotel_reservations add organization_id uuid,add unit_id uuid,add room_id uuid,add guest_id uuid,add arrival date,add departure date,add status text;
create table nexus_hotel_rooms as select org organization_id,unit unit_id,room id,true active from nexus_hotel_online_requests;
create table nexus_hotel_guests(id uuid,organization_id uuid,unit_id uuid,active boolean,name text,cpf text,document text,email text,phone text,passport text);
create table nexus_hotel_classifications(id uuid,organization_id uuid,unit_id uuid,kind text,active boolean,name text);
create or replace function nexus_online_inventory(p nexus_hotel_online_pages,d jsonb,quick boolean default false) returns jsonb language sql as $$select '{"offers":[{"key":"ok"}]}'::jsonb$$;
create function nexus_hotel_operate(uuid,uuid,uuid,text,jsonb) returns jsonb language plpgsql as $$
begin
 if $4='reserve' then insert into nexus_hotel_reservations select gen_random_uuid(),org,unit,room,($5->>'guest')::uuid,arrival,departure,'reserved' from nexus_hotel_online_requests where state='pending';end if;
 return (select quote from nexus_hotel_online_requests limit 1);
end $$;
create table payments(r uuid primary key,amount numeric);
create function nexus_hotel_finance(uuid,uuid,uuid,text,jsonb) returns jsonb language plpgsql as $$
begin
 if $4='cash_list' then return '{"methods":{"credit":"Crédito","pix":"Pix"}}';end if;
 if $4='payment' then insert into payments values (($5->>'reservation')::uuid,($5->>'amount')::numeric);end if;
 return jsonb_build_object('paid',(select sum(amount) from payments where r=($5->>'reservation')::uuid));
end $$;
create function nexus_hotel_sales(uuid,uuid,uuid,jsonb) returns jsonb language sql as $$select '{"code":"voucher"}'::jsonb$$;
update nexus_hotel_online_requests set terms=terms||'{"key":"ok","search":{},"auto":false,"card":true}',person='{"name":"Teste","cpf":"123"}';`)
assert.equal((await admin('approve',{verified:80})).state,'confirmed')
await assert.rejects(admin('approve',{verified:80}),/encerrada/)
assert.equal(+await run('select sum(amount) v from payments'),80)
await db.exec("delete from nexus_hotel_online_requests")
for(const fraction of [50,100]){
await db.query(`insert into nexus_hotel_online_requests(id,org,unit,secret,room,category,arrival,departure,expires,state,fingerprint,args,quote,terms) select $1,$2,$3,$4,id,'A',current_date+1,current_date+2,now()+interval '10 minutes','holding','abc','{}',$5,'{"direct":true,"key":"ok","search":{},"auto":false}' from nexus_hotel_rooms`,[id,org,u,secret,{planned_checkin_at:'2099-12-31',total:160.01}])
const person={name:'Teste',cpf:'123',email:'teste@example.org',phone:'71999999999'}
await assert.rejects(guest('submit',{mode:'pix',fraction:25,person,accepted:true}),/sinal/)
const submitted=await guest('submit',{mode:'pix',fraction,person,accepted:true})
assert.equal(submitted.due,fraction===50?80.01:160.01)
await db.exec('delete from nexus_hotel_online_requests')
}
console.log('voucher, payment exactly once, 50/100 and odd cents OK')
}catch(e){console.log(e.message,e.where,e.position,e.internalQuery?.slice(0,240));process.exitCode=1}
await db.close()
