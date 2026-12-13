"use client";
import { useCallback, useEffect, useState } from "react";
import ConversationCenter from "../components/chatbot-conversation-center";

export default function WhatsAppConversations({queueOrganization}={}) {
  const [org,setOrg]=useState(queueOrganization||"");
  const [offset,setOffset]=useState(0);
  const [revision,setRevision]=useState(0);
  const [directory,setDirectory]=useState({organizations:[],more:false,loading:true,error:""});
  useEffect(()=>{
    const controller=new AbortController();
    setDirectory({organizations:[],more:false,loading:true,error:""});
    fetch("/api/admin/chatbots/conversations?view=organizations&offset="+offset,{signal:controller.signal,cache:"no-store"})
      .then(async response=>{
        const data=await response.json();
        if(!response.ok)throw Error(data.message||"Lista de organizações indisponível.");
        if(!controller.signal.aborted)setDirectory({...data,loading:false,error:""});
      }).catch(error=>{
        if(!controller.signal.aborted)setDirectory({organizations:[],more:false,loading:false,error:error.message});
      });
    return ()=>controller.abort();
  },[offset,revision]);
  function changePage(next){
    setOrg("");
    setReadiness(null);
    setReadinessError("");
    setOffset(next);
  }
  const [readiness, setReadiness] = useState(null);
  const [readinessError, setReadinessError] = useState("");
  const [checking, setChecking] = useState(false);
  const checkReadiness = useCallback(async () => {
    setChecking(true); setReadinessError("");
    try {
      const res = await fetch("/api/admin/chatbots/readiness?organization_id="+encodeURIComponent(org), { credentials: "same-origin", cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Não foi possível consultar a prontidão.");
      if(data.organization_id===org)setReadiness(data);
    } catch (err) { setReadiness(null); setReadinessError(err.message || "Consulta indisponível."); }
    finally { setChecking(false); }
  }, [org]);
  const organizationSelector=<label>Organização <select disabled={directory.loading||!directory.organizations.length} value={org} onChange={e=>{setReadiness(null);setReadinessError("");setOrg(e.target.value);}}><option value="">Selecione</option>{org&&!directory.organizations.some(row=>row.id===org)&&<option value={org}>Organização da fila</option>}{directory.organizations.map(({id,name})=><option key={id} value={id}>{name||"Organização sem nome"}</option>)}</select></label>;
  const directoryStatus=<>
    {directory.loading&&<p role="status">Carregando organizações…</p>}
    {directory.error&&<p role="alert">{directory.error} <button type="button" onClick={()=>setRevision(n=>n+1)}>Tentar novamente</button></p>}
    {!directory.loading&&!directory.error&&!directory.organizations.length&&<p>Nenhuma organização cadastrada nesta página.</p>}
    {(offset>0||directory.more)&&<div>
      <button type="button" disabled={offset===0||directory.loading||checking} onClick={()=>changePage(offset-100)}>Página anterior</button>{" "}
      <button type="button" disabled={!directory.more||directory.loading||checking} onClick={()=>changePage(offset+100)}>Próxima página</button>
    </div>}
  </>;
  const diagnostics=<>
    {directoryStatus}
    <details><summary>Diagnóstico operacional</summary>
    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
      <button type="button" onClick={checkReadiness} disabled={checking||!org}>{checking ? "Verificando..." : "Verificar prontidão do chatbot"}</button>
    </div>
    {readinessError && <p role="alert">{readinessError}</p>}
    {readiness?.organization_id===org && <aside aria-label="Prontidão do chatbot" style={{ border: "1px solid #dce5f2", borderRadius: 10, padding: 14 }}>
      <strong>Diagnóstico operacional (somente leitura)</strong>
      <p>Conexão: {readiness.connections?.some(c => c.status === "active" && c.credential_linked) ? "ativa e vinculada" : "não confirmada"}.</p>
      <p>Perfil: {readiness.institutional?"Institucional":"Cliente"} · Contrato operacional: {readiness.contract_active?"ativo":"não confirmado"} · Plano da carteira: {readiness.wallet_plan||"—"} · Configuração ativa: {readiness.chatbot_config_active ? "sim" : "não"} · Franquia elegível: {readiness.wallet?.eligible ? "sim" : "não"}.</p>
      <p><strong>Processador: {readiness.processor_configured?"configurado (execução não testada)":"não habilitado neste escopo"}.</strong> A consulta não envia mensagens nem debita créditos.</p>
      {Array.isArray(readiness.next_blockers) && readiness.next_blockers.length > 0 && <p>Bloqueios atuais: {readiness.next_blockers.join(", ")}.</p>}
    </aside>}
    </details>
  </>;
  return <section aria-label="Central de atendimento">
    {org?<ConversationCenter key={org} organizationId={org} initialFilter={org===queueOrganization?"waiting":""} endpoint="/api/admin/chatbots/conversations" organizationSelector={organizationSelector} diagnostics={diagnostics}/>:<>{organizationSelector}{diagnostics}</>}
  </section>;
}
