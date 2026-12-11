"use client";
import ConversationCenter from "../components/chatbot-conversation-center";
import { useEffect, useState, useRef } from "react";
import { metaOnboardingError } from "@/core/comercial/meta-onboarding-errors.mjs";
const initial = { assistant_name: "Assistente PLENIUM", welcome_message: "Olá! Como posso ajudar?", closing_message: "Obrigado pelo contato!", tone: "acolhedor", instructions: "", faq: [], active: false };
export default function ChatbotSettings({ canEdit, institutional = false }) {
  const contextHeaders = institutional ? { "X-Plenium-Context": "operation" } : {};
  const [showConversations,setShowConversations] = useState(false);
  const [form, setForm] = useState(initial);
  const [status, setStatus] = useState("Carregando configurações...");
  const [saving, setSaving] = useState(false);
  const [plan, setPlan] = useState(null);
  const [testMessage, setTestMessage] = useState("");
  const [publicPreview, setPublicPreview] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [testing, setTesting] = useState(false);
  const [whatsapp, setWhatsapp] = useState(null);
  const [whatsappStatus, setWhatsappStatus] = useState("Consultando conexão WhatsApp...");
  const [connecting, setConnecting] = useState(false);
  const [metaErrorCode, setMetaErrorCode] = useState("");
  async function loadWhatsapp() {
    try {
      const r = await fetch("/api/portal/chatbot/whatsapp-connection", { credentials: "same-origin", cache: "no-store", headers: contextHeaders });
      const data = await r.json();
      if (!r.ok) throw Error(data.message || "Falha ao consultar conexão.");
      setWhatsapp(data);
      setWhatsappStatus("Consulta concluída. Nenhum envio de WhatsApp foi ativado.");
    } catch (e) { setWhatsappStatus(e.message); }
  }
  async function prepareCoexistence() {
    setSdkSession(null);
    setConnecting(true);
    try {
      const r = await fetch("/api/integrations/meta/start", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: "coexistence" }) });
      const data = await r.json();
      if (!r.ok || data.status !== "controlled_test_ready" || !data.sdk) throw Error(data.message || "Autorização indisponível.");
      if (!window.FB) await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "https://connect.facebook.net/pt_BR/sdk.js";
        script.onload = resolve; script.onerror = () => reject(Error("Não foi possível carregar o SDK Meta."));
        document.head.appendChild(script);
      });
      if (!window.FB) throw Error("SDK Meta indisponível.");
      window.FB.init({ appId: data.sdk.appId, version: "v26.0", xfbml: false, cookie: false });
      setSdkSession(data.sdk);
      setWhatsappStatus("Preparado. Clique em Autorizar na Meta para abrir a janela.");
    } catch (e) { setWhatsappStatus(e.message); } finally { setConnecting(false); }
  }
  const [sdkSession, setSdkSession] = useState(null);
  const signupResult = useRef(null);
  const signupActive = useRef(false);
  function authorizeCoexistence() {
    const session = sdkSession;
    if (!session || !window.FB) return;
    signupResult.current = null; signupActive.current = true;
    setSdkSession(null); setConnecting(true);
    try {
      window.FB.login(function (response) {
        void (async () => {
        try {
          const code = response?.authResponse?.code;
          if (!code) throw Error(metaOnboardingError(response?.error?.error_subcode, response?.error?.code, response?.error_code) || "Autorização cancelada ou não concluída. Se a Meta exibiu um código, informe-o ao suporte PLENIUM.");
          for (let i = 0; i < 20 && !signupResult.current; i++) await new Promise(resolve => setTimeout(resolve, 250));
          const r = await fetch("/api/integrations/meta/callback", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ state: session.state, code, signup: signupResult.current }) });
          const message = await r.text();
          if (!r.ok) throw Error(message);
          await loadWhatsapp(); setWhatsappStatus(message);
        } catch (e) { setWhatsappStatus(e.message); } finally { signupActive.current = false; signupResult.current = null; setConnecting(false); }
        })();
      }, { config_id: session.configId, response_type: "code", override_default_response_type: true, extras: { setup: {}, version: "v4", featureType: "whatsapp_business_app_onboarding", sessionInfoVersion: "3" } });
    } catch (e) { setWhatsappStatus(e.message); setConnecting(false); }
  }
  async function connectWhatsapp(mode = "standard") {
    if (!window.confirm("Iniciar autorização Meta em ambiente controlado? Isso não ativa o envio automático de mensagens.")) return;
    if (mode === "coexistence") return prepareCoexistence();
    const popup = window.open("about:blank", "_blank", "popup,width=760,height=780");
    if (!popup) { setWhatsappStatus("Permita pop-ups para iniciar a autorização Meta."); return; }
    popup.opener = null;
    setConnecting(true);
    try {
      const r = await fetch("/api/integrations/meta/start", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode }) });
      const data = await r.json();
      if (!r.ok) throw Error(data.message || "Não foi possível preparar autorização.");
      if (data.status !== "controlled_test_ready" || typeof data.authorization_url !== "string") throw Error("Autorização externa desabilitada no servidor. Nenhuma conexão foi iniciada.");
      const url = new URL(data.authorization_url);
      if (url.protocol !== "https:" || url.hostname !== "www.facebook.com" || url.pathname !== "/v26.0/dialog/oauth") throw Error("Destino de autorização inesperado.");
      popup.location.replace(url.toString());
      setWhatsappStatus("Conclua a autorização na janela da Meta. O portal permanecerá aberto.");
      const timer = window.setInterval(() => {
        if (popup.closed) { window.clearInterval(timer); setConnecting(false); loadWhatsapp(); }
      }, 750);
    } catch (e) { popup.close(); setWhatsappStatus(e.message); setConnecting(false); }
  }
  useEffect(() => {
    function onMetaMessage(event) {
      if (!["https://www.facebook.com", "https://web.facebook.com"].includes(event.origin)) return;
      let payload;
      try { payload = typeof event.data === "string" ? JSON.parse(event.data) : event.data; } catch { return; }
      if (payload?.type !== "WA_EMBEDDED_SIGNUP") return;
      if (signupActive.current && ["FINISH", "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING"].includes(payload.event)) {
        const { waba_id, phone_number_id } = payload.data || {};
        if (/^\d{1,30}$/.test(String(waba_id)) && /^\d{1,30}$/.test(String(phone_number_id))) signupResult.current = { waba_id: String(waba_id), phone_number_id: String(phone_number_id) };
        return;
      }
      if (!["ERROR", "CANCEL"].includes(payload.event)) return;
      const message = metaOnboardingError(payload.data?.error_code, payload.data?.error_subcode, payload.data?.code);
      if (message) setWhatsappStatus(message);
    }
    if (institutional) return;
    window.addEventListener("message", onMetaMessage);
    return () => window.removeEventListener("message", onMetaMessage);
  }, [institutional]);
  useEffect(() => { loadWhatsapp(); }, []);
  async function testChatbot() { setTesting(true); setTestResult(null); try { const r = await fetch("/api/portal/chatbot/preview", { method: "POST", headers: { ...contextHeaders, "Content-Type": "application/json" }, body: JSON.stringify({ message: testMessage, public_preview: institutional && publicPreview }) }); const data = await r.json(); if (!r.ok) throw Error(data.message); setTestResult(data.reply + (institutional ? "\n\nOrigem: " + (data.ai_used ? "Gemini" : data.type === "fallback" ? "Resposta alternativa" : data.type || "Regras") + (data.ai_diagnostic ? "\nDiagnóstico IA: " + data.ai_diagnostic.code + (data.ai_diagnostic.http_status ? " (HTTP " + data.ai_diagnostic.http_status + ")" : "") + (data.ai_diagnostic.finish_reason ? " — " + data.ai_diagnostic.finish_reason : "") : "") : "")); } catch(e) { setTestResult(e.message); } finally { setTesting(false); } }
  useEffect(() => { fetch("/api/portal/chatbot", { cache: "no-store", headers: contextHeaders }).then(async r => { const data = await r.json(); if (!r.ok) throw Error(data.message); setPlan(data.plan || "NONE"); setForm({ ...initial, ...(data.config || {}) }); setStatus(data.plan === "NONE" ? (institutional ? "Produto institucional ainda não ativado. Ative o contrato no ambiente administrativo." : "Produto não contratado ou contrato inativo. Solicite a contratação à PLENIUM.") : (data.config ? "Configuração carregada." : "Nenhum chatbot configurado. Salve para criar.")); }).catch(e => { setPlan("ERROR"); setStatus(e.message); }); }, []);
  const update = (field, value) => setForm(old => ({ ...old, [field]: value }));
  async function save(e) { e.preventDefault(); setSaving(true); setStatus("Salvando..."); try { const r = await fetch("/api/portal/chatbot", { method: "PUT", headers: { ...contextHeaders, "Content-Type": "application/json" }, body: JSON.stringify(form) }); const data = await r.json(); if (!r.ok) throw Error(data.message); setForm({ ...initial, ...(data.config || {}) }); setStatus("Configuração salva no banco de dados."); } catch(e) { setStatus(e.message); } finally { setSaving(false); } }
  const field = (label, key, multiline=false) => <label style={{display:"grid",gap:7,marginBottom:16}}><strong>{label}</strong>{multiline ? <textarea disabled={!canEdit || !["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan)} rows={3} value={form[key] || ""} onChange={e => update(key,e.target.value)} style={{padding:12,borderRadius:8,border:"1px solid #cbd5e1"}} /> : <input disabled={!canEdit || !["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan)} value={form[key] || ""} onChange={e => update(key,e.target.value)} style={{padding:12,borderRadius:8,border:"1px solid #cbd5e1"}} />}</label>;
  return <section className="client-panel"><div className="panel-heading"><div><span className="eyebrow">PLENIUM CHATBOT ENGINE</span><h3>Meu Chatbot</h3></div><span className="tag">Configuração individual</span></div><p><strong>Plano contratado:</strong> {plan === "CHATBOT_AI" ? "Chatbot Standard" : plan === "CHATBOT_BASIC" ? "Chatbot Básico" : plan === "NONE" ? "Não contratado" : plan === "ERROR" ? "Indisponível" : "Verificando..."}. A IA generativa somente estará disponível no plano Standard após integração e definição da franquia.</p><p>{institutional ? "Personalize o atendimento institucional. O envio depende de contrato ativo, franquia e conexão habilitada." : "Personalize o atendimento desta organização. Esta etapa salva configurações; o envio de mensagens e o WhatsApp ainda dependem de integração e homologação."}</p><div style={{margin:"20px 0",padding:20,border:"1px solid #cbd5e1",borderRadius:12}}><h4>Conexão WhatsApp Business</h4><p>Consulte o vínculo desta organização. A autorização Meta não ativa automaticamente o número nem o envio de mensagens.</p><p role="status">{whatsappStatus}</p>{whatsapp?.connections?.length > 0 ? <ul>{whatsapp.connections.map((c,i)=><li key={i}><strong>{c.display_phone_number || "Número não informado"}</strong> — {c.connection_status || "Status indisponível"}</li>)}</ul> : whatsapp ? <p>Nenhuma conexão registrada para esta organização.</p> : null}<button type="button" className="ghost-button" onClick={loadWhatsapp}>Atualizar status</button>{!institutional && canEdit && ["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan) && <button type="button" className="ghost-button" disabled={connecting || whatsapp?.authorization_mode !== "controlled_test"} onClick={() => connectWhatsapp("standard")} style={{marginLeft:10}}>{connecting ? "Preparando..." : "Conectar número novo (teste controlado)"}</button>}{!institutional && canEdit && ["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan) && <button type="button" className="ghost-button" disabled={connecting || whatsapp?.authorization_mode !== "controlled_test"} onClick={() => connectWhatsapp("coexistence")} style={{marginLeft:10}}>Conectar WhatsApp Business existente (teste controlado)</button>}{!institutional && canEdit && ["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan) && <div style={{marginTop:12}}><label>Código de erro exibido pela Meta <input value={metaErrorCode} onChange={e=>setMetaErrorCode(e.target.value.replace(/[^0-9]/g, "").slice(0,7))} inputMode="numeric" placeholder="Ex.: 3441072" /></label>{metaErrorCode.length === 7 && <p role="status">{metaOnboardingError(metaErrorCode) || "Código não catalogado. Informe-o ao suporte PLENIUM."}</p>}</div>}{sdkSession && <button type="button" className="primary-button" disabled={connecting} onClick={authorizeCoexistence}>Autorizar na Meta</button>}{whatsapp?.authorization_mode !== "controlled_test" && <p><small>Pareamento externo ainda não liberado pela administração. O chatbot pode ser configurado e testado normalmente.</small></p>}</div>{!institutional&&["CHATBOT_BASIC","CHATBOT_AI"].includes(plan)&&<section><h4>Central de conversas</h4>
   <button type="button" className="ghost-button" onClick={()=>setShowConversations(value=>!value)}>{showConversations?"Fechar conversas":"Abrir conversas"}</button>
   {showConversations&&<ConversationCenter endpoint="/api/portal/chatbot/inbox"/>}</section>}<p role="status" className="client-feedback">{status}</p><form onSubmit={save}>{field("Nome do assistente", "assistant_name")}{field("Mensagem de boas-vindas", "welcome_message", true)}{field("Mensagem de encerramento", "closing_message", true)}<label style={{display:"grid",gap:7,marginBottom:16}}><strong>Tom do atendimento</strong><select disabled={!canEdit || !["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan)} value={form.tone} onChange={e => update("tone",e.target.value)} style={{padding:12,borderRadius:8}}><option value="acolhedor">Acolhedor</option><option value="profissional">Profissional</option><option value="descontraido">Descontraído</option></select></label>{field("Orientações específicas e regras da empresa", "instructions", true)}<h4>Perguntas frequentes</h4>{(form.faq || []).map((item,i) => <div key={i} style={{display:"grid",gap:8,marginBottom:16}}><input disabled={!canEdit || !["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan)} aria-label={`Pergunta ${i+1}`} placeholder="Pergunta" value={item.question} onChange={e => update("faq",form.faq.map((x,j)=>j===i?{...x,question:e.target.value}:x))}/><textarea disabled={!canEdit || !["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan)} aria-label={`Resposta ${i+1}`} placeholder="Resposta" value={item.answer} onChange={e => update("faq",form.faq.map((x,j)=>j===i?{...x,answer:e.target.value}:x))}/>{canEdit && ["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan) && <button type="button" className="ghost-button" onClick={()=>update("faq",form.faq.filter((_,j)=>j!==i))}>Excluir pergunta</button>}</div>)}{canEdit && ["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan) && <button type="button" className="ghost-button" onClick={()=>update("faq",[...(form.faq||[]),{question:"",answer:""}])}>+ Pergunta frequente</button>}<div style={{margin:"20px 0"}}><label><input type="checkbox" disabled={!canEdit || !["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan)} checked={!!form.active} onChange={e=>update("active",e.target.checked)}/> Configuração habilitada (não ativa WhatsApp automaticamente)</label></div>{canEdit && ["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan) && <button className="primary-button" disabled={saving}>{saving?"Salvando...":"Salvar configurações"}</button>}</form>{["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan) && <div style={{marginTop:24,padding:20,border:"1px solid #cbd5e1",borderRadius:12}}><h4>Testar {plan === "CHATBOT_AI" ? "Chatbot Standard" : "Chatbot Básico"}</h4><p>{institutional && plan === "CHATBOT_AI" ? "Simulação com configurações salvas. Perguntas sem resposta no catálogo ou FAQ podem consumir quota Gemini se autorizadas abaixo. Não envia WhatsApp." : "Simulação com configurações salvas. Não envia WhatsApp nem consome IA."}</p>{institutional && plan === "CHATBOT_AI" && <label style={{display:"block",marginBottom:12}}><input type="checkbox" checked={publicPreview} onChange={e=>setPublicPreview(e.target.checked)}/> Autorizo enviar esta pergunta pública ou fictícia ao Gemini gratuito. Não inclua dados pessoais ou confidenciais.</label>}<input aria-label="Mensagem de teste" value={testMessage} maxLength={1000} onChange={e=>{setTestMessage(e.target.value);setPublicPreview(false);}} placeholder="Digite uma pergunta" style={{padding:12,width:"100%",boxSizing:"border-box"}}/><button type="button" className="ghost-button" disabled={testing || !testMessage.trim()} onClick={testChatbot} style={{marginTop:12}}>{testing?"Testando...":"Testar resposta"}</button>{testResult !== null && <p role="status" style={{whiteSpace:"pre-wrap",marginTop:12}}><strong>Resposta:</strong> {testResult}</p>}</div>}</section>;
}
