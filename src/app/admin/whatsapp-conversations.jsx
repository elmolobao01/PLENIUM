"use client";
import { useCallback, useEffect, useState } from "react";

export default function WhatsAppConversations({connections = []}) {
  const [org,setOrg]=useState("");
  const [search,setSearch]=useState("");
  const [contact,setContact]=useState("");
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
      const res = await fetch("/api/admin/chatbots/readiness?organization_id="+encodeURIComponent(org), { credentials: "same-origin", cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Não foi possível consultar a prontidão.");
      if(data.organization_id===org)setReadiness(data);
    } catch (err) { setReadiness(null); setReadinessError(err.message || "Consulta indisponível."); }
    finally { setChecking(false); }
  }, [org]);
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
  const groups = new Map();
  for(const item of items){const key=JSON.stringify([item.channel,item.from]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(item);}
  const visible=[...groups].filter(([,rows])=>rows.some(m=>`${m.name||""} ${m.from||""} ${m.body||""}`.toLowerCase().includes(search.toLowerCase())));
  const selected=visible.find(([key])=>key===contact)||visible[0];
  return <section aria-label="Mensagens recebidas do WhatsApp oficial" style={{ display: "grid", gap: 12 }}>
    <p>Mensagens registradas pelo webhook da organização selecionada (últimos 100 eventos). Visualização somente leitura; esta tela não envia mensagens.</p>
    <label>Organização <select value={org} onChange={e=>{setItems([]);setContact("");setReadiness(null);setReadinessError("");setState("loading");setOrg(e.target.value);}}><option value="">Selecione</option>{[...new Map(connections.map(c=>[c.organization_id,c.organization_name]))].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
      <button type="button" onClick={() => load()} disabled={!org || state === "loading"}>{state === "loading" ? "Consultando..." : "Atualizar mensagens"}</button>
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
    {state === "error" && <p role="alert" style={{ color: "#9f1239" }}>{error}</p>}
    {state === "ready" && <p role="status">{items.length} mensagem(ns) encontrada(s) em {eventCount} evento(s) recentes.</p>}
    {state === "ready" && items.length === 0 && <p>Nenhuma mensagem registrada na amostra desta organização. Isso não confirma que o webhook esteja recebendo mensagens; verifique os logs se já enviou um teste real.</p>}
    {state === "ready" && items.length>0 && <>
      <label>Pesquisar contato ou mensagem <input value={search} onChange={e=>setSearch(e.target.value)} /></label>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(240px,1fr))",gap:12}}>
        <aside style={{display:"grid",alignContent:"start",gap:6,maxHeight:560,overflowY:"auto"}}>{visible.map(([key,rows])=><button key={key} type="button" aria-pressed={selected?.[0]===key} onClick={()=>setContact(key)} style={{textAlign:"left"}}>{rows[0].name||rows[0].from||"Contato desconhecido"} · {rows.length} registro(s)<br/><small>{rows[0].body}</small></button>)}</aside>
        <div style={{display:"grid",gap:8,maxHeight:560,overflowY:"auto"}}>{selected?.[1].slice().sort((a,b)=>a.timestamp-b.timestamp).map(item=><article key={item.id} style={{padding:12,borderRadius:10,background:item.direction==="echo"?"#dcfce7":"#f1f5f9",color:"#172b40",marginLeft:item.direction==="echo"?24:0,marginRight:item.direction==="echo"?0:24}}><small>{fmt(item.timestamp)} · {item.direction==="echo"?"Enviada pelo app (eco)":"Recebida"}</small><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{item.body}</p><small>{item.processing_status||"Status não informado"}</small></article>)}</div>
      </div>{!visible.length&&<p>Nenhum resultado para a pesquisa.</p>}
      <small>Histórico parcial de webhooks; não inclui necessariamente todas as respostas enviadas pela API. Atendimento humano e envio não habilitados nesta tela.</small>
    </>}
  </section>;
}
