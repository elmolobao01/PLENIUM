import {drainHandoffAcks} from "../../../../lib/chatbot/handoff-ack.mjs";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
export async function GET(request){
 const secret=process.env.CRON_SECRET;
 if(!secret||request.headers.get("authorization")!=="Bearer "+secret)return Response.json({error:"Unauthorized"},{status:401});
 const base=process.env.NEXT_PUBLIC_SUPABASE_URL,service=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!base||!service)return Response.json({error:"Unavailable"},{status:503});
 const [dispatch,acks]=await Promise.allSettled([
  fetch(base+"/rest/v1/rpc/nexus_chatbot_dispatch_due",{method:"POST",cache:"no-store",signal:AbortSignal.timeout(15000),
    headers:{apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"},body:"{}"})
    .then(r=>{if(!r.ok)throw Error("dispatch");return r.json();}),
  drainHandoffAcks({base,service}),
 ]);
 const ok=dispatch.status==="fulfilled"&&acks.status==="fulfilled"&&!acks.value.includes("needs_review");
 return Response.json({ok,assigned:dispatch.value??null,acknowledgements:acks.value??null},{status:ok?200:503,headers:{"Cache-Control":"no-store"}});
}

// A recuperação nunca faz uma varredura da fila. Exige uma tarefa específica.
export async function POST(request){
 const secret=process.env.CRON_SECRET;
 const reply=(status,state)=>Response.json({state},{status,headers:{"Cache-Control":"no-store"}});
 if(!secret||request.headers.get("authorization")!=="Bearer "+secret)return reply(401,"unauthorized");
 const {organization_id:org,job_id:id}=await request.json().catch(()=>null)||{};
 const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
 if(typeof org!=="string"||typeof id!=="string"||!uuid.test(org)||!uuid.test(id))return reply(400,"invalid_request");
 const base=process.env.NEXT_PUBLIC_SUPABASE_URL,service=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!base||!service)return reply(503,"unavailable");
 try{
  const r=await fetch(base+'/rest/v1/nexus_chatbot_inbound_jobs?'+new URLSearchParams({id:'eq.'+id,organization_id:'eq.'+org,select:'message_id,phone_number_id',limit:'1'}),{headers:{apikey:service,Authorization:'Bearer '+service},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)});
  if(!r.ok)return reply(503,"unavailable");
  const [job]=await r.json();
  if(!job)return reply(404,"not_found");
  const {runMessage}=await import("../../../../lib/chatbot/production-dispatch.mjs");
  const result=await runMessage({org,channel:job.phone_number_id,id:job.message_id,recover:id});
  return reply(result.state==="completed"?200:409,result.outcome||result.state);
 }catch{return reply(503,"requires_review")}
}
