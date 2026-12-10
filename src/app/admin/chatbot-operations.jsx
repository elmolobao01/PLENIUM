"use client";
import { useEffect, useState } from "react";
const labels = {connection_not_active:"Conexão não ativa",chatbot_inactive:"Chatbot inativo",active_chatbot_without_faq:"Chatbot ativo sem FAQ",faq_entries_invalid:"FAQ com registros inválidos",wallet_missing:"Carteira não provisionada",wallet_cycle_inactive:"Ciclo fora da vigência",wallet_empty:"Saldo esgotado",outbound_uncertain_requires_reconciliation:"Envios incertos: conciliar",outbound_reserved_review:"Reservas de envio: revisar"};
export default function ChatbotOperations({connections, connectionState, onNavigate}) {
  const [clients,setClients]=useState([]), [org,setOrg]=useState(""), [result,setResult]=useState(null), [error,setError]=useState(""), [busy,setBusy]=useState(false), [reload,setReload]=useState(0), [listError,setListError]=useState("");
  useEffect(()=>{const c=new AbortController(); fetch('/api/admin/clientes',{cache:'no-store',signal:c.signal}).then(async r=>{const d=await r.json();if(!r.ok||!Array.isArray(d.clients))throw Error('Não foi possível listar clientes.');return d.clients;}).then(d=>{if(!c.signal.aborted)setClients(d);}).catch(e=>{if(!c.signal.aborted)setListError(e.message);});return()=>c.abort();},[]);
  const options=new Map(connections.map(c=>[c.organization_id,c.organization_name]));
  for(const c of clients)if(c.organization_id&&!options.has(c.organization_id))options.set(c.organization_id,c.trade_name||c.legal_name||c.organization_id);
  useEffect(()=>{setResult(null);setError('');if(!org){setBusy(false);return;}const c=new AbortController();setBusy(true);fetch('/api/admin/chatbots/client-monitor?organization_id='+encodeURIComponent(org),{cache:'no-store',signal:c.signal}).then(async r=>{const d=await r.json();if(!r.ok||d.organization_id!==org)throw Error('Diagnóstico indisponível. Atualize e tente novamente.');return d;}).then(d=>{if(!c.signal.aborted)setResult(d);}).catch(e=>{if(!c.signal.aborted)setError(e.message);}).finally(()=>{if(!c.signal.aborted)setBusy(false);});return()=>c.abort();},[org,reload]);
  const d=result?.organization_id===org?result:null;
  return <div style={{display:'grid',gap:14}}>
    <p>Diagnóstico operacional por organização. A consulta não altera conexões, contratos, créditos ou mensagens.</p>
    {connectionState==='error'&&<p role="alert">Listagem de conexões indisponível.</p>}{listError&&<p role="alert">{listError}</p>}
    <label>Organização <select value={org} onChange={e=>setOrg(e.target.value)}><option value="">Selecione uma organização</option>{[...options].filter(([id])=>id).sort((a,b)=>String(a[1]).localeCompare(String(b[1]),'pt-BR')).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
    <div><button type="button" disabled={!org||busy} onClick={()=>setReload(v=>v+1)}>Atualizar diagnóstico</button> <button type="button" onClick={()=>onNavigate('Conversas')}>Abrir conversas</button> <button type="button" onClick={()=>onNavigate('Conexões Meta')}>Gerenciar conexões</button></div>
    {busy&&<p role="status">Consultando diagnóstico…</p>}{error&&<p role="alert">{error}</p>}
    {d&&<><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(170px,1fr))',gap:12}}>{[['Conexões cadastradas',d.connections.length],['Chatbot',d.chatbot.active?'Ativo':'Inativo'],['FAQ válidas',d.chatbot.valid_faq_entries],['Saldo da franquia',d.wallet.included_remaining??'Não disponível'],['Saldo avulso',d.wallet.prepaid_remaining??'Não disponível'],['Pausas humanas ativas',d.human_pauses.active]].map(([k,v])=><div key={k} style={{border:'1px solid #dce5f2',borderRadius:10,padding:14}}><small>{k}</small><h3>{v}</h3></div>)}</div>
    <h4>Alertas operacionais</h4>{d.alerts.length?<ul>{d.alerts.map(a=><li key={a}>{labels[a]||a}</li>)}</ul>:<p>Nenhum alerta identificado nesta consulta parcial.</p>}
    <h4>Conexões</h4>{d.connections.map((c,i)=><p key={i}>{c.phone_number_id||'Sem identificação'} · {c.status} · {c.credential_linked?'Credencial vinculada':'Sem credencial'}</p>)}
    <p>Plano: {d.wallet.plan_code||'—'} · Ciclo: {d.wallet.cycle_start||'—'} a {d.wallet.cycle_end||'—'}</p>
    <h4>Operações de envio</h4>{Object.entries(d.outbound_operations).map(([k,v])=><p key={k}>{k}: {v}</p>)}
    <h4>Webhooks recentes</h4><p>Amostra: {d.recent_webhooks.sampled} · Último evento: {d.recent_webhooks.last_received_at?new Date(d.recent_webhooks.last_received_at).toLocaleString('pt-BR'):'—'}</p>{Object.entries(d.recent_webhooks.by_processing_status).map(([k,v])=><p key={k}>{k}: {v}</p>)}
    <small>Diagnóstico parcial: não verifica entrega na Meta, vigência contratual ou todos os eventos históricos. Não realiza correções automáticas.</small></>}
  </div>;
}
