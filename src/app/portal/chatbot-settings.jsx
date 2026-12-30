"use client";
import {mediaLabels,mediaReply} from "../../lib/chatbot/media-messages.mjs";
import { useEffect, useState, useRef } from "react";
import {menuReply,menuError,recommendedMenu} from "../../lib/chatbot/service-menu.mjs";
import { basicReply } from "../api/portal/chatbot/basic-engine";
import { metaOnboardingError } from "@/core/comercial/meta-onboarding-errors.mjs";
const labels={paused:"Automação pausada pelo cliente",detached:"Desvinculado do PLENIUM",ready:"Operacional",inactive:"Organização inativa",pending:"Autorização recebida. Aguardando validação administrativa",contract:"Contrato inativo",wallet:"Franquia ou ciclo pendente de regularização",empty:"Franquia esgotada. Solicite uma recarga",invalid:"Credencial inválida. Autorize o número novamente",suspended:"Temporariamente suspenso",rejected:"Solicitação recusada. Consulte a PLENIUM",reconnect:"Reconexão necessária. Autorize o número novamente",configuration:"Erro de configuração. Consulte a PLENIUM",production_disabled:"Conectado. Operação desabilitada",channel_disabled:"Conectado. Canal desabilitado",admission_disabled:"Conectado. Recebimento automático desabilitado"};
const initial = { assistant_name: "Assistente PLENIUM", welcome_message: "Olá! Como posso ajudar?", closing_message: "Obrigado pelo contato!", tone: "acolhedor", instructions: "", faq: [], active: false };
export default function ChatbotSettings({ canEdit, company, segment, institutional = false, onCloseWhatsApp, connectionVersion=0 }) {
  const contextHeaders = institutional ? { "X-Plenium-Context": "operation" } : {};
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
  const [checking,setChecking]=useState(false);
  const [checkedAt,setCheckedAt]=useState("");
  const requestNumber=useRef(0);
  async function loadWhatsapp() {
    const number=++requestNumber.current;
    setChecking(true);setWhatsappStatus("Consultando conexão…");
    try {
      const r = await fetch("/api/portal/chatbot/whatsapp-connection", { credentials: "same-origin", cache: "no-store", headers: contextHeaders, signal:AbortSignal.timeout(12000) });
      const data = await r.json();
      if (!r.ok) throw Error(data.message || "Falha ao consultar conexão.");
      if(number!==requestNumber.current)return;
      setWhatsapp(data);
      setCheckedAt(new Date().toLocaleTimeString("pt-BR"));
      setWhatsappStatus(data.sending_enabled?"Atendimento automático habilitado.":data.connections.length?"Consulte a situação de cada número.":"Não conectado.");
    } catch (e) {
      if(number===requestNumber.current){setWhatsapp(null);setCheckedAt("");setWhatsappStatus(e.name==="TimeoutError"?"Consulta demorou demais. Tente novamente.":e.message);}
    } finally { if(number===requestNumber.current)setChecking(false); }
  }
  async function prepareCoexistence(mode) {
    if(sdkSession)cancelSignup(sdkSession.state);
    setSdkSession(null);
    setConnecting(true);
    try {
      const r = await fetch("/api/integrations/meta/start", { signal:AbortSignal.timeout(15000), method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode }) });
      const data = await r.json();
      if (!r.ok || !["ready","controlled_test_ready"].includes(data.status) || !data.sdk) throw Error(data.message || "Autorização indisponível.");
      if (!window.FB) await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "https://connect.facebook.net/pt_BR/sdk.js";
        const timer=setTimeout(()=>{script.remove();reject(Error("A Meta não carregou. Confira a rede e os bloqueadores do navegador."))},15000);
        script.onload=()=>{clearTimeout(timer);resolve()};
        script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error("Não foi possível carregar o SDK Meta."))};
        document.head.appendChild(script);
      });
      if (!window.FB) throw Error("SDK Meta indisponível.");
      window.FB.init({ appId: data.sdk.appId, version: "v26.0", xfbml: false, cookie: false });
      setSdkSession({...data.sdk,mode});
      setWhatsappStatus("Clique em Autorizar na Meta para abrir a janela. A autorização expira em dez minutos.");
    } catch (e) { setWhatsappStatus(e.message); } finally { setConnecting(false); }
  }
  const [sdkSession, setSdkSession] = useState(null);
  useEffect(()=>{
    if(!sdkSession)return;
    const timer=setTimeout(()=>{setSdkSession(null);setWhatsappStatus("Autorização expirada. Reinicie a conexão.")},600000);
    return ()=>clearTimeout(timer);
  },[sdkSession]);
  const signupResult = useRef(null);
  const signupActive = useRef(false);
  function cancelSignup(state){
    if(!state)return;
    void fetch("/api/integrations/meta/callback",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({state,cancel:true})}).catch(()=>{});
  }
  function authorizeCoexistence() {
    const session = sdkSession;
    if (!session || !window.FB) return;
    signupResult.current = null; signupActive.current = session.state;
    setSdkSession(null); setConnecting(true);
    try {
      const timeout=window.setTimeout(()=>{if(signupActive.current===session.state){signupActive.current=false;setConnecting(false);setWhatsappStatus("Autorização expirada. Reinicie a conexão.");}},600000);
      setWhatsappStatus("Aguardando autorização na janela da Meta.");
      window.FB.login(function (response) {
        clearTimeout(timeout);
        if(signupActive.current!==session.state)return;
        void (async () => {
        try {
          const code = response?.authResponse?.code;
          if (!code) cancelSignup(session.state);
          if (!code) throw Error(metaOnboardingError(response?.error?.error_subcode, response?.error?.code, response?.error_code) || "Autorização cancelada ou não concluída. Se a Meta exibiu um código, informe-o ao suporte PLENIUM.");
          for (let i = 0; i < 20 && !signupResult.current; i++) await new Promise(resolve => setTimeout(resolve, 250));
          if(signupActive.current!==session.state)return;
          if(!signupResult.current){cancelSignup(session.state);throw Error("A Meta não confirmou o número. Reinicie a autorização.");}
          const r = await fetch("/api/integrations/meta/callback", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ state: session.state, code, signup: signupResult.current }) });
          const message = await r.text();
          if (!r.ok) throw Error(message);
          await loadWhatsapp(); setWhatsappStatus(message);
        } catch (e) { setWhatsappStatus(e.message); } finally { if(signupActive.current===session.state){signupActive.current = false; signupResult.current = null; setConnecting(false);} }
        })();
      }, { config_id: session.configId, response_type: "code", override_default_response_type: true, extras: { setup: {}, version: "v4", ...(session.mode==="coexistence"?{featureType:"whatsapp_business_app_onboarding"}:{}), sessionInfoVersion: "3" } });
    } catch (e) { signupActive.current=false;setWhatsappStatus(e.message); setConnecting(false); }
  }
  async function connectWhatsapp(mode = "standard") {
    if(checking||connecting||!canEdit||institutional)return;
    if(!whatsapp?.available?.[mode]||!["commercial","controlled_test"].includes(whatsapp.authorization_mode))return;
    setWhatsappStatus("Preparando autorização na Meta…");
    if (mode === "coexistence"||whatsapp?.authorization_mode==="commercial") return prepareCoexistence(mode);
    const popup = window.open("about:blank", "_blank", "popup,width=760,height=780");
    if (!popup) { setWhatsappStatus("Permita pop-ups para iniciar a autorização Meta."); return; }
    popup.opener = null;
    setConnecting(true);
    try {
      const r = await fetch("/api/integrations/meta/start", { signal:AbortSignal.timeout(15000), method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode }) });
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
      if(signupActive.current){
        cancelSignup(signupActive.current);signupActive.current=false;signupResult.current=null;setConnecting(false);
        setWhatsappStatus(message||"Autorização cancelada ou interrompida. Tente novamente.");
      }
    }
    if (institutional) return;
    window.addEventListener("message", onMetaMessage);
    return () => window.removeEventListener("message", onMetaMessage);
  }, [institutional]);
  useEffect(() => { loadWhatsapp(); }, [connectionVersion]);
  useEffect(()=>{
    if(!whatsapp?.connections?.some(c=>c.state==="pending"))return;
    const timer=setInterval(()=>{if(!document.hidden&&!connecting&&!sdkSession)loadWhatsapp()},30000);
    return ()=>clearInterval(timer);
  },[whatsapp,connecting,sdkSession]);
  async function testChatbot() { setTesting(true); setTestResult(null); try { const r = await fetch("/api/portal/chatbot/preview", { method: "POST", headers: { ...contextHeaders, "Content-Type": "application/json" }, body: JSON.stringify({ message: testMessage, public_preview: institutional && publicPreview }) }); const data = await r.json(); if (!r.ok) throw Error(data.message); setTestResult(data.reply + (institutional ? "\n\nOrigem: " + (data.ai_used ? "Gemini" : data.type === "fallback" ? "Resposta alternativa" : data.type || "Regras") + (data.ai_diagnostic ? "\nDiagnóstico IA: " + data.ai_diagnostic.code + (data.ai_diagnostic.http_status ? " (HTTP " + data.ai_diagnostic.http_status + ")" : "") + (data.ai_diagnostic.finish_reason ? " — " + data.ai_diagnostic.finish_reason : "") : "") : "")); } catch(e) { setTestResult(e.message); } finally { setTesting(false); } }
  useEffect(() => { fetch("/api/portal/chatbot", { cache: "no-store", headers: contextHeaders }).then(async r => { const data = await r.json(); if (!r.ok) throw Error(data.message); setPlan(data.plan || "NONE"); setForm({ ...initial, ...(data.config || {}) }); setStatus(data.plan === "NONE" ? (institutional ? "Produto institucional ainda não ativado. Ative o contrato no ambiente administrativo." : "Produto não contratado ou contrato inativo. Solicite a contratação à PLENIUM.") : (data.config ? "Configuração carregada." : "Nenhum chatbot configurado. Salve para criar.")); }).catch(e => { setPlan("ERROR"); setStatus(e.message); }); }, []);
  const update = (field, value) => setForm(old => ({ ...old, [field]: value }));
  async function save(e) { e.preventDefault(); setSaving(true); setStatus("Salvando..."); try { const r = await fetch("/api/portal/chatbot", { method: "PUT", headers: { ...contextHeaders, "Content-Type": "application/json" }, body: JSON.stringify(form) }); const data = await r.json(); if (!r.ok) throw Error(data.message); setForm({ ...initial, ...(data.config || {}) }); setStatus("Configuração salva."); return {...initial,...data.config}; } catch(e) { setStatus(e.message); } finally { setSaving(false); } }
  const field = (label, key, multiline=false) => <label style={{display:"grid",gap:7,marginBottom:16}}><strong>{label}</strong>{multiline ? <textarea disabled={!canEdit || !["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan)} rows={3} value={form[key] || ""} onChange={e => update(key,e.target.value)} style={{padding:12,borderRadius:8,border:"1px solid #cbd5e1"}} /> : <input disabled={!canEdit || !["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan)} value={form[key] || ""} onChange={e => update(key,e.target.value)} style={{padding:12,borderRadius:8,border:"1px solid #cbd5e1"}} />}</label>;
  const dialog=useRef(null);
  const registration=Boolean(onCloseWhatsApp)&&canEdit&&!institutional;
  useEffect(()=>{
    if(registration&&dialog.current&&!dialog.current.open)dialog.current.showModal();
  },[registration]);
  const connectionPanel=(<div style={{margin:"20px 0",padding:20,border:"1px solid #cbd5e1",borderRadius:12}}><h4>Conexão WhatsApp Business</h4><p>Consulte o vínculo desta organização. A autorização Meta não ativa automaticamente o número nem o envio de mensagens.</p><p role="status">{whatsappStatus}</p>{registration&&whatsapp?.manage?<ChannelManager data={whatsapp} reload={loadWhatsapp} disabled={checking||connecting}/>:whatsapp?.connections?.length > 0 ? <ul>{whatsapp.connections.map((c,i)=><li key={i}><strong>{c.display_phone_number || "Número não informado"}</strong> — {labels[c.state] || "Situação indisponível"}</li>)}</ul> : whatsapp ? <p>Nenhuma conexão registrada para esta organização.</p> : null}
  <div style={{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap"}}>
    <button type="button" className="ghost-button" disabled={checking||connecting} onClick={loadWhatsapp}>{checking?"Consultando…":"Atualizar status"}</button>
    {checkedAt&&<small>Última consulta às {checkedAt}</small>}
  </div>
  {!institutional&&canEdit&&["CHATBOT_BASIC","CHATBOT_AI"].includes(plan)&&whatsapp&&(
    <div style={{marginTop:16}}>
      {whatsapp.authorization_mode==="disabled"?
        <p role="status">Autorização da Meta desabilitada neste ambiente. Solicite a liberação à administração PLENIUM e clique em Atualizar status.</p>
        :!whatsapp.available?<p role="alert">Versão do servidor incompatível. Atualize a implantação do Portal.</p>:
        <>
          {whatsapp.authorization_mode==="controlled_test"&&<p>Ambiente de teste controlado</p>}
          <div style={{display:"flex",flexWrap:"wrap",gap:10}}>
            {Object.entries({standard:"Conectar número novo",coexistence:"Conectar WhatsApp Business existente"}).map(([mode,title])=>
              whatsapp.available[mode]?<button type="button" key={mode} className="ghost-button" disabled={connecting||checking} onClick={()=>connectWhatsapp(mode)}>{title}</button>
                :<small key={mode}>{title} — configuração incompleta. Consulte a administração.</small>)}
          </div>
          {sdkSession&&<button type="button" className="primary-button" style={{marginTop:12}} disabled={connecting||checking||!whatsapp.available[sdkSession.mode]} onClick={authorizeCoexistence}>Autorizar na Meta</button>}
        </>}
      <details style={{marginTop:14}}><summary>Ajuda com códigos da Meta</summary>
        <label>Código de erro <input value={metaErrorCode} onChange={e=>setMetaErrorCode(e.target.value.replace(/[^0-9]/g,"").slice(0,7))} inputMode="numeric" /></label>
        {metaErrorCode.length===7&&<p role="status">{metaOnboardingError(metaErrorCode)||"Código não catalogado. Informe-o ao suporte PLENIUM."}</p>}
      </details>
    </div>)}
</div>);
  if(registration)return <dialog ref={dialog} className="waRegistration" aria-labelledby="waTitle"
    onCancel={e=>{if(connecting)e.preventDefault()}} onClose={onCloseWhatsApp}>
    <style>{`.waRegistration{width:min(700px,94vw);max-height:90dvh;padding:0;border:0;border-radius:18px;color:#18334a;box-shadow:0 16px 56px #1234;overflow:auto;margin:auto}.waRegistration::backdrop{background:#10233999}.waRegistration .waHead{position:sticky;top:0;background:white;border-bottom:1px solid #dde5ec;padding:18px 22px;display:flex;align-items:center;justify-content:space-between;gap:12px}.waRegistration h2{font-size:21px;margin:4px 0}.waRegistration h4{margin:0}.waRegistration button{white-space:normal;min-height:42px;padding:10px 14px;border-radius:9px;cursor:pointer}.waRegistration button:disabled{opacity:.65;cursor:wait}.waRegistration .waBody{padding:0 20px;overflow-wrap:anywhere}.waRegistration small{color:#52697b}`}</style>
    <div className="waHead"><div><small>Cadastro de número</small><h2 id="waTitle">Configurar WhatsApp</h2></div>
    <button type="button" className="ghost-button" disabled={connecting} onClick={()=>dialog.current.close()}>Fechar</button></div>
    <div className="waBody">
    {connecting&&<p role="status">Conclua ou cancele a autorização na janela da Meta.</p>}
    {["CHATBOT_BASIC","CHATBOT_AI"].includes(plan)?connectionPanel:<p role="status">{status}</p>}
    </div>
  </dialog>;
  const guided=!institutional&&canEdit&&["CHATBOT_BASIC","CHATBOT_AI"].includes(plan);
  return <section className="client-panel"><div className="panel-heading"><div><span className="eyebrow">PLENIUM CHATBOT</span><h3>Meu Chatbot</h3></div><span className="tag">Configuração da empresa</span></div><p><strong>Plano contratado:</strong> {plan === "CHATBOT_AI" ? "Chatbot Standard" : plan === "CHATBOT_BASIC" ? "Chatbot Básico" : plan === "NONE" ? "Não contratado" : plan === "ERROR" ? "Indisponível" : "Verificando..."}.</p><p>{institutional ? "Personalize o atendimento institucional. O envio depende de contrato ativo, franquia e conexão habilitada." : "Revise as mensagens, teste as respostas e salve quando estiver pronto."}</p>{guided&&<p><strong>WhatsApp · </strong>{whatsappStatus}</p>}{guided&&<GuidedService {...{form,setForm,save,saving,company,segment,status}} connected={whatsapp?.sending_enabled}/>}
{institutional&&<details open={institutional||undefined}><summary style={{cursor:"pointer",fontWeight:700}}>Conexão do WhatsApp · {whatsappStatus}</summary>{connectionPanel}</details>}{!guided&&<><p role="status" className="client-feedback">{status}</p><form onSubmit={save}>{field("Nome do assistente", "assistant_name")}{field("Mensagem de boas-vindas", "welcome_message", true)}{field("Mensagem de encerramento", "closing_message", true)}<label style={{display:"grid",gap:7,marginBottom:16}}><strong>Tom do atendimento</strong><select disabled={!canEdit || !["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan)} value={form.tone} onChange={e => update("tone",e.target.value)} style={{padding:12,borderRadius:8}}><option value="acolhedor">Acolhedor</option><option value="profissional">Profissional</option><option value="descontraido">Descontraído</option></select></label>{field("Orientações específicas e regras da empresa", "instructions", true)}<h4>Perguntas frequentes</h4>{(form.faq || []).map((item,i) => <div key={i} style={{display:"grid",gap:8,marginBottom:16}}><input disabled={!canEdit || !["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan)} aria-label={`Pergunta ${i+1}`} placeholder="Pergunta" value={item.question} onChange={e => update("faq",form.faq.map((x,j)=>j===i?{...x,question:e.target.value}:x))}/><textarea disabled={!canEdit || !["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan)} aria-label={`Resposta ${i+1}`} placeholder="Resposta" value={item.answer} onChange={e => update("faq",form.faq.map((x,j)=>j===i?{...x,answer:e.target.value}:x))}/>{canEdit && ["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan) && <button type="button" className="ghost-button" onClick={()=>update("faq",form.faq.filter((_,j)=>j!==i))}>Excluir pergunta</button>}</div>)}{canEdit && ["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan) && <button type="button" className="ghost-button" onClick={()=>update("faq",[...(form.faq||[]),{question:"",answer:""}])}>+ Pergunta frequente</button>}<div style={{margin:"20px 0"}}><label><input type="checkbox" disabled={!canEdit || !["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan)} checked={!!form.active} onChange={e=>update("active",e.target.checked)}/> Configuração habilitada (não ativa WhatsApp automaticamente)</label></div>{canEdit && ["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan) && <button className="primary-button" disabled={saving}>{saving?"Salvando...":"Salvar configurações"}</button>}</form></>}{!guided && ["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan) && <div style={{marginTop:24,padding:20,border:"1px solid #cbd5e1",borderRadius:12}}><h4>Testar configuração salva · {plan === "CHATBOT_AI" ? "Chatbot Standard" : "Chatbot Básico"}</h4><p>{institutional && plan === "CHATBOT_AI" ? "Simulação com configurações salvas. Perguntas sem resposta no catálogo ou FAQ podem consumir quota Gemini se autorizadas abaixo. Não envia WhatsApp." : "Simulação com configurações salvas. Não envia WhatsApp nem consome IA."}</p>{institutional && plan === "CHATBOT_AI" && <label style={{display:"block",marginBottom:12}}><input type="checkbox" checked={publicPreview} onChange={e=>setPublicPreview(e.target.checked)}/> Autorizo enviar esta pergunta pública ou fictícia ao Gemini gratuito. Não inclua dados pessoais ou confidenciais.</label>}<input aria-label="Mensagem de teste" value={testMessage} maxLength={1000} onChange={e=>{setTestMessage(e.target.value);setPublicPreview(false);}} placeholder="Digite uma pergunta" style={{padding:12,width:"100%",boxSizing:"border-box"}}/><button type="button" className="ghost-button" disabled={testing || !testMessage.trim()} onClick={testChatbot} style={{marginTop:12}}>{testing?"Testando...":"Testar resposta"}</button>{testResult !== null && <p role="status" style={{whiteSpace:"pre-wrap",marginTop:12}}><strong>Resposta:</strong> {testResult}</p>}</div>}</section>;
}

function GuidedService({form,setForm,save,saving,company,segment,connected,status}){
 const [step,go]=useState(0),[question,ask]=useState('Olá'),[undo,remember]=useState(null);
 const [saved,baseline]=useState(form);
 const faq=form.faq||[];
 const dirty=JSON.stringify(form)!==JSON.stringify(saved);
 const change=(key,value)=>setForm(old=>({...old,[key]:value}));
 const topic=({HOTELARIA:'sua hospedagem',RESERVAS:'sua reserva',RESTAURANTE:'seu pedido',SAUDE:'seu atendimento',EDUCACAO:'sua dúvida sobre a escola',PET:'o atendimento do seu pet',IMOBILIARIO:'sua busca por um imóvel',VAREJO:'sua compra',ECOMMERCE:'seu pedido',JURIDICO:'seu atendimento',PROFISSAO:'seu agendamento'})[segment];
 const brand=company?' Você entrou em contato com '+(/^pousada\s/i.test(company)?'a ':/^hotel\s/i.test(company)?'o ':'')+company+'.':'';
 const name=form.assistant_name?.trim();
 const intro=name&&name!==initial.assistant_name?' Aqui é '+name+', assistente virtual.':'';
 const hello={acolhedor:'Olá! Que bom receber você.',profissional:'Olá. Agradecemos seu contato.',descontraido:'Oi! Tudo bem? 😊'}[form.tone]||'Olá!';
 const suggestion={welcome_message:hello+brand+intro+(topic?' Como podemos ajudar com '+topic+'?':' Como podemos ajudar?'),closing_message:form.tone==='profissional'?'Agradecemos seu contato. Permanecemos à disposição.':'Obrigado pelo contato! Até a próxima.'};
 const incomplete=faq.some(x=>!x.question?.trim()||!x.answer?.trim());
 const menu=form.service_menu||[];
 const problem=menuError(menu);
 const menuAnswer=menuReply({...form,active:true},question);
 const answer=menuAnswer||basicReply({...form,active:true},question);
 const editFAQ=(i,key,value)=>change('faq',faq.map((x,j)=>i===j?{...x,[key]:value}:x));
 const steps=['Apresentação','Mensagens','Menu','Testar e salvar'];
 const input=(key,label,max,rows)=> <label>{label}{rows?<textarea rows={rows} maxLength={max} value={form[key]||''} onChange={e=>change(key,e.target.value)}/>:<input maxLength={max} value={form[key]||''} onChange={e=>change(key,e.target.value)}/>}</label>;
 return <section className="guide115">
 <style>{`
 .guide115{color:#19334c;line-height:1.5;overflow-wrap:anywhere}
 .guide115 fieldset{border:0;margin:0;padding:0;min-width:0}
 .guide115 .row115{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:14px 0}
 .guide115 button{background:white;color:#23415a;border:1px solid #bdcdd8;border-radius:10px;padding:10px 15px;font:inherit;font-weight:600;cursor:pointer;min-height:44px}
 .guide115 button[aria-current=step],.guide115 .next115{background:#144d52;color:white;border-color:#144d52}
 .guide115 button:disabled{opacity:.55;cursor:default}
 .guide115 label{display:grid;gap:5px;font-weight:600;margin:12px 0}
 .guide115 input:not([type=checkbox]),.guide115 textarea,.guide115 select{font:inherit;font-weight:400;width:100%;border:1px solid #b6c8d4;border-radius:9px;background:white;padding:10px;box-sizing:border-box;min-width:0;color:#17324a}
 .guide115 .layout115{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:22px;align-items:start}
 .guide115 aside,.guide115 details,.guide115 article{border-radius:14px;padding:16px;background:#f2f6fa;margin:12px 0}
 .guide115 aside{background:#e8f2ef}
 .guide115 summary{cursor:pointer;font-weight:bold}
 .guide115 .bubble115{white-space:pre-wrap;background:white;padding:12px;border-radius:4px 14px 14px;margin:10px 12% 10px 0}
 .guide115 .mine115{background:#c8ebd6;margin:10px 0 10px 12%;border-radius:14px 4px 14px 14px}
 @media(max-width:850px){.guide115 .layout115{grid-template-columns:minmax(0,1fr);gap:4px}.guide115 button{font-size:14px;padding:9px}}
 `}</style>
 <fieldset disabled={saving}>
 <nav className="row115" aria-label="Configurar atendimento">{steps.map((s,i)=><button type="button" key={s} aria-current={step===i?'step':undefined} onClick={()=>go(i)}>{i+1}. {s}</button>)}</nav>
 <div className="layout115"><div>
 {step===0&&<>
 <h3>Como você quer receber seus clientes?</h3>
 <p>Esta configuração vale para toda a empresa. Você pode manter seus textos ou usar a sugestão abaixo.</p>
 {input('assistant_name','Nome do assistente',120)}
 <label>Tom do atendimento<select value={form.tone} onChange={e=>change('tone',e.target.value)}><option value="acolhedor">Acolhedor</option><option value="profissional">Profissional</option><option value="descontraido">Descontraído</option></select></label>
 <article><strong>Atendimento recomendado</strong><p>{suggestion.welcome_message}</p><p>{suggestion.closing_message}</p>
 <small>Substitui apenas as boas-vindas e a despedida no rascunho.</small>
 <div className="row115"><button className="next115" onClick={()=>{remember({welcome_message:form.welcome_message,closing_message:form.closing_message});setForm({...form,...suggestion});go(1)}}>Usar sugestão</button></div></article>
 <button onClick={()=>go(1)}>Personalizar minhas mensagens</button></>}
 {step===1&&<>
 {undo&&<button onClick={()=>{setForm({...form,...undo});remember(null)}}>Desfazer sugestão</button>}
 {input('welcome_message','Boas-vindas',1500,4)}
 {input('closing_message','Despedida',1500,2)}
 <details><summary>Respostas para mídias recebidas</summary><p>Personalize as orientações automáticas. Campo vazio utiliza o texto padrão. Salve na última etapa.</p>
 {Object.entries(mediaLabels).map(([key,label])=><label key={key}>Mensagem de {label}<textarea rows={3} maxLength={1500} placeholder={mediaReply(key)} value={form.media_messages?.[key]||''} onChange={e=>setForm(old=>({...old,media_messages:{...old.media_messages,[key]:e.target.value}}))}/></label>)}
 </details>
 <details><summary>Perguntas frequentes ({faq.length}/50)</summary>
 {faq.map((x,i)=><div key={i}><label>Pergunta {i+1}<input value={x.question} maxLength={250} onChange={e=>editFAQ(i,'question',e.target.value)}/></label>
 <label>Resposta<textarea value={x.answer} maxLength={1500} onChange={e=>editFAQ(i,'answer',e.target.value)}/></label>
 <button onClick={()=>change('faq',faq.filter((_,j)=>i!==j))}>Remover pergunta {i+1}</button></div>)}
 <button disabled={faq.length>=50} onClick={()=>change('faq',[...faq,{question:'',answer:''}])}>Adicionar pergunta</button></details>
 <details><summary>Orientações adicionais</summary>{input('instructions','Regras da empresa',8000,5)}</details>
 <button className="next115" onClick={()=>go(2)}>Organizar menu</button></>}
 {step===2&&<><MenuEditor items={menu} segment={segment} replace={v=>change('service_menu',v)}/>
 <button className="next115" onClick={()=>{ask('menu');go(3)}}>Testar atendimento</button></>}
 {step===3&&<>
 <h3>Simule uma conversa</h3>
 <p>Teste local das mensagens e perguntas frequentes, sem IA, envio pelo WhatsApp ou consumo de franquia.</p>
 <label>Mensagem do cliente<input value={question} maxLength={1000} onChange={e=>ask(e.target.value)}/></label>
 <div className="row115">{['Olá','Obrigado',...(menu.length?['Menu',...menu.filter(x=>x.enabled).flatMap((x,i)=>[String(i+1),...(x.children||[]).filter(c=>c.enabled).map((c,j)=>(i+1)+'.'+(j+1))])]:[]),...faq.map(x=>x.question).filter(Boolean)].map((q,i)=><button key={i} onClick={()=>ask(q)}>{q}</button>)}</div>
 </>}
 </div>
 <aside><strong>{name||initial.assistant_name}</strong> · {step===3?'Simulação':'Prévia das mensagens'}
 {step===3?<><p className="bubble115 mine115">{question||'…'}</p><p className="bubble115" role="status">{menuAnswer?.subject?'Simulação de encaminhamento à equipe · '+menuAnswer.subject:answer.reply}</p></>:step===2?<p className="bubble115">{menuReply({...form,active:true},'menu')?.reply||'Adicione opções para visualizar o menu.'}</p>:<><p className="bubble115">{form.welcome_message}</p><small>Ao encerrar</small><p className="bubble115">{form.closing_message}</p></>}
 {step!==3&&<button onClick={()=>{ask("Olá");go(3)}}>Testar agora</button>}</aside></div>
 {problem&&<p role="alert">{problem} Confira a etapa Menu.</p>}
 {incomplete&&<p role="alert">Complete ou remova as perguntas sem resposta na etapa Mensagens.</p>}
 {!form.welcome_message?.trim()&&<p role="alert">Preencha as boas-vindas em Mensagens.</p>}
 {step===3&&<><label style={{display:'flex',alignItems:'center'}}><input type="checkbox" checked={!!form.active} onChange={e=>change('active',e.target.checked)}/>Habilitar atendimento automático</label>
 <p>{connected?'WhatsApp habilitado para envio.':'Confira a conexão na aba Configurar WhatsApp. Salvar por si só não conecta o número.'}</p>
 <div className="row115"><button onClick={()=>go(1)}>Voltar às mensagens</button>
 <button className="next115" disabled={!!problem||incomplete||!form.welcome_message?.trim()} onClick={async e=>{const result=await save(e);if(result){baseline(result);remember(null)}}}>{saving?'Salvando…':'Salvar configurações'}</button></div></>}
 {dirty&&<div className="row115">Alterações ainda não salvas<button onClick={()=>{setForm(saved);remember(null);go(0)}}>Restaurar última configuração</button></div>}
 <p role="status">{status}</p>
 </fieldset></section>
}

const actions115={catalog:'Catálogo do WhatsApp',text:'Mostrar mensagem',link:'Enviar link',human:'Encaminhar à equipe',group:'Abrir submenu'};
function MenuEditor({items,replace,segment}){
 const [parent,enter]=useState(null),[draft,edit]=useState(null),[error,fail]=useState('');
 const dialog=useRef(null);
 useEffect(()=>{if(draft&&!dialog.current.open)dialog.current.showModal()},[draft]);
 const sub=parent!==null;
 const rows=sub?items[parent].children:items;
 const apply=next=>replace(sub?items.map((x,i)=>i===parent?{...x,children:next}:x):next);
 const move=(i,d)=>{const copy=[...rows];copy.splice(i+d,0,...copy.splice(i,1));apply(copy)};
 function open(index){
  fail('');
  const row=rows[index]||{label:'',enabled:true,type:'text',value:''};
  edit({index,...row,type:row.catalog?'catalog':row.type,lines:(row.phrases||[]).join('\n')});
 }
 function commit(){
  const {index,label,type,value,enabled,children}=draft;
  if(rows[index]?.type==='group'&&type!=='group'&&children?.length&&!confirm('Remover as opções deste submenu?'))return;
  const phrases=(draft.lines||'').split('\n').map(f=>f.trim()).filter(Boolean);
  const item={label:label.trim(),enabled,phrases,type:type==='catalog'?'link':type,...(type==='catalog'?{catalog:true,intro:draft.intro||''}:{}),...(type==='group'?{children:children||[]}:type==='human'?{}:{value:value?.trim()})};
  const next=rows.slice();next[index]=item;
  const tree=sub?items.map((x,i)=>i===parent?{...x,children:next}:x):next;
  const problem=menuError(tree.map(x=>x.type==='group'&&!x.children.length?{...x,enabled:false}:x));
  if(problem)return fail(problem);
  apply(next);edit(null);
  if(type==='group')enter(index);
 }
 let number=0;
 return <>
 <h3>{sub?items[parent].label:'Menu de atendimento'}</h3>
 {sub?<button onClick={()=>enter(null)}>← Menu principal</button>:<>
 <p>O cliente digita o número da opção. Digitar 0 retorna ao início. Sem opções ativas, o atendimento segue pelas mensagens habituais.</p>
 <button onClick={()=>{if(!items.length||confirm('Substituir o menu no rascunho pelo modelo recomendado?'))replace(recommendedMenu(segment))}}>{items.length?'Restaurar modelo recomendado':'Usar modelo recomendado'}</button>
 <p><small>O modelo encaminha solicitações à equipe. Para abrir uma página de reservas, escolha “Enviar link” e cole o endereço público.</small></p></>}
 {rows.map((x,i)=><article key={i}>
 <strong>{x.enabled?(sub?items.slice(0,parent+1).filter(v=>v.enabled).length+'.':'')+(++number)+' · ':'Desativada · '}{x.label}</strong>
 <div>{actions115[x.catalog?'catalog':x.type]} {x.type==='group'?'('+x.children.length+')':''}</div>
 {x.phrases?.length>0&&<p>Reconhece também · {x.phrases.join(' · ')}</p>}
 {x.value&&<small>{x.value}</small>}
 <div className="row115">
 {x.type==='group'&&<button onClick={()=>enter(i)}>Opções</button>}
 <button onClick={()=>open(i)}>Editar</button>
 <button aria-label={'Subir '+x.label} disabled={!i} onClick={()=>move(i,-1)}>↑</button>
 <button aria-label={'Descer '+x.label} disabled={i===rows.length-1} onClick={()=>move(i,1)}>↓</button>
 <button onClick={()=>apply(rows.map((v,j)=>j===i?{...v,enabled:!v.enabled}:v))}>{x.enabled?'Desativar':'Ativar'}</button>
 <button onClick={()=>{if(confirm('Excluir “'+x.label+'”'+(x.type==='group'?' e suas opções':'')+' do rascunho?'))apply(rows.filter((_,j)=>i!==j))}}>Excluir</button>
 </div></article>)}
 <div className="row115"><button disabled={rows.length>=9} onClick={()=>open(rows.length)}>+ Adicionar opção</button><button disabled={rows.length>=9} onClick={()=>{fail('');edit({index:rows.length,type:'catalog',enabled:true,label:'Catálogo do WhatsApp',value:'',intro:'Confira nosso catálogo de produtos e serviços.',lines:'Catálogo\nQuero ver os produtos'})}}>+ Catálogo do WhatsApp</button><small>{rows.length} de 9</small></div>
 {draft&&<dialog ref={dialog} aria-label="Opção de atendimento" onCancel={()=>edit(null)} style={{width:'min(440px,90vw)',maxWidth:'90vw',boxSizing:'border-box',border:0,borderRadius:16,padding:22,color:'#19334c'}}>
 <h3>{draft.index===rows.length?'Nova opção':'Editar opção'}</h3>
 <label>Título da opção<input autoFocus maxLength={60} value={draft.label} onChange={e=>edit({...draft,label:e.target.value})}/></label>
 <label>O que deve acontecer?<select value={draft.type} onChange={e=>edit({...draft,type:e.target.value})}>{Object.entries(actions115).filter(([k])=>!sub||k!=='group').map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>
 <label>Como o cliente pode pedir?<textarea rows={4} placeholder="Uma frase ou palavra-chave por linha" value={draft.lines||''} onChange={e=>edit({...draft,lines:e.target.value})}/></label>
 <small>Até 20 frases. A comparação ignora acentos e maiúsculas. Apague uma linha para remover a frase.</small>
 <button type="button" disabled={!draft.label.trim()} onClick={()=>{
 const suggestions=draft.type==='catalog'?['Catálogo','Ver produtos','Quero ver o catálogo']:/disponibilidade/i.test(draft.label)?['Tem vaga?','Qual a disponibilidade?','Tem quarto disponível?','Quero fazer uma reserva']:['Quero '+draft.label,'Gostaria de '+draft.label];
 edit({...draft,lines:[...new Set([...(draft.lines||'').split('\n').filter(Boolean),...suggestions])].join('\n')});
 }}>Sugerir frases</button>
 {draft.type==='catalog'&&<>
 <label>Link do catálogo<input type="url" placeholder="https://wa.me/c/5511999999999" value={draft.value||''} onChange={e=>edit({...draft,value:e.target.value})}/></label>
 {/^https:\/\/(?:wa\.me|(?:www\.)?whatsapp\.com)\/c\/\d{5,15}\/?(?:[?#][^\s]*)?$/i.test(draft.value||'')&&<a href={draft.value} target="_blank" rel="noopener noreferrer">Abrir catálogo para testar</a>}
 <label>Mensagem de apresentação<textarea maxLength={500} value={draft.intro||''} onChange={e=>edit({...draft,intro:e.target.value})}/></label></>}
 {['text','link'].includes(draft.type)&&<label>{draft.type==='link'?'Link público (https://)':'Mensagem'}<textarea maxLength={1500} rows={4} value={draft.value||''} onChange={e=>edit({...draft,value:e.target.value})}/></label>}
 {error&&<p role="alert">{error}</p>}
 <div className="row115"><button onClick={()=>edit(null)}>Cancelar</button><button className="next115" onClick={commit}>Aplicar ao rascunho</button></div>
 </dialog>}
 </>
}

const channelActions={pause:'Pausar automação',resume:'Retomar automação',detach:'Desvincular do PLENIUM',restore:'Restaurar vínculo local',replace:'Substituir número'};
const channelHistory={pause:'Automação pausada',resume:'Pausa local removida',detach:'Desvinculado do PLENIUM',restore:'Vínculo local restaurado',replace:'Número substituído',registered:'Cadastro',approved:'Aprovado',suspended:'Suspensão administrativa',pending:'Em análise',rejected:'Recusado',invalid:'Credencial inválida',reconnect:'Reconexão solicitada',active:'Ativado',updated:'Atualizado'};
function ChannelManager({data,reload,disabled}){
 const [choice,choose]=useState(null),[busy,lock]=useState(false),[feedback,say]=useState('');
 const row=data.connections.find(c=>c.id===choice?.id&&c.version===choice.version);
 const targets=data.connections.filter(c=>c.id!==row?.id&&c.local==='normal'&&c.sending_enabled);
 const selected=targets.find(c=>c.id===choice?.target);
 const name=c=>c.display_phone_number||('Canal …'+c.id.slice(-6));
 async function apply(){
  if(!row||busy||disabled)return;
  lock(true);say('');
  try{
   const r=await fetch('/api/portal/chatbot/whatsapp-connection',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...choice,targetVersion:selected?.version}),signal:AbortSignal.timeout(15000)});
   const result=await r.json();
   if(!r.ok||!result.ok)throw Error(result.message||'Ação indisponível.');
   choose(null);say('Alteração registrada no PLENIUM.');await reload();
  }catch(e){say(e.name==='TimeoutError'?'Atualize o status antes de repetir a ação.':e.message)}
  finally{lock(false)}
 }
 return <div>
 <p>Pausar mantém o atendimento manual. Desvincular interrompe o uso deste canal no PLENIUM e mantém a autorização na Meta. O histórico, os menus e a franquia da empresa são preservados.</p>
 {data.connections.map(c=><article key={c.id} style={{borderTop:'1px solid #dce5eb',padding:'14px 0'}}>
 <strong>{name(c)}</strong> · {labels[c.state]||'Consulte a situação do canal'}
 <div style={{display:'flex',flexWrap:'wrap',gap:8,marginTop:10}}>
 {(c.local==='detached'?['restore']:[c.local==='paused'?'resume':'pause','replace','detach']).map(action=>
 <button type="button" key={action} className="ghost-button" disabled={busy||disabled} onClick={()=>{say('');choose({id:c.id,version:c.version,action})}}>{channelActions[action]}</button>)}</div>
 {row===c&&<section style={{background:'#f1f5f9',borderRadius:10,padding:14,marginTop:10}}>
 <b>{channelActions[choice.action]} · {name(c)}</b>
 {choice.action==='replace'?<>
 <p>Conecte primeiro o novo número nas opções abaixo. Após a aprovação, selecione-o aqui. O número anterior será desvinculado apenas no PLENIUM.</p>
 <select aria-label="Número substituto" style={{maxWidth:'100%',padding:10}} value={choice.target||''} onChange={e=>choose({...choice,target:e.target.value})}><option value="">{targets.length?'Selecione o novo número':'Nenhum outro número operacional'}</option>{targets.map(t=><option key={t.id} value={t.id}>{name(t)}</option>)}</select>
 </>:<p>{choice.action==='detach'?'Este número deixará de receber novas conversas e enviar mensagens pelo PLENIUM.':choice.action==='pause'?'O robô deixará de responder neste número.':'A retomada depende da autorização, do contrato, do saldo e da liberação administrativa.'}</p>}
 <div style={{display:'flex',gap:10,marginTop:12}}><button type="button" disabled={busy} onClick={()=>choose(null)}>Cancelar</button><button type="button" className="primary-button" disabled={busy||disabled||(choice.action==='replace'&&!selected)} onClick={apply}>{busy?'Aguarde…':'Confirmar'}</button></div></section>}
 </article>)}
 <p role="status">{feedback}</p>
 <details><summary>Histórico de conexões</summary>
 {!data.history?.length&&<p>Sem alterações registradas desde a atualização.</p>}
 {data.history?.map((h,i)=><p key={i}>{new Date(h.created_at).toLocaleString('pt-BR')} · {channelHistory[h.operation]||'Situação alterada'} · {h.number_label||'Canal'} {h.replacement&&' → '+h.replacement}</p>)}</details>
 </div>
}
