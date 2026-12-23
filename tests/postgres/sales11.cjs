// Executar exclusivamente em PostgreSQL local vazio. Simula as RPCs já instaladas.
const {Client}=require('pg'),assert=require('node:assert/strict'),{randomUUID:id}=require('node:crypto'),read=p=>require('fs').readFileSync(p,'utf8');
assert.equal(process.env.PGHOST,'127.0.0.1');
const db=new Client(),second=new Client();
(async()=>{
 await db.connect();await second.connect();
 try{
 await db.query(read('tests/postgres/schema.fixture'));
 await db.query(`
 create table nexus_organizations(id uuid,name text);
 create table nexus_user_profiles(user_id uuid,organization_id uuid,full_name text);
 create table nexus_hotel_guests(id uuid,organization_id uuid,unit_id uuid,name text,active boolean);
 create table nexus_hotel_reservations(id uuid primary key default gen_random_uuid(),organization_id uuid,unit_id uuid,room_id uuid,guest_id uuid,arrival date,departure date,status text,tariff_total numeric);
 create table cfg(amount numeric,paid numeric);insert into cfg values(140,0);
 create function nexus_hotel_policy_value(uuid,uuid) returns jsonb language sql as $$select '{"timezone":"America/Bahia"}'::jsonb$$;
 create function nexus_hotel_finance(uuid,uuid,uuid,text,jsonb) returns jsonb language sql as $$select jsonb_build_object('total',amount,'paid',paid,'balance',amount-paid) from cfg$$;
 create function nexus_hotel_operate(o uuid,u uuid,a uuid,op text,d jsonb) returns jsonb language plpgsql as $$
 declare v numeric;begin
 if exists(select from nexus_hotel_reservations where room_id=(d->>'room')::uuid and status='reserved') then raise exception 'Indisponível';end if;
 select amount into v from cfg;
 if op='quote_options' then return '{"options":[{"id":"a","name":"Diária"}]}'::jsonb;end if;
 if op='quote' then return jsonb_build_object('total',v,'quote','ok','nights','[]'::jsonb);end if;
 if op='reserve' and d->>'quote'='ok' then
 insert into nexus_hotel_reservations values(default,o,u,(d->>'room')::uuid,(d->>'guest')::uuid,(d->>'arrival')::date,(d->>'departure')::date,'reserved',v);
 return '{"ok":true}'::jsonb;end if;raise exception 'op';end$$;`);
 const sql=read('supabase/migrations/PLENIUM-11.1.sql');await db.query(sql);await db.query(sql);
 const [org,u,a,g,r1,r2]=Array.from({length:6},id);
 const ctx={organization_id:org,role:'MANAGER',units:[{id:u}],products:[{code:'HOTELARIA_CORE'}]};
 await db.query('insert into mock_scope values($1,$2)',[a,ctx]);
 await db.query('insert into nexus_organization_units values($1,$2)',[org,u]);
 await db.query("insert into nexus_organizations values($1,'Hotel')",[org]);
 await db.query("insert into nexus_user_profiles values($1,$2,'Gerente')",[a,org]);
 await db.query("insert into nexus_hotel_guests values($1,$2,$3,'Ana',true)",[g,org,u]);
 for(const room of [r1,r2])await db.query("insert into nexus_hotel_rooms values($1,$2,$3,'01','Luxo',2,'Térreo','Duplo','Casa','[]',true)",[room,org,u]);
 const run=async(data,client=db,unit=u,o=org)=>(await client.query('select nexus_hotel_sales($1,$2,$3,$4) as d',[o,unit,a,data])).rows[0].d;
 const list={op:'list',start:new Date(Date.now()-86400000).toISOString().slice(0,10),end:new Date(Date.now()+86400000).toISOString().slice(0,10)};
 await assert.rejects(run(list),/autorizado/);
 ctx.products=[{code:'HOTELARIA_ECO'}];await db.query('update mock_scope set ctx=$1',[ctx]);
 await assert.rejects(run(list,db,id()),/autorizado/);await assert.rejects(run(list,db,u,id()),/autorizado/);
 const form={name:'Ana',contacts:'Rua do Mar',adults:2,children:0,arrival:'2099-01-01',departure:'2099-01-02',valid:'2098-12-31T12:00',payment:'PIX',cancel:'24 h',options:[r1,r2].map(room=>({room,daily_variant:'a'}))};
 const save={op:'save',form,request:id()},first=await run(save);assert.deepEqual(first,await run(save));
 assert.equal((await run(list)).items[0].value,140);
 const rev=await run({...first,op:'save',form:{...form,notes:'Revisada'},request:id()});
 const next=(x,state,index)=>run({...x,op:'transition',state,index,request:id()});
 await assert.rejects(next(rev,'cancelled'),/motivo/);
 const approved=await next(await next(rev,'waiting'),'approved',1);
 const hist=await run({op:'history',number:first.number});assert.equal(hist.length,4);
 assert.equal(hist[0].snapshot.options.length,2);assert.equal(hist[0].snapshot.notes,'Revisada');assert.equal(hist[3].snapshot.notes,null);
 assert.equal((await db.query('select * from nexus_hotel_reservations')).rowCount,0);
 await db.query('update cfg set amount=155');
 const convert={...approved,op:'convert',guest:g,request:id()};
 assert.equal((await run(convert)).current,155);
 await db.query('update cfg set amount=140');
 const other=await next(await next(await run({...save,request:id()}),'waiting'),'approved',1);
 await db.query(`create function mock_after_booking() returns trigger language plpgsql as $$
 begin if new.state='converted' then raise exception 'Falha ao registrar vínculo';end if;return new;end$$;
 create trigger mock_failure before insert on nexus_hotel_offers for each row execute function mock_after_booking()`);
 await assert.rejects(run(convert),/registrar vínculo/);
 assert.equal((await db.query('select * from nexus_hotel_reservations')).rowCount,0);
 await db.query('drop trigger mock_failure on nexus_hotel_offers');
 const pair=await Promise.all([run(convert),run(convert,second)]);
 assert.equal(pair[0].reservation,pair[1].reservation);assert.ok(pair[0].reservation);
 assert.equal((await db.query('select room_id from nexus_hotel_reservations')).rows[0].room_id,r2);
 await assert.rejects(run({...other,op:'convert',guest:g,request:id()}),/Indisponível/);
 assert.equal((await db.query('select * from nexus_hotel_reservations')).rowCount,1);
 const voucher={op:'voucher',reservation:pair[0].reservation};
 assert.equal((await run(voucher)).paid,0);await db.query('update cfg set paid=35');
 assert.equal((await run(voucher)).balance,105);
 await db.query("update nexus_hotel_reservations set status='cancelled'");
 await assert.rejects(run(voucher),/indisponível/);
 await db.query("update nexus_hotel_offers set expires=now()-interval '1 hour' where number=$1",[other.number]);
 assert.equal((await run(list)).items.find(j=>j.number===other.number).state,'expired');
 await assert.rejects(run({...other,op:'convert',guest:g,request:id()}),/expirado/);
 const direct=id();
 await db.query("insert into nexus_hotel_reservations values($1,$2,$3,$4,$5,'2099-01-01','2099-01-02','occupied',140)",[direct,org,u,r1,g]);
 const directVoucher=await run({op:'voucher',reservation:direct});assert.equal(directVoucher.number,direct);assert.equal(directVoucher.paid,35);
 ctx.role='OPERATOR';await db.query('update mock_scope set ctx=$1',[ctx]);
 await assert.rejects(run({...save,request:id(),form:{...form,options:[{...form.options[0],manual:true,nightly:80,reason:'Teste'}]}}),/gestor/);
 await db.query('update nexus_hotel_rooms set capacity=1 where id=$1',[r1]);
 await assert.rejects(run({...save,request:id()}),/capacidade/);
 await db.query('update nexus_hotel_rooms set capacity=2 where id=$1',[r1]);
 if(process.env.TEST_BROWSER)await require('./browser11.cjs')({run,u,r1,r2});
 console.log('OK · propostas, histórico, vigência, concorrência, voucher, isolamento e CORE');
 }finally{await db.end();await second.end()}
})().catch(e=>{console.error(e);process.exitCode=1});
