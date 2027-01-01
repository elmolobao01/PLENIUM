import {automaticLink} from '../../../../lib/precheckin.mjs';
import {deliver} from '../../../../lib/chatbot/booking-delivery.mjs';
import {db,diagnosis} from '../../../../lib/chatbot/meta-commercial.mjs';
import {resolveWhatsAppToken} from '../../../../lib/chatbot/human-transport.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
export async function POST(req){
 const secret=process.env.CRON_SECRET,version=process.env.META_GRAPH_API_VERSION||'v26.0';
 if(!secret||req.headers.get('authorization')!=='Bearer '+secret)return new Response(null,{status:401});
 await db('rpc/plenium_meta_reconcile_payments',{});
 if(process.env.BOOKING_NOTICES_ENABLED!=='true'||!/^v\d+\.\d+$/.test(version))return Response.json({enabled:false});
 const get=path=>db(path,undefined,'GET');
 const graph=(path,token,body)=>fetch('https://graph.facebook.com/'+version+'/'+path,{headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},method:body?'POST':'GET',body:JSON.stringify(body),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
 const jobs=await get('plenium_booking_jobs?state=eq.pending&due_at=lte.'+encodeURIComponent(new Date().toISOString())+'&select=id&order=due_at.asc,id.asc&limit=8');
 const results=await Promise.all(jobs.map(({id})=>deliver(id,{
  linkFor:automaticLink,
  rpc:(name,data)=>db('rpc/'+name,data),
  ready:async j=>{
   const [basic,ai,configs]=await Promise.all([
    db('rpc/nexus_chatbot_has_active_contract',{p_organization_id:j.org,p_plan_code:'CHATBOT_BASIC'}),
    db('rpc/nexus_chatbot_has_active_contract',{p_organization_id:j.org,p_plan_code:'CHATBOT_AI'}),
    get('nexus_chatbot_configs?organization_id=eq.'+encodeURIComponent(j.org)+'&select=active&limit=2')
   ]);
   return (basic===true||ai===true)&&configs.length===1&&configs[0].active===true&&(await diagnosis(j.org,j.channel)).sending_enabled===true;
  },
  paymentBlocked:j=>db('rpc/plenium_meta_payment_blocked',{p_org:j.org,p_phone:j.channel}),
  recordPayment:(j,id)=>db('rpc/plenium_meta_record_sync_payment',{p_org:j.org,p_phone:j.channel,p_job:id}),
  credentials:j=>resolveWhatsAppToken(j.org,j.channel),
  models:async(j,token)=>{
   const [row]=await get('nexus_meta_whatsapp_connections?organization_id=eq.'+j.org+'&phone_number_id=eq.'+j.channel+'&connection_status=eq.active&select=waba_id');
   if(!/^\d+$/.test(row?.waba_id))throw Error('waba');
   const r=await graph(row.waba_id+'/message_templates?fields=name,status,category,language,components&name='+encodeURIComponent(j.item.template),token);
   if(!r.ok)throw Error('model');
   return (await r.json()).data;
  },
  send:(j,token,body)=>graph(j.channel+'/messages',token,body)
 }).catch(()=>'error')));
 return Response.json({results});
}
