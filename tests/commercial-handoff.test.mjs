import test from 'node:test';
import assert from 'node:assert/strict';
import {registerCommercialHandoff} from '../src/lib/chatbot/commercial-handoff.js';
const job={organization_id:'11de735a-4dfb-4b8d-b817-bda83d6df03a',phone_number_id:'1453993444467017',contact_phone:'5500000000000',message_id:'test'};
const proposal={revision:2,items:[{code:'HOTELARIA_ECO',name:'Hotelaria ECO',price:179.9}],total:179.9};
const originalReply='Para confirmar escopo, condições e formalizar a contratação, entre em contato com contato@pleniumgestao.com.br. Nenhum contrato ou cobrança foi gerado.';
const args={job,proposal,originalReply,base:'https://example.com',headers:{}};
test('handoff persists before confirmation and uses idempotent conflict key',async()=>{let called=0;const result=await registerCommercialHandoff({...args,fetchImpl:async(url,opts)=>{called++;assert.match(url,/on_conflict=/);assert.match(opts.headers.Prefer,/ignore-duplicates/);assert.equal(JSON.parse(opts.body).proposal.total,179.9);return {ok:true};}});assert.equal(called,1);assert.match(result,/encaminhada/);});
test('failure never promises forwarding',async()=>{assert.equal(await registerCommercialHandoff({...args,fetchImpl:async()=>({ok:false})}),originalReply);assert.equal(await registerCommercialHandoff({...args,fetchImpl:async()=>{throw Error();}}),originalReply);});
test('noninstitutional scope and empty proposal never write',async()=>{const fetchImpl=async()=>{assert.fail('unexpected fetch');};assert.equal(await registerCommercialHandoff({...args,job:{...job,organization_id:'other'},fetchImpl}),originalReply);assert.equal(await registerCommercialHandoff({...args,proposal:{...proposal,items:[]},fetchImpl}),originalReply);});
import {operationalGate} from '../src/lib/chatbot/automation-state.mjs';
test('human ownership blocks automation and database failure fails closed',async()=>{
 for(const code of ['available','human','waiting','manual','recent','busy','invalid_pause','error']){
 const result=await operationalGate({organizationId:'11111111-1111-4111-8111-111111111111',phoneNumberId:'12345',contactPhone:'5511999990000',supabaseUrl:'https://mock.invalid',serviceRoleKey:'mock',fetchImpl:async()=>code==='error'?new Response(null,{status:503}):Response.json([{code}])});
 assert.equal(result.allow,code==='available');
 }
});
