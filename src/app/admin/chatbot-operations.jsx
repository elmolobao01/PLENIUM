"use client";
import AutomationStatus from "../components/automation-status";
import { useEffect, useState } from "react";
const labels = {wallet_low:"Saldo reduzido (até 100 mensagens)",outbound_failed:"Falhas de envio registradas",contract_inactive:"Contrato não habilitado",contract_unknown:"Contrato não verificado",connection_not_active:"Conexão não ativa",chatbot_inactive:"Chatbot inativo",active_chatbot_without_faq:"Chatbot ativo sem FAQ",faq_entries_invalid:"FAQ com registros inválidos",wallet_missing:"Carteira não provisionada",wallet_cycle_inactive:"Ciclo fora da vigência",wallet_empty:"Saldo esgotado",outbound_uncertain_requires_reconciliation:"Envios incertos: conciliar",outbound_reserved_review:"Reservas de envio: revisar"};
const httpError=(status)=>status===401?"Sessão expirada. Entre novamente.":status===403?"Acesso ROOT necessário.":status===400?"Parâmetros inválidos.":"Serviço temporariamente indisponível.";
export default function ChatbotOperations({connections, connectionState, connectionError,retryConnections,onNavigate, tab}) {
  const [clients,setClients]=useState([]), [org,setOrg]=useState(""), [result,setResult]=useState(null), [error,setError]=useState(""), [busy,setBusy]=useState(false), [reload,setReload]=useState(0), [listError,setListError]=useState("");
  const [listing,setListing]=useState(true);
  useEffect(()=>{
   const c=new AbortController();
   setListing(true);setListError("");
   async function read(path){
    const r=await fetch(path,{cache:"no-store",signal:c.signal});
    if(!r.ok)throw Error(httpError(r.status));
    return r.json();
   }
   async function list(){
    const all=[];
    for(let offset=0;offset<=100000;offset+=100){
     const page=await read("/api/admin/chatbots/conversations?view=organizations&offset="+offset);
     if(!Array.isArray(page.organizations))throw Error(httpError(503));
     all.push(...page.organizations.map(x=>({organization_id:x.id,trade_name:x.name})));
     if(!page.more)return all;
    }
    throw Error(httpError(503));
   }
   list().catch(async e=>{
    if(c.signal.aborted)throw e;
    if(e.message===httpError(401)||e.message===httpError(403))throw e;
    const d=await read("/api/admin/clientes");
    if(!Array.isArray(d.clients))throw Error(httpError(503));
    if(!c.signal.aborted)setListError("Diretório parcial. Exibindo clientes e conexões disponíveis.");
    return d.clients;
   }).then(rows=>{if(!c.signal.aborted)setClients(rows)}).catch(e=>{if(!c.signal.aborted){setClients([]);setListError(e.message)}}).finally(()=>{if(!c.signal.aborted)setListing(false)});
   return()=>c.abort();
  },[reload]);
  const [overview,setOverview]=useState(null), [overviewError,setOverviewError]=useState("");
  useEffect(()=>{if(tab!=="Visão geral")return;const c=new AbortController();setOverviewError("");fetch("/api/admin/chatbots/overview",{cache:"no-store",signal:c.signal}).then(async r=>{if(!r.ok)throw Error("Visão consolidada indisponível.");return r.json();}).then(d=>{if(!c.signal.aborted)setOverview(d);}).catch(e=>{if(!c.signal.aborted)setOverviewError(e.message);});return()=>c.abort();},[tab,reload]);
  const options=new Map(connections.map(c=>[c.organization_id,c.organization_name]));
  for(const c of clients)if(c.organization_id&&!options.has(c.organization_id))options.set(c.organization_id,c.trade_name||c.legal_name||c.organization_id);
  useEffect(()=>{setResult(null);setError('');if(!org){setBusy(false);return;}const c=new AbortController();setBusy(true);fetch('/api/admin/chatbots/client-monitor?organization_id='+encodeURIComponent(org),{cache:'no-store',signal:c.signal}).then(async r=>{const d=await r.json();if(!r.ok||d.organization_id!==org)throw Error(httpError(r.status));return d;}).then(d=>{if(!c.signal.aborted)setResult(d);}).catch(e=>{if(!c.signal.aborted)setError(e.message);}).finally(()=>{if(!c.signal.aborted)setBusy(false);});return()=>c.abort();},[org,reload]);
  const d=result?.organization_id===org?result:null;
  return <div style={{display:'grid',gap:14}}>
    {tab==="Visão geral"&&<section className="chatbot-summary"><h4>Visão consolidada</h4><button type="button" onClick={()=>setReload(v=>v+1)}>Atualizar visão geral</button>{overviewError?<p role="alert">{overviewError}</p>:!overview?<p>Carregando indicadores…</p>:<><div className="chatbot-metrics">{Object.entries(overview.metrics).map(([k,v])=><div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div><p>Indicadores de registros operacionais, não equivalem à vigência contratual.</p></>}</section>}
    {tab==="Clientes"&&<section><h4>Carteira de organizações</h4>{[...options].map(([id,name])=><p key={id}><button type="button" onClick={()=>setOrg(id)}>{name}</button> · {connections.filter(c=>c.organization_id===id).length} conexão(ões)</p>)}</section>}
    {tab==="Chatbots"&&<p>Selecione uma organização para consultar configuração, FAQ e franquia.</p>}
    {tab==="Monitoramento"&&<p>Selecione uma organização para consultar alertas, operações e eventos recentes.</p>}
    <p>Diagnóstico operacional por organização. A consulta não altera conexões, contratos, créditos ou mensagens.</p>
    {connectionState==='error'&&<p role="alert">{connectionError||"Listagem de conexões indisponível."}</p>}{listError&&<p role="alert">{listError}</p>}
    {listing?<p role="status">Carregando organizações…</p>:!options.size&&!listError&&connectionState==="ready"&&<p>Nenhuma organização cadastrada.</p>}
    {(listError||connectionState==="error")&&<button type="button" onClick={()=>{retryConnections();setReload(v=>v+1)}}>Recarregar listas</button>}
    <label>Organização <select value={org} onChange={e=>setOrg(e.target.value)}><option value="">Selecione uma organização</option>{[...options].filter(([id])=>id).sort((a,b)=>String(a[1]).localeCompare(String(b[1]),'pt-BR')).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
    <div><button type="button" disabled={!org||busy} onClick={()=>setReload(v=>v+1)}>Atualizar diagnóstico</button> <button type="button" onClick={()=>onNavigate('Conversas')}>Abrir conversas</button> <button type="button" onClick={()=>onNavigate('Conexões Meta')}>Gerenciar conexões</button></div>
    {busy&&<p role="status">Consultando diagnóstico…</p>}{error&&<p role="alert">{error}</p>}
    {d&&<>{d.missing?.length>0&&<p role="alert">Diagnóstico parcial · {d.missing.join(" · ")}</p>}<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(170px,1fr))',gap:12}}>{[['Conexões cadastradas',d.missing?.includes("Conexões")?"—":d.connections.length],['Chatbot',d.missing?.includes("Configuração")?"—":d.chatbot.active?'Configuração ativa':'Inativo'],['FAQ válidas',d.missing?.includes("Configuração")?"—":d.chatbot.valid_faq_entries],['Saldo da franquia',d.wallet.included_remaining??'Não disponível'],['Saldo avulso',d.wallet.prepaid_remaining??'Não disponível'],['Pausas humanas ativas',d.human_pauses.active??"—"]].map(([k,v])=><div key={k} style={{border:'1px solid #dce5f2',borderRadius:10,padding:14}}><small>{k}</small><h3>{v}</h3></div>)}</div>
    <h4>Situação contratual</h4><p>{d.contract?.status==="active"?"Contrato habilitado":d.contract?.status==="inactive"?"Sem contrato habilitado":"Não verificada"}</p><h4>Alertas operacionais</h4>{d.alerts.length?<ul>{d.alerts.map(a=><li key={a}>{labels[a]||a}</li>)}</ul>:<p>Nenhum alerta identificado nesta consulta parcial.</p>}
    <h4>Conexões</h4>{d.connections.map((c,i)=><p key={i}>{c.phone_number_id||'Sem identificação'} · {c.status} · {c.dispatch} · {c.credential_linked?'Credencial vinculada':'Sem credencial'}</p>)}
    <p>Plano: {({CHATBOT_BASIC:"Básico",CHATBOT_AI:"Standard"}[d.wallet.plan_code]||d.wallet.plan_code||'—')} · Ciclo: {d.wallet.cycle_start||'—'} a {d.wallet.cycle_end||'—'}</p>
    <h4>Mensagens recebidas · últimas 100</h4>
    {d.trace?.length===0&&<p>Nenhuma mensagem recebida nesta consulta.</p>}
    {d.trace?.map((row,i)=><article key={row.job||i} style={{padding:12,border:"1px solid #dce5f2",borderRadius:10,overflowWrap:"anywhere"}}>
     <time>{new Date(row.received).toLocaleString("pt-BR")}</time> · <strong>{[row.route,row.stage].filter(Boolean).join(" · ")}</strong>
     <p>{row.detail}</p><AutomationStatus state={row.automation}/><details><summary>Dados técnicos</summary>Último registro em {new Date(row.changed).toLocaleString("pt-BR")} · Tentativas {row.attempts??"—"} · Tarefa {row.job||"Sem tarefa"} {row.code}</details>
    </article>)}
    <h4>Operações de envio</h4>{Object.entries(d.outbound_operations).map(([k,v])=><p key={k}>{k}: {v}</p>)}
    <h4>Webhooks recentes</h4><p>Amostra: {d.recent_webhooks.sampled} · Último evento: {d.recent_webhooks.last_received_at?new Date(d.recent_webhooks.last_received_at).toLocaleString('pt-BR'):'—'}</p>{Object.entries(d.recent_webhooks.by_processing_status).map(([k,v])=><p key={k}>{k}: {v}</p>)}
    <small>Diagnóstico parcial: não verifica entrega na Meta, vigência contratual ou todos os eventos históricos. Não realiza correções automáticas.</small></>}
  </div>;
}
