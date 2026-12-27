"use client";

import Simulator from "./whatsapp-simulator";
import { useEffect, useState } from "react";
import MetaSystemTokenValidation from "./meta-system-token-validation";
import WhatsAppConversations from "./whatsapp-conversations";
import ChatbotOperations from "./chatbot-operations";
import ChatbotWallet from "../components/chatbot-wallet";
import WhatsappWalletPanel from "./whatsapp-wallet-panel";

const sections = ["Visão geral", "Conexões Meta", "Chatbots", "Conversas", "Clientes", "Monitoramento", "Recargas e upgrades", "Configurações"];
const activeStatuses = new Set(["active", "connected"]);
const formatDate = (date) => date ? new Date(date).toLocaleDateString("pt-BR") : "—";

export default function ChatbotsSection({allowSimulation=false,queueOrganization}={}) {
  const [tab, setTab] = useState(queueOrganization?"Conversas":"Visão geral");
  const [connections, setConnections] = useState([]);
  const [state, setState] = useState("loading");
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [activationBusy, setActivationBusy] = useState(false);
  const [activationResult, setActivationResult] = useState(null);
  const [oauthTestState, setOauthTestState] = useState("idle");
  const [oauthTestMessage, setOauthTestMessage] = useState("");
  const [oauthLaunchState, setOauthLaunchState] = useState("idle");
  const [oauthLaunchMessage, setOauthLaunchMessage] = useState("");

  const [onlyPending,setOnlyPending]=useState(false);
  const [notice,setNotice]=useState("");
  const ordered=connections.filter(x=>!onlyPending||x.diagnostic?.review==="pending")
    .sort((a,b)=>Number(b.diagnostic?.review==="pending")-Number(a.diagnostic?.review==="pending"));
  const labels={pending:"Aguardando análise",approved:"Aprovada",suspended:"Suspensa",invalid:"Credencial inválida",rejected:"Recusada",reconnect:"Reconexão solicitada",active:"Ativa",ready:"Operacional",wallet:"Verificar carteira",contract:"Contrato inativo",configuration:"Verificar configuração",empty:"Franquia esgotada",channel_disabled:"Canal desabilitado",production_disabled:"Operação desabilitada",admission_disabled:"Fila desabilitada",inactive:"Inativa",verified:"Verificada",pending_verification:"Aguardando verificação",coexistence:"Coexistência",standard:"Número novo",CHATBOT_AI:"Standard",CHATBOT_BASIC:"Básico"};
  async function review(item,action,label){
    const reason=action==="reject"?window.prompt("Justificativa da recusa (3 a 300 caracteres)")?.trim():null;
    if(action==="reject"&&reason==null)return;
    if(action==="reject"&&(reason.length<3||reason.length>300)){setNotice("Informe uma justificativa de 3 a 300 caracteres.");return;}
    if(!window.confirm(label+" — "+item.organization_name+" • "+item.display_phone_number+"?"))return;
    setActivationBusy(true);
    try{
      const r=await fetch("/api/admin/chatbots/meta-activate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,id:item.id,revision:item.diagnostic.revision,reason})});
      const data=await r.json();
      setNotice(item.organization_name+" — "+(r.ok?(action==="validate"?"Validação concluída. O estado de ativação foi mantido.":labels[data.state]||"Ação registrada."):data.message||"Solicitação desatualizada ou indisponível."));
    }catch{window.alert("Resultado incerto. Consulte a situação antes de tentar novamente.")}
    finally{setActivationBusy(false);setReload(x=>x+1)}
  }
  const pending=connections.filter(x=>x.diagnostic?.review==="pending").length;
  async function activateOfficialConnection() {
    if (activationBusy) return;
    if (!window.confirm("Ativar a conexão oficial +55 71 99941-2478? O servidor revalidará o token na Meta, registrará auditoria e manterá o envio automático desativado.")) return;
    setActivationBusy(true);
    setActivationResult(null);
    try {
      const response = await fetch("/api/admin/chatbots/meta-activate", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: "ACTIVATE_META_CONNECTION_NO_SEND" }),
      });
      const result = await response.json();
      setActivationResult({ ...result, request_ok: response.ok });
      if (response.ok && result.connection_status === "active" && result.audit_recorded === true && result.sending_enabled === false) {
        setReload(v => v + 1);
      }
    } catch {
      setActivationResult({ error: "Não foi possível concluir a ativação. Verifique os logs do servidor antes de repetir." });
    } finally {
      setActivationBusy(false);
    }
  }

  async function testOAuthSession() {
    setOauthTestState("loading");
    setOauthTestMessage("");
    try {
      const response = await fetch("/api/integrations/meta/start", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json", "X-Nexus-Scope": "admin" },
        body: "{}",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.message || "Não foi possível criar a sessão OAuth.");
      if (!["prepared_not_enabled", "controlled_test_ready"].includes(result?.status)) {
        throw new Error("Resposta inesperada do servidor. A autorização não foi iniciada.");
      }
      // Never navigate to Meta or expose the state-bearing authorization URL.
      setOauthTestState("success");
      setOauthTestMessage("Sessão de teste criada no servidor. Nenhuma conta WhatsApp foi conectada. A sessão expira automaticamente em aproximadamente 10 minutos.");
    } catch (err) {
      setOauthTestState("error");
      setOauthTestMessage(err?.message || "Falha ao preparar a sessão OAuth.");
    }
  }

  async function launchControlledOAuth() {
    if (!window.confirm("Iniciar o teste de autorização com a Meta? Isso abrirá a Meta e poderá solicitar permissões. Nenhum número WhatsApp será ativado automaticamente na PLENIUM.")) return;
    setOauthLaunchState("loading");
    setOauthLaunchMessage("");
    try {
      const response = await fetch("/api/integrations/meta/start", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json", "X-Nexus-Scope": "admin" }, body: "{}",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.message || "Falha ao iniciar autorização.");
      if (result?.status !== "controlled_test_ready" || typeof result.authorization_url !== "string") {
        throw new Error("Teste real desabilitado no servidor. Configure META_OAUTH_CONTROLLED_TEST_ENABLED=true somente quando estiver pronto para testar.");
      }
      const target = new URL(result.authorization_url);
      if (target.protocol !== "https:" || target.hostname !== "www.facebook.com" || target.pathname !== "/v26.0/dialog/oauth") {
        throw new Error("Destino OAuth inesperado. Redirecionamento cancelado.");
      }
      window.location.assign(target.toString());
    } catch (err) {
      setOauthLaunchState("error");
      setOauthLaunchMessage(err?.message || "Falha no teste OAuth.");
    }
  }

  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    async function load() {
      setState("loading");
      setError("");
      try {
        const response = await fetch("/api/admin/chatbots/connections", { credentials: "same-origin", cache: "no-store", signal: controller.signal });
        const data = await response.json();
        if (!response.ok||!Array.isArray(data.connections)) throw new Error(response.status===401?"Sessão expirada. Entre novamente.":response.status===403?"Acesso ROOT necessário.":"Serviço de conexões indisponível.");
        if (alive) { setConnections(Array.isArray(data.connections) ? data.connections : []); setState("ready"); }
      } catch (err) {
        if (alive && !controller.signal.aborted) { setConnections([]);setState("error"); setError(err.message || "Falha na consulta."); }
      }
    }
    load();
    return () => { alive = false; controller.abort(); };
  }, [reload]);

  const active = connections.filter((item) => activeStatuses.has(String(item.connection_status || "").toLowerCase())).length;
  return (
    <section className="root-chatbots" style={{ display: "grid", gap: tab==="Conversas"?8:18 }}>
      {tab!=="Conversas"&&<div className="root2-hero"><div>
        <span>PLENIUM CHATBOTS · CENTRO DE OPERAÇÕES</span>
        <h2>Atendimento conectado ao seu negócio.</h2>
        <p>Gerencie as conexões WhatsApp, os chatbots contratados e a operação dos clientes em um módulo independente.</p>
      </div></div>}
      <nav aria-label="Seções de PLENIUM Chatbots" style={{ display: "flex", flexWrap: "wrap", gap: 8, padding: tab==="Conversas"?6:12, border: "1px solid #dce5f2", borderRadius: 12, background: "white" }}>
        {(allowSimulation?[...sections,"Simulador WhatsApp"]:sections).map((name) => <button key={name} type="button" onClick={() => setTab(name)} aria-current={tab === name ? "page" : undefined}
          style={{ padding: "10px 13px", border: "1px solid #dce5f2", borderRadius: 9, background: tab === name ? "#eaf2ff" : "#fff", color: "#163a70", cursor: "pointer", fontWeight: tab === name ? 700 : 500 }}>{name}{name==="Conexões Meta"&&pending>0?" ("+pending+" pendentes)":""}</button>)}
      </nav>
      <div style={{ background: "white", border: "1px solid #dce5f2", borderRadius: 14, padding: tab==="Conversas"?10:24, minHeight: tab==="Conversas"?0:220 }}>
        {tab!=="Conversas"&&<><small style={{ color: "#416da4", fontWeight: 700 }}>PLENIUM CHATBOTS</small>
        <h3 style={{ marginTop: 8 }}>{tab}</h3></>}
        {allowSimulation && tab==="Simulador WhatsApp" ? <Simulator/> : tab === "Conexões Meta" ? <>
          <p>Conexões WhatsApp Business vinculadas às organizações cadastradas na PLENIUM.</p>
          <div style={{display:"flex",gap:12,alignItems:"center",flexWrap:"wrap",padding:"14px 0"}}>
            <strong>{pending} solicitações pendentes</strong>
            <button type="button" disabled={activationBusy||state==="loading"} aria-pressed={onlyPending} onClick={()=>setOnlyPending(v=>!v)}>{onlyPending?"Ver todas":"Ver pendentes"}</button>
            <button type="button" onClick={()=>setReload(v=>v+1)} disabled={activationBusy||state==="loading"}>Atualizar listagem</button>
          </div>
          {notice&&<p role="status" style={{padding:12,background:"#edf5ff",color:"#17385a"}}>{notice}</p>}
          <details><summary style={{cursor:"pointer"}}>Ferramentas institucionais e testes de autorização</summary>
          <MetaSystemTokenValidation />
          <p>A ativação controlada exige credencial previamente importada e vinculada, nova validação na Meta e auditoria. O envio automático permanece desativado.</p>
          {connections.some(c => c.id === "2c05f573-edd5-48a6-8813-05dcbfbcd9f9" && c.connection_status === "pending") && (
            <button type="button" onClick={activateOfficialConnection} disabled={activationBusy || state !== "ready"}>
              {activationBusy ? "Validando e ativando..." : "Ativar conexão oficial (sem habilitar envio)"}
            </button>
          )}
          {activationResult && <div role="status" aria-live="polite" style={{ marginTop: 12 }}>
            <strong>{activationResult.request_ok ? "Resultado da ativação" : "Ativação não concluída"}</strong>
            <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{JSON.stringify(activationResult, null, 2)}</pre>
          </div>}
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>

            <button type="button" onClick={testOAuthSession} disabled={oauthTestState === "loading"}>
              {oauthTestState === "loading" ? "Preparando sessão..." : "Testar sessão OAuth (sem conectar)"}
            </button>
            <button type="button" onClick={launchControlledOAuth} disabled={oauthLaunchState === "loading"}>
              {oauthLaunchState === "loading" ? "Iniciando autorização..." : "Testar autorização Meta (controlado)"}
            </button>
          </div>
          {oauthLaunchMessage && <p role="alert" style={{ marginTop: 12, color: "#9f1239" }}>{oauthLaunchMessage}</p>}
          {oauthTestMessage && <p role="status" aria-live="polite" style={{ marginTop: 12, color: oauthTestState === "error" ? "#9f1239" : "#166534" }}>{oauthTestMessage}</p>}
          </details>
          <div role="status" style={{ marginTop: 16 }}>
            {state === "loading" ? "Consultando conexões..." : state === "error" ? `Erro: ${error}` : ordered.length === 0 ? (onlyPending?"Nenhuma solicitação pendente.":"Nenhuma conexão WhatsApp cadastrada.") : `${connections.length} conexão(ões) cadastrada(s), ${active} com status ativo.`}
          </div>
          {state === "ready" && ordered.length > 0 && <div style={{ overflowX: "auto", marginTop: 16 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
              <thead><tr>{["Organização", "Número", "WABA ID", "Phone Number ID", "Status", "Conectado em","Diagnóstico e ações"].map((title) => <th key={title} scope="col" style={{ padding: 10, borderBottom: "1px solid #dce5f2" }}>{title}</th>)}</tr></thead>
              <tbody>{ordered.map((item) => <tr key={item.id}>
                {[item.organization_name, item.display_phone_number || "—", item.waba_id || "—", item.phone_number_id || "—", labels[item.diagnostic?.review] || ({active:"Ativa",connected:"Conectada",pending:"Pendente",inactive:"Inativa",disconnected:"Desconectada",error:"Erro"}[item.connection_status] || item.connection_status || "—"), formatDate(item.connected_at)].map((value, index) => <td key={index} style={{ padding: 10, borderBottom: "1px solid #edf1f7" }}>{value}</td>)}
                <td style={{minWidth:270,padding:10}}>
                  {item.diagnostic?.issues?.length>0&&<ul style={{color:"#8a3900",paddingLeft:18}}>{item.diagnostic.issues.map(issue=><li key={issue}>{issue}</li>)}</ul>}
                  <details open={item.diagnostic?.review==="pending"}><summary>{labels[item.diagnostic?.state]||"Ver diagnóstico"}</summary>
                    <p>{item.client||item.organization_name} · {labels[item.diagnostic?.plan]||"Sem plano"} · Saldo {item.diagnostic?.balance??"—"}</p>
                    <p>{labels[item.diagnostic?.mode]||"Legado"} · Solicitação {formatDate(item.diagnostic?.requested)} · Último evento {formatDate(item.diagnostic?.last_event)}</p>
                    <p>Credencial {labels[item.diagnostic?.credential]||"—"} · Inscrição verificada em {formatDate(item.diagnostic?.webhook)}</p>
                    <p>Histórico {item.diagnostic?.progress!=null?item.diagnostic.progress+"%":item.diagnostic?.sync?.history||"—"} · Contatos {item.diagnostic?.contacts?formatDate(item.diagnostic.contacts):item.diagnostic?.sync?.smb_app_state_sync||"—"}</p>
                  </details>
                  {item.diagnostic?.mode&&Object.entries({validate:"Validar",approve:"Aprovar",reject:"Recusar",suspend:"Suspender",resume:"Reativar",reconnect:"Solicitar reconexão"}).map(([action,label])=>{
                    const s=item.diagnostic.review;
                    if(!({validate:["pending","approved","suspended"],approve:["pending"],reject:["pending"],suspend:["approved"],resume:["suspended"],reconnect:["approved","pending","invalid","suspended"]})[action].includes(s))return null;
                    return <button type="button" key={action} disabled={activationBusy||(["approve","resume"].includes(action)&&item.diagnostic.issues?.length!==0)} style={{margin:4,padding:6}} onClick={()=>review(item,action,label)}>{label}</button>
                  })}
                </td>
              </tr>)}</tbody>
            </table>
          </div>}
        </> : tab === "Conversas" ? <WhatsAppConversations queueOrganization={queueOrganization}/> : ["Visão geral", "Chatbots", "Clientes", "Monitoramento"].includes(tab) ? <ChatbotOperations connections={connections} connectionState={state} connectionError={error} retryConnections={()=>setReload(v=>v+1)} onNavigate={setTab} tab={tab} /> : tab === "Recargas e upgrades" ? <ChatbotWallet root/> : tab === "Configurações" ? <WhatsappWalletPanel /> :
          <p>Área preparada para integração com os dados e as permissões da PLENIUM. As operações ainda não estão habilitadas.</p>}
      </div>
    </section>
  );
}
