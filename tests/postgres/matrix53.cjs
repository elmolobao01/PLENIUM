// Banco local novo e descartável. O gravador legado é simulado.
const {Client}=require('pg'),assert=require('node:assert/strict'),{randomUUID:id}=require('node:crypto'),fs=require('node:fs');
assert.equal(process.env.PGHOST,'127.0.0.1');
const db=new Client(),other=new Client(),read=p=>fs.readFileSync(p,'utf8');
(async()=>{
 await db.connect();await other.connect();
 try{
 await db.query(read('tests/postgres/schema.fixture'));
 await db.query(read(process.env.PLENIUM_1051_SQL||'supabase/migrations/PLENIUM-10.5.1.sql'));
 await db.query(read('supabase/migrations/PLENIUM-10.5.2.sql'));
 await db.query(`
 create table reservations_fixture(total numeric);
 insert into reservations_fixture values(789);
 create or replace function nexus_hotel_catalog(uuid,uuid,uuid,text,jsonb) returns jsonb language sql as $$
 select '{"items":[{"id":"category","kind":"category","name":"Luxo","active":true},{"id":"one","kind":"occupancy","name":"Single","active":true},{"id":"two","kind":"occupancy","name":"Duplo","active":true}]}'::jsonb$$;
 create function nexus_hotel_save_matrix(p_org uuid,p_unit uuid,p_actor uuid,p_data jsonb)
 returns jsonb language plpgsql as $$
 declare c jsonb;n int:=0;
 begin
 for c in select * from jsonb_array_elements(p_data->'cells') loop
 if c->>'value'='999' and n=1 then raise exception 'Falha no segundo preço';end if;
 if c?'record_id' then
 update rates set config=jsonb_set(config,'{value}',to_jsonb((c->>'value')::numeric)) where id=(c->>'record_id')::uuid;
 else
 insert into rates values(default,p_org,p_unit,'price','Nova',jsonb_build_object('modality_id',p_data->>'modality','category_id',c->>'category','occupancy_id',c->>'occupancy','value',(c->>'value')::numeric), (p_data->>'tariff')::uuid,true);
 end if;
 n:=n+1;
 end loop;return jsonb_build_object('updated',n);end$$;`);
 const migration=read('supabase/migrations/PLENIUM-10.5.3.sql');
 await db.query(migration);await db.query(migration);
 const [org,u,a,from,tariff,mode,s1,s2]=Array.from({length:8},id);
 await db.query('insert into nexus_organization_units values($1,$2)',[org,u]);
 const ctx={organization_id:org,role:'MANAGER',units:[{id:u}],products:[{code:'HOTELARIA_CORE'}]};
 await db.query('insert into mock_scope values($1,$2)',[a,ctx]);
 for(const [key,kind,occupancy] of [[from,'plan'],[tariff,'plan'],[mode,'modality'],[s1,'price','one'],[s2,'price','two']])
 await db.query('insert into rates values($1,$2,$3,$4,$5,$6,$7,true)',[key,org,u,kind,kind,occupancy?{value:100,modality_id:mode,category_id:'category',occupancy_id:occupancy}:{},occupancy?from:null]);
 const cells=[s1,s2].map((source,i)=>({source,category:'category',occupancy:i?'two':'one',value:'120',original:100}));
 const body={from,tariff,mode,modality:mode,cells,request:id(),tariffAction:'copy_matrix'};
 const run=(data,client=db,o=org,unit=u)=>client.query('select nexus_hotel_copy_matrix($1,$2,$3,$4) as r',[o,unit,a,data]);
 const dest=async()=> (await db.query("select * from rates where plan_id=$1 order by config->>'occupancy_id'",[tariff])).rows;
 await assert.rejects(run(body),/licença/);
 ctx.products[0].code='HOTELARIA_ECO';
 await db.query('update mock_scope set ctx=$1',[ctx]);
 await assert.rejects(run(body,db,id()),/licença/);
 await assert.rejects(run(body,db,org,id()),/licença/);
 await assert.rejects(run({...body,cells:[cells[0],{...cells[1],value:'999'}]}),/segundo preço/);
 assert.equal((await dest()).length,0);
 assert.equal((await db.query('select * from nexus_hotel_copy_requests')).rowCount,0);
 const pair=await Promise.all([run(body),run(body,other)]);
 assert.deepEqual(pair[0].rows,pair[1].rows);
 const rows=await dest();assert.equal(rows.length,2);
 await assert.rejects(run({...body,request:id()}),/Destino/);
 const replace={...cells[0],record_id:rows[0].id,previous_value:120,value:'130'};
 await assert.rejects(run({...body,request:id(),cells:[replace]}),/Destino/);
 const change=client=>run({...body,request:id(),cells:[{...replace,replace:true}]},client);
 const racing=await Promise.allSettled([change(db),change(other)]);
 assert.equal(racing.filter(r=>r.status==='fulfilled').length,1);
 assert.equal((await dest())[0].config.value,130);
 assert.equal((await db.query('select * from nexus_hotel_copy_requests')).rowCount,2);
 assert.equal((await db.query("select * from rates where plan_id=$1 and config->>'value'='100'",[from])).rowCount,2);
 assert.equal((await db.query('select total from reservations_fixture')).rows[0].total,'789');
 console.log('OK · rollback, concorrência, repetição, acesso, preços, histórico simulado');
 }finally{await db.end();await other.end()}
})().catch(e=>{console.error(e);process.exitCode=1});
