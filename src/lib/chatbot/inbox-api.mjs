const accountId = /^[0-9]{5,30}$/;
const contactId = /^[0-9]{5,24}$/;

export async function readInbox(request, {base, headers, organizationId, actor}) {
 const query = new URL(request.url).searchParams;
 const contact = query.get("contact");
 const channel = query.get("channel");
 const offset = Number(query.get("offset") || 0);
 const before = query.get("before");
 const beforeId = query.get("before_id");
 if ((channel && !accountId.test(channel)) ||
     (contact && (!channel || !contactId.test(contact))) ||
     !Number.isSafeInteger(offset) || offset < 0 || offset > 100000 ||
     Boolean(before) !== Boolean(beforeId) ||
     (before && (!contact || !Number.isFinite(Date.parse(before)) || beforeId.length > 250))) {
  return {status:400,data:{message:"Parâmetros de conversa inválidos."}};
 }
 const response = await fetch(`${base}/rest/v1/rpc/nexus_chatbot_operational_history`,{
  method:"POST",cache:"no-store",headers:{...headers,"Content-Type":"application/json"},
  body:JSON.stringify({p_org:organizationId,p_actor:actor,p_filter:query.get("filter")||"",p_channel:channel,p_contact:contact,
   p_search:(query.get("search") || "").slice(0,120),p_offset:offset,p_before:before,p_before_id:beforeId}),
 });
 if (!response.ok) return {status:503,data:{message:"Histórico de conversas indisponível."}};
 return {status:200,data:await response.json()};
}

export async function readOperationalCounts({base,headers,organizationId=null}){
 const response=await fetch(`${base}/rest/v1/rpc/nexus_chatbot_operational_counts`,{
  method:"POST",cache:"no-store",headers:{...headers,"Content-Type":"application/json"},
  body:JSON.stringify({p_org:organizationId}),signal:AbortSignal.timeout(5000),
 });
 if(!response.ok)return {status:503,data:{message:"Indicadores da fila indisponíveis."}};
 return {status:200,data:await response.json()};
}
