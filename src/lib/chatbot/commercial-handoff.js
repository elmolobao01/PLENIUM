const official = job => job.organization_id === '11de735a-4dfb-4b8d-b817-bda83d6df03a' && job.phone_number_id === '1453993444467017' && /^\d{7,20}$/.test(job.contact_phone || '');
const scope = job => ({organization_id:job.organization_id,phone_number_id:job.phone_number_id,contact_phone:job.contact_phone});
export async function commercialHandoffPaused({job,base,headers,fetchImpl=fetch}) {
  if (!official(job)) return false;
  const params = new URLSearchParams({...Object.fromEntries(Object.entries(scope(job)).map(([k,v])=>[k,`eq.${v}`])),status:'in.(em_atendimento,aguardando_cliente)',select:'id,updated_at',order:'updated_at.desc.nullsfirst',limit:'1'});
  const r = await fetchImpl(`${base}/rest/v1/nexus_commercial_handoffs?${params}`,{headers,cache:'no-store',signal:AbortSignal.timeout(5000)});
  if (!r.ok) throw Error('commercial_handoff_pause_unavailable');
  const rows = await r.json();
  if (!Array.isArray(rows)) throw Error('commercial_handoff_pause_invalid');
  if(!rows.length)return false;
  // Only a later explicit close/resume for this exact conversation supersedes a commercial pause.
  const updated=Date.parse(rows[0].updated_at);
  if(!Number.isFinite(updated))return true;
  const filter=new URLSearchParams({organization_id:'eq.'+job.organization_id,channel:'eq.'+job.phone_number_id,contact:'eq.'+job.contact_phone,action:'in.(close,resume)',occurred_at:'gt.'+rows[0].updated_at,select:'occurred_at',limit:'1'});
  const closed=await fetchImpl(base+'/rest/v1/nexus_chatbot_human_audit?'+filter,{headers,cache:'no-store',signal:AbortSignal.timeout(5000)});
  if(!closed.ok)throw Error('commercial_pause_check_unavailable');
  const events=await closed.json();
  return !(Array.isArray(events)&&Date.parse(events[0]?.occurred_at)>updated);
}
export async function registerCommercialHandoff({job,proposal,base,headers,fetchImpl=fetch,originalReply}) {
  if (!official(job) || !Number.isSafeInteger(proposal?.revision) || proposal.revision<0 || !Array.isArray(proposal.items) || !proposal.items.length) return originalReply;
  try {
    const r=await fetchImpl(`${base}/rest/v1/nexus_commercial_handoffs?on_conflict=organization_id,phone_number_id,contact_phone,proposal_revision`,{method:'POST',headers:{...headers,'Content-Type':'application/json',Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify({...scope(job),proposal_revision:proposal.revision,proposal,source_message_id:job.message_id}),signal:AbortSignal.timeout(5000)});
    if (!r.ok) return originalReply;
    return originalReply.replace('Para confirmar escopo, condições e formalizar a contratação, entre em contato com contato@pleniumgestao.com.br.','Sua solicitação foi encaminhada à nossa equipe comercial, que entrará em contato para confirmar as condições e orientar a contratação.')+'\n\nSeja Plenium. Um ecossistema inteiro para o seu negócio.\nwww.pleniumgestao.com.br';
  } catch {return originalReply;}
}
