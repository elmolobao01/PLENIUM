import {resolveWhatsAppToken} from "./human-transport.mjs";
import {buildWhatsAppAutomaticPayload} from "./whatsapp-format.mjs";

export async function drainHandoffAcks({
 base=process.env.NEXT_PUBLIC_SUPABASE_URL,
 service=process.env.SUPABASE_SERVICE_ROLE_KEY,
 version=process.env.META_GRAPH_API_VERSION||"v26.0",
 fetchImpl=fetch,
 resolveToken=resolveWhatsAppToken,
 channels=[],
 closing=null,
 recentOnly=false,
}={}){
 if(!base||!service||!/^v\d+\.\d+$/.test(version))throw Error("ack_configuration");
 const headers={apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"};
 async function db(path,body){
  const r=await fetchImpl(base+"/rest/v1/"+path,{headers,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000),
   ...(body?{method:"POST",body:JSON.stringify(body)}:{})});
  if(!r.ok)throw Error("ack_database");
  return r.json();
 }
 const query=new URLSearchParams({state:"eq.pending",next_attempt:"lte."+new Date().toISOString(),select:"id,org,channel",order:"created_at.asc,id.asc",limit:"5"});
 if(recentOnly)query.set("received_at","gte."+new Date(Date.now()-300000).toISOString());
 if(channels.length)query.set("channel","in.("+channels.join(",")+")");
 if(closing){
  query.set("org","eq."+closing.org);
  query.set("contact","eq."+closing.contact);
  query.set("purpose","eq.close");
  query.set("order","created_at.desc,id.desc");
  query.set("limit","1");
 }
 const candidates=await db("nexus_chatbot_handoff_ack?"+query);
 const results=await Promise.allSettled(candidates.map(async candidate=>{
  let token;
  try{token=await resolveToken(candidate.org,candidate.channel);}catch{await db("rpc/nexus_chatbot_ack_defer",{p_id:candidate.id});return "credential_unavailable";}
  const job=await db("rpc/nexus_chatbot_ack_claim",{p_id:candidate.id});
  if(!job)return "skipped";
  let outcome="uncertain",meta=null,error="meta_ack_unconfirmed",body=null;
  try{
   const payload=buildWhatsAppAutomaticPayload(job.body,null,false);
   body=payload.text.body;
   const response=await fetchImpl(`https://graph.facebook.com/${version}/${job.channel}/messages`,{
    method:"POST",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000),
    headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
    body:JSON.stringify({messaging_product:"whatsapp",to:job.contact,...payload}),
   });
   const data=await response.json().catch(()=>null);
   if(response.ok&&typeof data?.messages?.[0]?.id==="string"&&data.messages[0].id){
    meta=data.messages[0].id;outcome="accepted";error=null;
   }else if(!response.ok){error="meta_http_"+response.status;}
  }catch{ /* Delivery may have occurred. Never resend. */ }
  if(await db("rpc/nexus_chatbot_ack_finish",{p_id:job.id,p_outcome:outcome,p_meta:meta,p_error:error,p_body:body})!==true)
   throw Error("ack_needs_reconciliation");
  return outcome;
 }));
 return results.map(r=>r.status==="fulfilled"?r.value:"needs_review");
}
