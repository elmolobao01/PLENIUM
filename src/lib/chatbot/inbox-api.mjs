import {displayStates} from "./automation-state.mjs";
import {trace,describe} from "./message-trace.mjs";
const accountId = /^[0-9]{5,30}$/;
const contactId = /^[0-9]{5,24}$/;

export async function readInbox(request, {base, headers, organizationId, actor}) {
 const query = new URL(request.url).searchParams;
 const team=query.get("team")||null, agent=query.get("agent")||null;
 const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
 const contact = query.get("contact");
 const channel = query.get("channel");
 const offset = Number(query.get("offset") || 0);
 const before = query.get("before");
 const beforeId = query.get("before_id");
 if ([team,agent].some(id=>id&&!uuid.test(id)) || (channel && !accountId.test(channel)) ||
     (contact && (!channel || !contactId.test(contact))) ||
     !Number.isSafeInteger(offset) || offset < 0 || offset > 100000 ||
     Boolean(before) !== Boolean(beforeId) ||
     (before && (!contact || !Number.isFinite(Date.parse(before)) || beforeId.length > 250))) {
  return {status:400,data:{message:"Parâmetros de conversa inválidos."}};
 }
 const response = await fetch(`${base}/rest/v1/rpc/nexus_chatbot_team_history`,{
  method:"POST",cache:"no-store",headers:{...headers,"Content-Type":"application/json"},
  body:JSON.stringify({p_org:organizationId,p_actor:actor,p_team:team,p_agent:agent,p_filter:query.get("filter")||"",p_channel:channel,p_contact:contact,
   p_search:(query.get("search") || "").slice(0,120),p_offset:offset,p_before:before,p_before_id:beforeId}),
 });
 if (!response.ok) return {status:503,data:{message:"Histórico de conversas indisponível."}};
 const data=await response.json();
 if(!data.error){
  const ctx={base,headers,organizationId};
  if(channel&&contact&&data.thread){
   [data.thread.automation]=await displayStates(ctx,[{channel,contact}]);
  }else if(!contact&&Array.isArray(data.threads)){
   const states=await displayStates(ctx,data.threads.map(({channel,contact})=>({channel,contact})));
   data.threads.forEach((t,i)=>{t.automation=states[i]});
  }
 }
 if(!data.error&&channel&&contact&&Array.isArray(data.messages)&&data.messages.length){
  try{
   const rows=await trace({base,headers,organizationId,actor,channel,contact});
   const byId=new Map(rows.filter(r=>r.channel_id===channel).map(r=>[r.mid,describe(r)]));
   data.messages=data.messages.map(m=>m.direction==="inbound"?{...m,processing:byId.get(m.meta_id)}:m);
  }catch{data.traceUnavailable=true}
 }
 return data.error?{status:403,data:{message:data.error}}:{status:200,data};
}

export async function readOperationalCounts({base,headers,organizationId=null}){
 const response=await fetch(`${base}/rest/v1/rpc/nexus_chatbot_operational_counts`,{
  method:"POST",cache:"no-store",headers:{...headers,"Content-Type":"application/json"},
  body:JSON.stringify({p_org:organizationId}),signal:AbortSignal.timeout(5000),
 });
 if(!response.ok)return {status:503,data:{message:"Indicadores da fila indisponíveis."}};
 return {status:200,data:await response.json()};
}
