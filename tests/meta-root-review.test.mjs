import test from 'node:test';
import assert from 'node:assert/strict';
import {createCipheriv,randomBytes} from 'node:crypto';
import {reviewDiagnostics} from '../src/lib/chatbot/meta-root-review.mjs';
import {POST} from '../src/app/api/admin/chatbots/meta-activate/route.js';

const id='11111111-1111-4111-8111-111111111111',revision='22222222-2222-4222-8222-222222222222';
const org='33333333-3333-4333-8333-333333333333',root='7ca2ee92-6b12-4f54-ba7b-986bab2f9434';
const phone='123456',waba='654321',key=randomBytes(32),iv=randomBytes(12);
const cipher=createCipheriv('aes-256-gcm',key,iv);
const ciphertext=Buffer.concat([cipher.update('test-only'),cipher.final()]).toString('base64');
const encrypted_token={ciphertext,iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),algorithm:'aes-256-gcm'};
const pending={id,revision,mode:'coexistence',review:'pending',credential:'pending_verification',webhook:'today',plan:'CHATBOT_BASIC',balance:1,block:'pending'};
const wallet=[{plan_code:pending.plan,cycle_start:'2000-01-01',cycle_end:'2099-01-01'}];
Object.assign(process.env,{META_APP_ID:'100',META_APP_SECRET:'mock',META_CREDENTIAL_ENCRYPTION_KEY:key.toString('hex'),SUPABASE_SERVICE_ROLE_KEY:'fake',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'fake',NEXT_PUBLIC_SUPABASE_URL:'https://db.invalid',CHATBOT_COMMERCIAL_CHANNELS_ENABLED:'true',CHATBOT_INBOUND_QUEUE_ADMISSION_ENABLED:'true',CHATBOT_PRODUCTION_AUTO_ENABLED:'true',CHATBOT_PRODUCTION_FINANCIAL_MUTATIONS_APPROVED:'true',CHATBOT_PRODUCTION_META_SENDS_APPROVED:'true'});
const read=async path=>path.includes('contract')?true:path.includes('wallets')?wallet:[{active:true}];
for(const [label,patch,lookup,count] of [
 ['elegível',{},read,0],['saldo zerado',{balance:0},read,1],['sem inscrição',{webhook:null},read,1],
 ['credencial inválida',{credential:'invalid'},read,1],['falha de consulta',{},async()=>{throw Error()},1],
 ['contrato inativo',{},async p=>p.includes('contract')?false:read(p),1],
 ['ciclo vencido',{},async p=>p.includes('wallets')?[{...wallet[0],cycle_end:'2001-01-01'}]:read(p),1],
 ['configuração inativa',{},async p=>p.includes('configs')?[{active:false}]:read(p),1]
])test('ROOT diagnóstico '+label,async()=>{
 const d=await reviewDiagnostics(org,phone,lookup,async()=>({...pending,...patch}));
 assert.equal(d.issues.length,count);
});
test('legado não entra na aprovação comercial',async()=>{
 const d=await reviewDiagnostics(org,phone,()=>assert.fail(),async()=>({state:'ready'}));
 assert.equal(d.issues,undefined);
});
test('ROOT valida sem ativar, verifica revisão, aprova, suspende e reativa em simulação',async t=>{
 const commits=[];let status='pending',authorized=false;
 t.mock.method(globalThis,'fetch',async(url,options)=>{
 const u=new URL(url),p=u.pathname.split('/').at(-1),ok=x=>Response.json(x);
 if(p==='user')return ok({id:root});
 if(p==='nexus_user_profiles')return ok([{organization_id:root,profile:authorized?'NEXUS_ROOT':'MANAGER',active:true}]);
 if(p==='nexus_meta_whatsapp_connections')return ok([{id,organization_id:org,commercial_mode:'coexistence',phone_number_id:phone,waba_id:waba,credential_reference:id}]);
 if(p==='nexus_meta_readiness')return ok({...pending,review:status});
 if(p==='nexus_meta_oauth_credentials')return ok([{encrypted_token}]);
 if(p==='debug_token')return ok({data:{app_id:'100',type:'SYSTEM_USER',is_valid:true,scopes:['whatsapp_business_management','whatsapp_business_messaging']}});
 if(p==='phone_numbers')return ok({data:[{id:phone}]});
 if(p===phone)return ok({id:phone,display_phone_number:'mock',status:'CONNECTED',platform_type:'CLOUD_API',is_on_biz_app:true});
 if(p==='subscribed_apps')return ok({data:[{id:'100'}]});
 if(p==='nexus_meta_review'){
 const b=JSON.parse(options.body);assert.equal(b.p_actor,root);commits.push(b.p_action);
 status=({approve:'approved',suspend:'suspended',resume:'approved'})[b.p_action]||status;return ok(status)}
 if(p.startsWith('nexus_chatbot_'))return ok(await read(p));
 throw Error('unexpected request');
 });
 const call=async(action,rev=revision)=> (await POST({url:'https://portal.invalid/',cookies:{get:()=>({value:'mock'})},headers:new Headers({origin:'https://portal.invalid','content-type':'application/json'}),json:async()=>({id,revision:rev,action})})).status;
 assert.equal(await call('approve'),403);authorized=true;
 process.env.CHATBOT_COMMERCIAL_CHANNELS_ENABLED='false';
 assert.equal(await call('approve'),409);assert.equal(await call('validate'),200);
 assert.equal(status,'pending');assert.equal(await call('reject'),400);
 process.env.CHATBOT_COMMERCIAL_CHANNELS_ENABLED='true';
 assert.equal(await call('approve',org),409);
 for(const action of ['approve','suspend','resume'])assert.equal(await call(action),200);
 assert.deepEqual(commits,['validate','approve','suspend','resume']);
});
