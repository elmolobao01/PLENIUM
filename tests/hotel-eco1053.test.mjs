import {test} from 'node:test';
import assert from 'node:assert/strict';
import {floorName,withFloors,floorOrder} from '../src/app/portal/hotel-floor.mjs';
import {buildCells,matching,priced} from './fixtures/legacy-matrix.mjs';
const catalog=[{kind:'floor',id:'abc',name:'Térreo'}];
test('Mapa reúne a origem e a cópia pelo ID sem alterar a reserva',()=>{
 const rooms=[{id:'01',floor:'Térreo'},{id:'16',reservation:4,floor:'errado'}];
 const view=withFloors(rooms,[{id:'16',floor:' TERREO\u200b '}],catalog);
 assert.deepEqual(view.map(x=>x.floor),['Térreo','Térreo']);
 assert.equal(view[1].reservation,4);assert.equal(rooms[1].floor,'errado');
});
test('Compatibilidade com pavimentos legados e dados ambíguos',()=>{
 assert.equal(floorName('abc',catalog),'Térreo');
 assert.equal(floorName('Te\u0301rreo'),'Térreo');
 assert.equal(floorName('TERREO',[...catalog,{kind:'floor',id:'xyz',name:'Terreo'}]),'TERREO');
 assert.equal(floorName(0),'0');assert.equal(floorName(null),'');
 assert.deepEqual(['10','2','Sem pavimento','Térreo'].sort(floorOrder),['Térreo','2','10','Sem pavimento']);
});
const row={source:{id:'p',active:true,config:{value:90}},category:'c',occupancy:'o',value:'120.45',selected:true};
test('Matriz transfere um valor sem modificar a origem',()=>{
 const [x]=buildCells([row]);assert.equal(x.original,90);assert.equal(x.value,'120.45');assert.equal(row.source.config.value,90);
});
test('Matriz considera somente células selecionadas e destinos distintos',()=>{
 assert.equal(buildCells([row,{...row,selected:false},{...row,source:{...row.source,id:'q'},category:'d'}]).length,2);
 assert.throws(()=>buildCells([row,row]));
});
test('Destino existente exige autorização e envia valor anterior',()=>{
 const changed={...row,dest:{id:'z',active:true,config:{value:80}}};
 assert.throws(()=>buildCells([changed]));
 assert.equal(buildCells([{...changed,replace:true}])[0].previous_value,80);
});
test('Valores ausentes não são zero',()=>{
 for(const value of [null,undefined,'',' ','-1','NaN']){
  assert.equal(priced(value),false);assert.throws(()=>buildCells([{...row,value}]));
 }
 assert.equal(buildCells([{...row,value:'0'}])[0].value,'0');
});
test('Classificação legada e registro com IDs detectam conflito na mesma modalidade',()=>{
 const c={id:'c',name:'Padrão'},o={id:'o',name:'Duplo'};
 const settings=[{category:'Padrao',occupancy:'duplo'},{category_id:'c',occupancy_id:'o'}].map(config=>({kind:'price',plan_id:'p',config:{...config,modality_id:'m'}}));
 assert.equal(matching(settings,'p','m',c,o).length,2);assert.equal(matching(settings,'p','b',c,o).length,0);
});
test('API edita original CORE e cópia ECO, corrige a leitura do mapa e restringe a matriz',async t=>{
 const {registerHooks}=await import('node:module');
 const hooks=registerHooks({resolve(spec,ctx,next){
  if(spec.startsWith('@/'))return {shortCircuit:true,url:new URL('../src/'+spec.slice(2)+(spec.endsWith('portal-lease')?'.js':''),import.meta.url).href};
  return next(spec==='next/server'?'next/server.js':spec,ctx);
 }});
 const before={...process.env};t.after(()=>{hooks.deregister();process.env=before});
 Object.assign(process.env,{NEXT_PUBLIC_SUPABASE_URL:'https://mock.test',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'mock'});
 const api=await import('../src/app/api/portal/hotelaria/route.js');
 const [org,id,unit,first,copy,feature]=Array.from({length:6},()=>crypto.randomUUID());
 const token='x.'+Buffer.from(JSON.stringify({sub:id,session_id:org})).toString('base64url')+'.x';
 const products=[{code:'HOTELARIA_CORE'}],writes=[];
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  const u=new URL(url),name=u.pathname.split('/').at(-1);
  const body=opts.body?JSON.parse(opts.body):{};
  if(name==='nexus_hotel_rooms'){
   assert.equal(u.searchParams.get('unit_id'),'eq.'+unit);
   assert.equal(u.searchParams.get('organization_id'),'eq.'+org);
   if(opts.method==='PATCH')writes.push({key:u.searchParams.get('id'),body});
  }
  return Response.json(({user:{id},nexus_portal_sessions:[{expires_at:'2099-01-01'}],
   nexus_hotel_access_context:{organization_id:org,role:'MANAGER',products,units:[{id:unit}]},
   nexus_hotel_catalog:{items:catalog},nexus_hotel_rooms:[{id:copy,floor:'TERREO'}],
   nexus_hotel_operate:{rooms:[{id:copy,name:'16'}]},nexus_hotel_copy_matrix:{ok:true}})[name]||[]);
 });
 const call=(method,kind,body,dest=unit)=>{
  const url='https://mock.test/api/portal/hotelaria?kind='+kind+'&unit='+dest;
  const req={url,method,nextUrl:new URL(url),json:async()=>body,headers:new Headers({origin:'https://mock.test'}),cookies:{get:()=>({value:token})}};
  return api[method]({...req,clone:()=>req});
 };
 const edit=key=>call('PATCH','rooms',{id:key,name:'UH',category:'A',capacity:2,accommodation_type:'Casa',occupancy_type:'Duplo',floor:'Térreo',room_features:[{id:feature,quantity:2}]});
 const matrix={tariffAction:'copy_matrix'};
 assert.equal((await call('POST','sales',{op:'list'})).status,403);
 assert.equal((await edit(first)).status,200);
 assert.equal((await call('POST','rates',matrix)).status,403);
 products[0].code='HOTELARIA_ECO';
 assert.equal((await edit(copy)).status,200);
 assert.deepEqual(writes.map(x=>x.key),['eq.'+first,'eq.'+copy]);
 assert.equal(writes[1].body.room_features[0].quantity,2);
 assert.equal((await (await call('GET','operations')).json()).rooms[0].floor,'Térreo');
 assert.equal((await call('POST','rates',matrix,first)).status,403);
 assert.equal((await call('POST','rates',matrix)).status,403);
});
