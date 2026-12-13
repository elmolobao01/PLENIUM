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
