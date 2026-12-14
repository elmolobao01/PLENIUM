const official = job => job.organization_id === '11de735a-4dfb-4b8d-b817-bda83d6df03a' && job.phone_number_id === '1453993444467017' && /^\d{7,20}$/.test(job.contact_phone || '');
const scope = job => ({organization_id:job.organization_id,phone_number_id:job.phone_number_id,contact_phone:job.contact_phone});
export async function registerCommercialHandoff({job,proposal,base,headers,fetchImpl=fetch,originalReply}) {
  if (!official(job) || !Number.isSafeInteger(proposal?.revision) || proposal.revision<0 || !Array.isArray(proposal.items) || !proposal.items.length) return originalReply;
  try {
    const r=await fetchImpl(`${base}/rest/v1/nexus_commercial_handoffs?on_conflict=organization_id,phone_number_id,contact_phone,proposal_revision`,{method:'POST',headers:{...headers,'Content-Type':'application/json',Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify({...scope(job),proposal_revision:proposal.revision,proposal,source_message_id:job.message_id}),signal:AbortSignal.timeout(5000)});
    if (!r.ok) return originalReply;
    return originalReply.replace('Para confirmar escopo, condições e formalizar a contratação, entre em contato com contato@pleniumgestao.com.br.','Sua solicitação foi encaminhada à nossa equipe comercial, que entrará em contato para confirmar as condições e orientar a contratação.')+'\n\nSeja Plenium. Um ecossistema inteiro para o seu negócio.\nwww.pleniumgestao.com.br';
  } catch {return originalReply;}
}
