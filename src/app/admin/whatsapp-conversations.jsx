"use client";
import { useCallback, useState } from "react";
import ConversationCenter from "../components/chatbot-conversation-center";

export default function WhatsAppConversations({connections = []}) {
  const [org,setOrg]=useState("");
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
  return <section aria-label="Mensagens recebidas do WhatsApp oficial" style={{ display: "grid", gap: 12 }}>
    <p>Histórico de mensagens disponíveis nos eventos do WhatsApp da organização selecionada.</p>
    <label>Organização <select value={org} onChange={e=>{setReadiness(null);setReadinessError("");setOrg(e.target.value);}}><option value="">Selecione</option>{[...new Map(connections.map(c=>[c.organization_id,c.organization_name]))].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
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
    {org&&<ConversationCenter key={org} organizationId={org} endpoint="/api/admin/chatbots/conversations"/>}
  </section>;
}
