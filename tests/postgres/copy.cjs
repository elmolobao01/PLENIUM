// Banco descartável vazio. Executar com o pacote pg instalado no ambiente de testes.
const {Client}=require('pg'),assert=require('node:assert/strict'),fs=require('node:fs'),{randomUUID:id}=require('node:crypto');
const db=new Client(),second=new Client();
const o=id(),a=id(),b=id(),u=id(),v=id(),foreign=id(),room=id();
const main=async()=>{
 assert.equal(process.env.PGHOST,'127.0.0.1');
 const {copyOperation}=await import('../../src/app/api/portal/hotelaria/copy.mjs');
 await Promise.all([db.connect(),second.connect()]);
 await db.query(fs.readFileSync(__dirname+'/schema.fixture','utf8'));
 const sql=fs.readFileSync(__dirname+'/../../supabase/migrations/PLENIUM-10.5.1.sql','utf8');
 await db.query(sql);await db.query(sql);
 const denied=await db.query("select has_function_privilege('authenticated','public.nexus_hotel_copy(uuid,uuid,uuid,uuid,jsonb)','EXECUTE') as call,has_table_privilege('anon','public.nexus_hotel_copy_models','SELECT') as read");
 assert.deepEqual(denied.rows[0],{call:false,read:false});
 await Promise.all([db.query('set role service_role'),second.query('set role service_role')]);
 const q=async(s,...params)=>(await db.query(s,params)).rows;
 const context=(tier='INTEGRA')=>({organization_id:o,units:[{id:u},{id:v}],role:'MANAGER',products:[{code:'HOTELARIA_'+tier}]});
 await q('insert into mock_scope values($1,$2),($3,$2)',a,context(),b);
 await q('insert into nexus_organization_units values($1,$2),($1,$3)',o,u,v);
 await q("insert into nexus_hotel_rooms values($1,$2,$3,'01','Luxo',2,'1','Duplo','Apto','[]',true)",room,o,u);
 const rpc=(client,actor,dest,org=o)=>async data=>(await client.query('select nexus_hotel_copy($1,$2,$3,$4,$5) as d',[org,dest,actor,u,data])).rows[0].d;
 const call=(x,client=db,actor=a)=>copyOperation(x,'INTEGRA',100,rpc(client,actor,x.dest));
 async function review(opts){
  const {proof}=await call({...opts,action:'preview'});
  return {...opts,action:'copy',proof,request:id()};
 }
 const base={source:room,area:'rooms',kind:'rooms',dest:v};
 const count=async()=>+(await q('select count(*) n from nexus_hotel_rooms where unit_id=$1',v))[0].n;
 await assert.rejects(call(await review({...base,names:['Primeiro','FALHA']})),/segundo registro/);
 assert.equal(await count(),0);
 console.log('OK rollback segundo item');
 const model=await call({...base,dest:u,action:'save',name:'Apto',request:id()});
 const mt={...base,model:model.model,version:1};
 await q('delete from nexus_hotel_rooms where id=$1',room);
 const list=await call({...base,action:'options'},second,b);
 assert.equal(list.models[0].id,model.model);
 const use=await review({...mt,sequence:{prefix:'B',count:2,start:9,width:3}});
 await call(use,second,b);await call(use,second,b);assert.equal(await count(),2);
 await assert.rejects(call({...use,names:['Alterada']},second,b),/reutilizado/);
 assert.deepEqual((await q('select name from nexus_hotel_rooms order by name')).map(r=>r.name),['B009','B010']);
 console.log('OK modelo persistente entre usuários e conexões após excluir origem, numeração, idempotência');
 await assert.rejects(rpc(db,a,foreign)({op:'models'}),/Acesso/);
 await assert.rejects(rpc(db,a,v,foreign)({op:'models'}),/Acesso/);
 await q('update mock_scope set ctx=$1 where actor=$2',context('CORE'),b);
 await assert.rejects(call({...base,action:'options'},second,b),/Licença/);
 console.log('OK CORE, unidade, organização');
 await q("insert into nexus_hotel_rooms(organization_id,unit_id,name) select $1,$2,'F'||i from generate_series(1,97)i",o,v);
 const one=await review({...mt,names:['A1']}),two=await review({...mt,names:['A2']});
 const results=await Promise.allSettled([call(one),call(two,second)]);
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1);assert.equal(await count(),100);
 await assert.rejects(review({...mt,names:['A3']}),/Limite/);
 console.log('OK concorrência na última vaga');
 for(const [i,action] of ['rename','deactivate','activate','delete'].entries()){
  await call({...mt,version:i+1,action,name:'Modelo atualizado',request:id()});
  if(action==='deactivate')await assert.rejects(call({...mt,version:3,action:'options'}),/indisponível/);
 }
 assert.equal((await call({...base,action:'options'})).models.length,0);
 console.log('OK edição, ativação e exclusão');
 const [plan,period,service,price,pkg,rule]=Array.from({length:6},id.bind(null,undefined));
 for(const [i,k,c] of [[plan,'plan',{}],[period,'period',{label:'Verão'}],[service,'service',{basis:'room'}],[price,'price',{category:'Luxo',occupancy:'Duplo',value:100,service_ids:[service]}],[pkg,'package',{service_ids:[service]}],[rule,'rule',{period_id:period,package_ids:[pkg]}]]){
  await q('insert into rates values($1,$2,$3,$4,$4,$5,$6,true)',i,o,u,k,c,['plan','service'].includes(k)?null:plan);
 }
 const structure={area:'rates',kind:'structure',source:plan,dest:v};
 await assert.rejects(call(await review({...structure,names:['Rejeitada']})),/Regra inválida/);
 assert.equal((await q('select * from rates where unit_id=$1',v)).length,0);
 await call(await review({...structure,names:['Nova']}));
 const dest=Object.fromEntries((await q('select * from rates where unit_id=$1',v)).map(x=>[x.kind,x]));
 assert.equal(Object.keys(dest).length,6);
 assert.notEqual(dest.plan.id,plan);assert.equal(dest.price.plan_id,dest.plan.id);
 assert.equal(dest.rule.config.period_id,dest.period.id);assert.deepEqual(dest.rule.config.package_ids,[dest.package.id]);
 assert.deepEqual(dest.price.config.service_ids,[dest.service.id]);assert.deepEqual(dest.package.config.service_ids,[dest.service.id]);
 console.log('OK estrutura, rollback na última regra e reconstrução de IDs');
 const catalog={};
 for(const kind of ['procedure','inspection','material','linen','maintenance_category','equipment']){
  const original=id(),copy=id();catalog[kind]=[original,copy];
  for(const [i,unit] of [u,v].entries())await q('insert into mock_catalog values($1,$2,$3,$4,$4,$5,$6,true)',catalog[kind][i],o,unit,kind,{required:true},kind==='equipment'?catalog.maintenance_category[i]:null);
  if(kind!=='maintenance_category')await call(await review({area:kind==='equipment'?'maintenance':'cleaning',kind,dest:v,source:original,names:['Novo '+kind]}));
 }
 const t=id(),s=id();
 await q("insert into nexus_hotel_work_types values($1,$2,$3,'cleaning','Base',$4,true)",t,o,u,{minutes:30,inspection:true,criteria:[catalog.inspection[0]],procedures:[catalog.procedure[0]],checklist:[{label:'procedure',catalog_id:catalog.procedure[0],result:'done'}]});
 await call(await review({area:'cleaning',kind:'cleaning',source:t,dest:v,names:['Limpeza 02']}));
 const target=(await q("select * from nexus_hotel_work_types where unit_id=$1",v))[0];
 assert.equal(target.active,false);
 assert.deepEqual(target.config.criteria,[catalog.inspection[1]]);
 assert.equal(target.config.checklist[0].catalog_id,catalog.procedure[1]);
 assert.equal(target.config.checklist[0].result,undefined);
 assert.equal((await q("select parent_id from mock_catalog where name='Novo equipment'"))[0].parent_id,catalog.maintenance_category[1]);
 await q("insert into nexus_hotel_work_schedule values($1,$2,$3,'Teste',true,'Revisar')",s,o,u);
 await call(await review({area:'maintenance',kind:'schedule',source:s,dest:v,names:['Nova programação'],at:'2030-01-01T10:00'}));
 assert.equal((await q("select active from nexus_hotel_work_schedule where unit_id=$1",v))[0].active,false);
 for(const kind of ['service','product']){
  const i=id();
  await q("insert into rates values($1,$2,$3,'service',$4,$5,null,true)",i,o,u,kind,{item_kind:kind,basis:'room',value:9});
  await call(await review({kind,area:'rates',source:i,dest:v,names:['Novo '+kind]}));
  assert.equal((await q("select config from rates where name=$1",'Novo '+kind))[0].config.item_kind,kind);
 }
 console.log('OK cadastros complementares e vínculos de inspeção');
};
main().catch(e=>{console.error(e.message,e.where,e.position,e.stack?.slice(0,400));process.exitCode=1}).finally(()=>Promise.all([db.end(),second.end()]));
