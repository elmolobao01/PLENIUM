import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {operational,verify,subscribed,synchronize,dispatchState} from '../src/lib/chatbot/meta-commercial.mjs';
import {POST as start} from '../src/app/api/integrations/meta/start/route.js';
import {POST as callback} from '../src/app/api/integrations/meta/callback/route.js';
import {POST as webhook} from '../src/app/api/webhooks/whatsapp/route.js';

const org='11111111-1111-4111-8111-111111111111',phone='1234567',waba='9876543';
const env={CHATBOT_COMMERCIAL_CHANNELS_ENABLED:'true',CHATBOT_PRODUCTION_AUTO_ENABLED:'true',CHATBOT_INBOUND_QUEUE_ADMISSION_ENABLED:'true',CHATBOT_PRODUCTION_META_SENDS_APPROVED:'true',CHATBOT_PRODUCTION_FINANCIAL_MUTATIONS_APPROVED:'true'};
const ready={mode:'coexistence',review:'approved',block:'ready',webhook:'today',credential:'verified'};
Object.assign(process.env,env,{META_APP_ID:'123',META_APP_SECRET:'mock',META_OAUTH_STATE_SECRET:'mock',META_CREDENTIAL_ENCRYPTION_KEY:'a'.repeat(64),META_COMMERCIAL_SIGNUP_ENABLED:'true',META_COEXISTENCE_CONFIG_ID:'123',NEXT_PUBLIC_SUPABASE_URL:'https://db.invalid',NEXT_PUBLIC_SUPABASE_ANON_KEY:'mock',SUPABASE_SERVICE_ROLE_KEY:'mock'});
for(const block of ['ready','empty','contract','pending','reconnect','rejected','suspended','invalid','wallet','configuration']){
 test('commercial status '+block,()=>assert.equal(operational(org,phone,{...ready,block},env),block));
}
for(const flag of Object.keys(env))test('independent gate '+flag,()=>assert.notEqual(operational(org,phone,ready,{...env,[flag]:'false'}),'ready'));
const asset={id:phone,display_phone_number:'demo',is_on_biz_app:true,platform_type:'CLOUD_API',status:'CONNECTED'};
const debug={data:{is_valid:true,type:'SYSTEM_USER',app_id:'123',scopes:['whatsapp_business_management','whatsapp_business_messaging']}};
const graph=async path=>path.startsWith('debug_token')?debug:path.startsWith(phone+'?')?asset:{data:[{id:phone}]};
test('asset and modality',async()=>{
 assert.equal(await verify('x',waba,phone,'coexistence',graph),asset);
 await assert.rejects(verify('x',waba,phone,'standard',graph));
 await assert.rejects(verify('x',waba,'5555555','coexistence',graph));
 await assert.rejects(verify('x',waba,phone,'coexistence',async()=>({data:{is_valid:false}})));
 await assert.rejects(subscribed(waba,'x',false,graph));
});
test('sync uncertainty does not retry',async()=>{
 let n=0;
 const result=await synchronize(phone,'x',async()=>{n++;throw Error()});
 assert.equal(n,2);assert.equal(result.history,'review');
});
const json=x=>Response.json(x);
test('lookup failure blocks',async t=>{
 t.mock.method(globalThis,'fetch',async()=>{throw Error()});
 assert.equal(await dispatchState(org,phone),'channel_disabled');
});
test('portal lease, cancel, expired state, encrypted request and replay',async t=>{
 const token='x.'+Buffer.from(JSON.stringify({session_id:org,sub:org})).toString('base64url')+'.x';
 const post=body=>({url:'https://portal.invalid/',cookies:{get:()=>({value:token})},headers:new Headers({origin:'https://portal.invalid'}),json:async()=>body});
 let claimed=false,stored=0,contract=true;
 t.mock.method(globalThis,'fetch',async(url,opt)=>{
   const u=new URL(url),p=u.pathname.split('/').at(-1);
   if(p==='nexus_portal_sessions')return json([{expires_at:'2099-01-01'}]);
   if(p==='user')return json({id:org});
   if(p==='nexus_user_profiles')return json([{organization_id:org,profile:'MANAGER',active:true}]);
   if(p==='nexus_organizations')return json([{status:'active'}]);
   if(p==='nexus_chatbot_has_active_contract')return json(contract);
   if(p==='nexus_meta_oauth_sessions'){
     if(opt.method==='POST'){claimed=false;return json([])}
     assert.match(u.search,/status=eq.pending/);assert.match(u.search,/expires_at=gt/);
     if(claimed)return json([]);
     claimed=true;return json([{id:org,organization_id:org,initiated_by:org,signup_mode:'coexistence'}]);
   }
   if(p==='access_token')return json({access_token:'private-value'});
   if(p==='subscribed_apps')return json(opt.method==='POST'?{success:true}:{data:[{id:'123'}]});
   if(p==='smb_app_data')return json({request_id:'ok'});
   if(p==='nexus_meta_request'){
     assert.ok(!opt.body.includes('private-value'));assert.equal(JSON.parse(opt.body).p_token.algorithm,'aes-256-gcm');
     stored++;return json(org);
   }
   if(p==='nexus_meta_whatsapp_connections')return json([]);
   return json(await graph(p+u.search));
 });
 const begin=async()=> (await (await start(post({mode:'coexistence'}))).json()).sdk.state;
 const cancel=await begin();
 assert.equal((await callback(post({state:cancel,cancel:true}))).status,200);
 assert.equal(stored,0);
 const body={state:await begin(),code:'mock',signup:{phone_number_id:phone,waba_id:waba}};
 assert.equal((await callback(post(body))).status,200);
 assert.equal((await callback(post(body))).status,400);
 const payload='1000000000.'+'x'.repeat(32);
 const state=payload+'.'+createHmac('sha256','mock').update(payload).digest('hex');
 assert.equal((await callback(post({...body,state}))).status,400);
 assert.equal(stored,1);
 contract=false;assert.equal((await start(post({mode:'coexistence'}))).status,409);
});
test('signed echoes, API exclusion, isolation, history and revocation',async t=>{
 let saved=0,own=false,removed=0;
 t.mock.method(globalThis,'fetch',async(url,opt)=>{
   if(url.includes('nexus_meta_whatsapp_connections'))return json([{organization_id:org,waba_id:waba,commercial_mode:'coexistence',review_state:'approved',id:org,revision:org}]);
   if(url.includes('nexus_meta_review')){removed++;return json('invalid')}
   if(url.includes('outbound_operations'))return json(own?[{id:1}]:[]);
   if(url.includes('inbox_messages'))return json([]);
   if(url.includes('webhook_events')){saved++;assert.equal(JSON.parse(opt.body)[0].organization_id,org);return json([])}
   throw Error('unexpected');
 });
 async function send(field,id=waba,secret='mock'){
   const value={metadata:{phone_number_id:phone},message_echoes:[{to:'55123456789',id:'mid'}],event:'PARTNER_REMOVED'};
   const body=JSON.stringify({object:'whatsapp_business_account',entry:[{id,changes:[{field,value}]}]});
   const signature='sha256='+createHmac('sha256',secret).update(body).digest('hex');
   return (await webhook(new Request('https://mock.invalid',{method:'POST',body,headers:{'x-hub-signature-256':signature}}))).status;
 }
 assert.equal(await send('smb_message_echoes',waba,'wrong'),401);
 assert.equal(await send('smb_message_echoes','1111111'),403);
 assert.equal(await send('smb_message_echoes'),200);
 own=true;assert.equal(await send('smb_message_echoes'),200);assert.equal(saved,1);
 assert.equal(await send('history'),200);assert.equal(await send('smb_app_state_sync'),200);
 assert.equal(await send('account_update'),200);assert.equal(removed,1);assert.equal(saved,3);
});
