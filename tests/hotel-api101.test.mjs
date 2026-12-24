import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const hooks=registerHooks({resolve(spec,context,next){
 if(spec.startsWith('@/'))return {shortCircuit:true,url:new URL('../src/'+spec.slice(2)+(spec.endsWith('portal-lease')?'.js':''),import.meta.url).href};
 if(spec==='next/server')return next('next/server.js',context);
 return next(spec,context);
}});
test('Rotas do portal com transporte local e credenciais sintéticas',async t=>{
 const before={...process.env};
 t.after(()=>{hooks.deregister();process.env=before});
Object.assign(process.env,{NEXT_PUBLIC_SUPABASE_URL:'https://mock.test',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'mock'});
const routes={};
for(const area of ['units','users','hotelaria'])routes[area]=await import('../src/app/api/portal/'+area+'/route.js');
const org='11111111-1111-1111-1111-111111111111',id='22222222-2222-2222-2222-222222222222',other='33333333-3333-3333-3333-333333333333';
const token='x.'+Buffer.from(JSON.stringify({sub:id,session_id:org})).toString('base64url')+'.x';
let expired=false,role='CLIENT_ADMIN',balance=0,called=[],licensed=true;
t.mock.method(globalThis,"fetch",async (link,o)=>{
 const u=new URL(link),path=u.pathname.split('/').at(-1);called.push(path);
 if(path==='nexus_hotel_financial_conference'){
   assert.equal(JSON.parse(o.body).p_action,'overview');
   return Response.json({accounts:[{id,guest_name:'Privado',exit_day:'2025-04-01'},{id:other,exit_day:'2025-04-02'}],totals:{lodging:230},receipts:{net:240}});
 }
 if(path==='nexus_hotel_reservations'&&u.searchParams.get('select')==='id,account_snapshot'){
   assert.equal(u.searchParams.get('organization_id'),'eq.'+org);
   assert.equal(u.searchParams.get('unit_id'),'eq.'+id);
   assert.equal(u.searchParams.get('id'),'in.('+other+','+id+')');
   return Response.json([{id,account_snapshot:{entries:[{snapshot:{item_kind:'service',quantity:1,total:10}}]}}]);
 }
 if(path==='nexus_user_profiles')assert.equal(u.searchParams.get('user_id'),'eq.'+id);
 if(path==='nexus_hotel_operate')assert.deepEqual(Object.values(JSON.parse(o.body)).slice(0,3),[org,id,id]);
 if(['nexus_hotel_reservations','nexus_hotel_work_orders'].includes(path)){
  assert.equal(u.searchParams.get('organization_id'),'eq.'+org);
  assert.equal(u.searchParams.get('unit_id'),'eq.'+id);
  return Response.json(u.searchParams.get('id')==='eq.'+id?[{room_id:id,assignee:other,status:'running',checklist:[{required:true}]}]:[]);
 }
 return Response.json({user:{id},nexus_portal_sessions:[{expires_at:expired?'2001-01-01':'2099-01-01'}],nexus_user_profiles:[{user_id:id,profile:role,organization_id:org,active:true}],nexus_hotel_access_context:{organization_id:org,units:[{id}],products:licensed?[{code:'HOTELARIA_CORE'}]:[],role},nexus_hotel_finance:{balance},nexus_hotel_operate:{ok:true}}[path]||[])
});
async function post(kind,body,status,area='hotelaria',origin='https://mock.test'){
 const url='https://mock.test/api/portal/'+area+'?kind='+kind+'&unit='+id;
 called=[];const r=await routes[area].POST({url,nextUrl:new URL(url),json:async()=>body,method:'POST',headers:new Headers({origin}),cookies:{get:()=>({value:token})}});
 assert.equal(r.status,status,JSON.stringify(body)+await r.text());assert(!called.includes('invite'));if(status!==200)assert(!called.includes('nexus_hotel_operate'));
}

 for(const op of ['review','wait','receive','convert','refund']){
  await post('sales',{op,paid:500,amount:500},403);
  assert.ok(!called.includes('nexus_hotel_sales'));
 }
 const summary=async unit=>{
   const url='https://mock.test/api/portal/hotelaria?kind=reports&group=Financeiro&summary=1&from=2025-04-01&to=2025-04-03&unit='+unit;
   called=[];
   return routes.hotelaria.GET({url,nextUrl:new URL(url),method:'GET',headers:new Headers(),cookies:{get:()=>({value:token})}});
 };
 assert.equal((await summary(other)).status,403);
 role='OPERATOR';assert.equal((await summary(id)).status,403);
 assert(!called.includes('nexus_hotel_reservations'));
 role='MANAGER';
 const digest=await (await summary(id)).json();
 assert.equal(digest.overview.receipts.net,240);
 assert.deepEqual(digest.items,[{products:null,services:null},{products:0,services:10}]);
 assert.equal(called.filter(x=>x==='nexus_hotel_finance').length,1);
 assert(!JSON.stringify(digest).includes('Privado'));
 role='CLIENT_ADMIN';
 const co={action:'checkout',reservation:id};
 expired=true;await post('operations',co,401);expired=false;
 licensed=false;await post('operations',co,403);licensed=true;
 await post('operations',co,403,'hotelaria','https://other.invalid');
 await post('',{organizationId:other,email:'test@example.invalid'},403,'users');
 await post('',{organizationId:org,profile:'CLIENT_ADMIN',email:'test@example.invalid'},403,'users');
 await post('',{organizationId:other},403,'units');
 role='VIEWER';await post('finance',{action:'payment'},403);await post('operations',co,403);
 role='OPERATOR';await post('work',{action:'approve'},403);await post('work',{action:'create',area:'cleaning'},400);
 await post('operations',{action:'reverse_service'},403);await post('operations',{action:'reserve',rate_override:true},403);
 await post('finance',{action:'payment'},400);await post('finance',{action:'financial_review',from:'2026-02-30'},400);
 for(balance of [null,1,'',false])await post('operations',co,409);
 balance='0.00';await post('operations',co,200);assert(called.includes('nexus_hotel_operate'));
await post('finance',{action:'reverse_payment',request_id:org},403);

await post('operations',{...co,reservation:other},404);
await post('operations',{...co,room:other},404);
await post('operations',{action:'cancel',reservation:id,confirmed:true,reason:' '},400);
await post('operations',{action:'complete_cleaning'},403);
await post('work',{action:'generate_cleaning'},403);
const work={action:'finish',area:'cleaning',id,checks:['pending']};
await post('work',work,403);
role='MANAGER';
await post('work',work,409);
await post('work',{...work,id:other},404);
await post('work',{...work,action:'release'},409);
});
