"use client";
import { useCallback, useEffect, useState } from "react";

export default function WhatsAppConversations({connections = []}) {
  const [org,setOrg]=useState("");
  const [items, setItems] = useState([]);
  const [state, setState] = useState("loading");
  const [error, setError] = useState("");
  const [eventCount, setEventCount] = useState(0);
  const [readiness, setReadiness] = useState(null);
  const [readinessError, setReadinessError] = useState("");
  const [checking, setChecking] = useState(false);
  const checkReadiness = useCallback(async () => {
    setChecking(true); setReadinessError("");
    try {
      const res = await fetch("/api/admin/chatbots/readiness", { credentials: "same-origin", cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Não foi possível consultar a prontidão.");
      setReadiness(data);
    } catch (err) { setReadiness(null); setReadinessError(err.message || "Consulta indisponível."); }
    finally { setChecking(false); }
  }, []);
  const load = useCallback(async (signal) => {
    setItems([]); setEventCount(0); setError("");
    if(!org){setState("idle");return;}
    setState("loading");
    try {
      const response = await fetch("/api/admin/chatbots/conversations?organization_id="+encodeURIComponent(org), { credentials: "same-origin", cache: "no-store", signal });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Falha ao consultar mensagens.");
      if(signal?.aborted||result.organization_id!==org)return;
      setItems(Array.isArray(result.messages) ? result.messages : []);
      setEventCount(Number(result.event_count || 0));
      setState("ready");
    } catch (err) {
      if (err.name !== "AbortError") { setError(err.message || "Erro de consulta."); setState("error"); }
    }
  }, [org]);
  useEffect(() => { const controller = new AbortController(); load(controller.signal); return () => controller.abort(); }, [load]);
  const fmt = (timestamp) => timestamp ? new Date(timestamp * 1000).toLocaleString("pt-BR") : "Data não informada";
  return <section aria-label="Mensagens recebidas do WhatsApp oficial" style={{ display: "grid", gap: 12 }}>
    <p>Mensagens registradas pelo webhook da organização selecionada (últimos 100 eventos). Visualização somente leitura; respostas e envios automáticos permanecem desativados.</p>
    <label>Organização <select value={org} onChange={e=>{setItems([]);setState("loading");setOrg(e.target.value);}}><option value="">Selecione</option>{[...new Map(connections.map(c=>[c.organization_id,c.organization_name]))].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
      <button type="button" onClick={() => load()} disabled={!org || state === "loading"}>{state === "loading" ? "Consultando..." : "Atualizar mensagens"}</button>
      <button type="button" onClick={checkReadiness} disabled={checking}>{checking ? "Verificando..." : "Verificar prontidão do chatbot"}</button>
    </div>
    {readinessError && <p role="alert">{readinessError}</p>}
    {readiness && <aside aria-label="Prontidão do chatbot" style={{ border: "1px solid #dce5f2", borderRadius: 10, padding: 14 }}>
      <strong>Diagnóstico operacional (somente leitura)</strong>
      <p>Conexão oficial: {readiness.connections?.some(c => c.phone_number_id === "1453993444467017" && c.status === "active" && c.credential_linked) ? "ativa e vinculada" : "não confirmada"}.</p>
      <p>Contrato: {readiness.entitlement_plan || "não informado"} · Configuração ativa: {readiness.chatbot_config_active ? "sim" : "não"} · Franquia elegível: {readiness.wallet?.eligible ? "sim" : "não"}.</p>
      <p><strong>Envio automático: desativado.</strong> A consulta não envia mensagens nem debita créditos.</p>
      {Array.isArray(readiness.next_blockers) && readiness.next_blockers.length > 0 && <p>Bloqueios atuais: {readiness.next_blockers.join(", ")}.</p>}
    </aside>}
    {state === "error" && <p role="alert" style={{ color: "#9f1239" }}>{error}</p>}
    {state === "ready" && <p role="status">{items.length} mensagem(ns) encontrada(s) em {eventCount} evento(s) recentes.</p>}
    {state === "ready" && items.length === 0 && <p>Nenhuma mensagem registrada na amostra desta organização. Isso não confirma que o webhook esteja recebendo mensagens; verifique os logs se já enviou um teste real.</p>}
    {state === "ready" && items.map((item, i) => <article key={`${item.id}-${i}`} style={{ border: "1px solid #dce5f2", borderRadius: 10, padding: 14, background: "#f8fbff" }}>
      <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
        <strong>{item.name || item.from || "Contato sem identificação"}</strong>
        <span>{fmt(item.timestamp)}</span>
      </div>
      <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", marginBottom: 6 }}>{item.body}</p>
      <small>{item.direction === "echo" ? "Eco do WhatsApp Business" : "Recebida"} · {item.processing_status || "Status não informado"}</small>
    </article>)}
  </section>;
}
