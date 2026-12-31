import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const hooks=registerHooks({resolve(spec,context,next){
 if(spec.startsWith('@/'))return {shortCircuit:true,url:new URL('../src/'+spec.slice(2)+(spec.endsWith('portal-lease')?'.js':''),import.meta.url).href};
 if(spec==='next/server')return next('next/server.js',context);
 return next(spec,context);
}});
test('Implantação CORE e ciclo de hospedagem com RPCs simuladas',async t=>{
 const before={...process.env};
 t.after(()=>{hooks.deregister();process.env=before});
Object.assign(process.env,{NEXT_PUBLIC_SUPABASE_URL:'https://mock.test',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'mock'});
const routes={};
for(const area of ['units','users','hotelaria','products'])routes[area]=await import('../src/app/api/portal/'+area+'/route.js');
const org='11111111-1111-1111-1111-111111111111',id='22222222-2222-2222-2222-222222222222',other='33333333-3333-3333-3333-333333333333';
const token='x.'+Buffer.from(JSON.stringify({sub:id,session_id:org})).toString('base64url')+'.x';
let units=[],role='CLIENT_ADMIN',products=[{code:'HOTELARIA_CORE'}],last;
const operations=[];
t.mock.method(globalThis,'fetch',async(link,opts)=>{
 const url=new URL(link),name=url.pathname.split('/').at(-1);
 const body=opts.body?JSON.parse(opts.body):{};
 last={name,body,url};
 if(name==='nexus_hotel_operate')operations.push(body);
 const data={
  user:{id},nexus_portal_sessions:[{expires_at:'2099-01-01'}],
  nexus_user_profiles:[{user_id:id,profile:role,organization_id:org,active:true}],
  nexus_organizations:[{id:org}],nexus_clients:[{id:other}],
  nexus_contracts:[{id:org,nexus_contract_items:products.map(nexus_products=>({nexus_products}))}],
  nexus_hotel_access_context:{organization_id:org,units,products,role},
  nexus_client_access:products.some(x=>x.code==='HOTELARIA_ECO')?[{auth_user_id:id,display_name:'Operador local'}]:[],
  nexus_hotel_identity:{id,organization_id:org,name:body.p_data?.name},
  nexus_organization_units:opts.method==='POST'?[{...body,id}]:units,
  nexus_hotel_cash_sessions:[{id,actor:id,operator_snapshot:'Abertura'}],
  nexus_hotel_cash_entries:[{id,actor:id,operator_snapshot:null},{id:other,actor:other,operator_snapshot:'Executor B'}],
  nexus_hotel_operate:{rooms:[],reservations:[],today:'2025-01-01'},
  p21_save:{id,name:'Pessoa sintética'},nexus_hotel_reservations:[{guest_id:id,room_id:id,status:'occupied',departure:'2025-01-03'}],
  nexus_hotel_guests:[{id,registration_state:'complete',...body}],nexus_hotel_finance:body.p_action==='cash_detail'?{entries:[{id},{id:other}]}:{balance:'0.00'},
  nexus_hotel_room_create_with_features:{id},nexus_chatbot_entitlement:{}
 };
 return Response.json(data[name]||[]);
});
async function call(kind,body,status=200,area='hotelaria',unit=id){
 const url='https://mock.test/api/portal/'+area+'?kind='+kind+'&unit='+unit;
 const method=body?'POST':'GET';
 const res=await routes[area][method]({url,method,nextUrl:new URL(url),json:async()=>body,
  headers:new Headers({origin:'https://mock.test'}),cookies:{get:()=>({value:token})}});
 const result=await res.json();
 assert.equal(res.status,status,JSON.stringify(result));
 return result;
}
await t.test('Contrato CORE, sem produtos de outro plano ou agregado órfão',async()=>{
 products.push({code:'DELIVERY_AGREGADO_CORE'});
 const d=await call('',null,200,'products');
 assert.equal(d.products.length,1);
 assert.equal(d.products[0].plan,'CORE');
 assert(!d.products[0].features.includes('Pré-check-in digital'));
 assert.equal(d.products[0].limits.quartos,15);
 assert.deepEqual((await call('operations',null,200,'hotelaria','')).units,[]);
 await call('operations',null,403);
});
await t.test('Unidade inicial, acesso e limite aplicados pelo servidor',async()=>{
 await call('',{name:'Unidade de ensaio',isMain:true,limit:999,p_org:other},201,'units');
 assert.equal(last.name,'nexus_hotel_identity');
 assert.equal(last.body.p_org,org);
 assert.equal(last.body.p_actor,id);
 assert.deepEqual(last.body.p_data,{op:'create',name:'Unidade de ensaio',isMain:true,limit:1});
 units=[{id,name:'Unidade de ensaio'}];
 assert.deepEqual((await call('operations',null,200,'hotelaria','')).rooms,[]);
 await call('rooms',{name:'01',category:'Teste',occupancy_type:'Duplo',floor:'Térreo',accommodation_type:'Apartamento',capacity:2,limit:999,organization_id:other});
 assert.equal(last.body.p_limit,15);
 assert.deepEqual([last.body.p_org,last.body.p_unit,last.body.p_actor],[org,id,id]);
 await call('finance',{action:'supply',amount:100,notes:'teste',request_id:id,actor:other,actor_name:'Falso',operator_snapshot:'Falso',p_actor:other});
 assert.equal(last.body.p_actor,id);
 assert.deepEqual(last.body.p_data,{action:'supply',amount:100,notes:'teste',request_id:id});
 const history104=await call('finance',{action:'cash_detail',session:id});
 assert.deepEqual(history104.entries.map(e=>e.actor_name),['Operador histórico não identificado','Executor B']);
 role='OPERATOR';
 await call('rooms',{name:'02'},403);
 await call('finance',{action:'report'},403);
 role='MANAGER';
 await call('finance',{action:'report'},403);
 await call('operations',null,403,'hotelaria',other);
});
await t.test('Recepção, diária automática, prorrogação, consumo e saída',async()=>{
 role='OPERATOR';
 const guestInput={name:'Pessoa sintética',cpf:'52998224725',organization_id:other,unit_id:other};
 await call('guests',guestInput,403);
 role='MANAGER';
 await call('guests',guestInput,400);
 guestInput.phone='71999999999';
 await call('guests',guestInput);
 assert.equal(last.body.o,org);assert.equal(last.body.u,id);
 role='OPERATOR';
 const stay={room:id,guest:id,arrival:'2025-01-01',departure:'2025-01-03',daily_variant:'Duplo'};
 await call('operations',{...stay,action:'reserve',nightly:1});
 assert.equal(operations.at(-1).p_data.nightly,undefined);
 assert.equal(operations.at(-1).p_data.daily_variant,'Duplo');
 const op=(action,extra={},status)=>call('operations',{action,reservation:id,...extra},status);
 await op('checkin');await op('extend',{departure:'2025-01-02'},400);
 await op('extend',{departure:'2025-01-04'});
 await op('consume',{request_id:org});
 await call('finance',{action:'payment',method:'pix',reservation:id,request_id:other,amount:30});
 await op('checkout');
 assert.deepEqual(operations.slice(-5).map(x=>x.p_action),['reserve','checkin','extend','consume','checkout']);
 await op('cancel',{reason:'',confirmed:true},400);
});
await t.test('10.5 | gestão separada, relatórios e hotelaria por código',async()=>{
 role='MANAGER';
 for(const level of ['CORE','ECO','INTEGRA']){
  products=[{code:'HOTELARIA_'+level}];
  await call('finance',{action:'report'},403);
  await call('operations',null);
  products.push({code:'GESTAO_CORE'});
  await call('finance',{action:'report'});
  assert.equal(last.body.p_actor,id);
 }
 products=[{code:'GESTAO_CORE'},{code:'CHATBOT_AI'},{code:'WEBSITE_BASIC'}];
 await call('operations',null,403);
 await call('finance',{action:'cash_list'},403);
});
await t.test('Cadastro CORE, escopo e resolução do operador comercial pelo servidor',async()=>{
 role='MANAGER';products=[{code:'HOTELARIA_CORE'}];
 await call('business',{op:'read'});assert.equal(last.body.p_org,org);
 await call('business',{op:'read'},403,'hotelaria',other);
 await call('sales',{op:'list'},403);
 products=[{code:'HOTELARIA_ECO'}];role='OPERATOR';
 await call('business',{op:'read'},403);
 await call('sales',{op:'list',_operator:'Forjado'});
 assert.equal(last.body.p_data._operator,'Operador local');
 role='MANAGER';
});
await t.test('Sem licença o servidor rejeita até a listagem',async()=>{
 products=[];await call('operations',null,403);
 assert.equal(last.name,'nexus_hotel_access_context');
});
await t.test('10.5.1 | autorizações no servidor',async()=>{
 const prev={units,role,products};
 units=[{id},{id:other}];role='MANAGER';
 const row={name:'02',category:'Teste',occupancy_type:'Duplo',floor:'Térreo',accommodation_type:'Apartamento',capacity:2};
 const copy='rooms&copy='+id+'&mode=single';
 products=[{code:'HOTELARIA_CORE'}];await call(copy,row,403);
 products=[{code:'HOTELARIA_ECO'}];await call(copy,row,403);await call('rooms',row);assert.equal(last.body.p_limit,40);
 await call(copy,row,403,'hotelaria',other);await call('rooms&copy='+id+'&mode=batch',row,403);
 products=[{code:'HOTELARIA_INTEGRA'}];await call('rooms&copy='+id+'&mode=batch',row,403,'hotelaria',other);await call('rooms',row,200,'hotelaria',other);
 assert.equal(last.body.p_unit,other);assert.equal(last.body.p_limit,100);
 await call('rooms&copy='+org+'&mode=batch',row,403);
 role='OPERATOR';await call(copy,row,403);
 ({units,role,products}=prev);
});
});
