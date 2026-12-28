"use client";
import {useEffect,useState} from 'react';
import {events,defaults,validate,render} from '../../lib/chatbot/notifications.mjs';

const endpoint='/api/portal/chatbot';
const sample={entrada:'12/03/2027',saida:'14/03/2027',prazo:'10/03/2027 às 16h'};
export default function Notifications({segment}){
 const [form,set]=useState(null),[saved,saveLocal]=useState(null),[msg,say]=useState('Carregando…'),[busy,lock]=useState(false);
 useEffect(()=>{
  const c=new AbortController();
  (async()=>{
   const r=await fetch(endpoint,{cache:'no-store',signal:c.signal});
   const d=await r.json();
   if(!r.ok)throw Error(d.message);
   if(!d.config)throw Error(d.plan==='NONE'?'É necessário um contrato ativo de chatbot.':'Salve a personalização do chatbot primeiro.');
   const value=validate(d.config.notifications??defaults());
   set(value);saveLocal(value);say('');
  })().catch(e=>{if(!c.signal.aborted)say(e.message)});
  return ()=>c.abort();
 },[]);
 const dirty=JSON.stringify(form)!==JSON.stringify(saved);
 function change(value){set(value);say('')}
 function update(k,delta){change({...form,items:{...form.items,[k]:{...form.items[k],...delta}}})}
 async function persist(){
  lock(true);
  try{
   const value=validate(form);
   const r=await fetch(endpoint,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({notificationsOnly:value})});
   const data=await r.json();
   if(!r.ok||!data.notifications)throw Error(data.message||'Confira se o SQL 11.5.3 foi aplicado.');
   const next=validate(data.notifications);
   saveLocal(next);set(next);say('Preferências salvas.');
  }catch(e){say(e.message)}finally{lock(false)}
 }
 if(segment&&!['HOTELARIA','RESERVAS'].includes(segment))return <section className="client-panel"><h3>Notificações automáticas</h3><p>Ainda não há eventos configuráveis para este segmento.</p></section>;
 if(!form)return <section className="client-panel" role="status">{msg}</section>;
 const count=events.filter(([k])=>form.items[k].enabled).length;
 return <section className="client-panel n1153">
 <style>{'.n1153 summary{cursor:pointer;color:#155e62;font-weight:600}.n1153 .line{display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:space-between}.n1153 label{display:flex;align-items:center;gap:10px;font-weight:600}.n1153 input[role=switch]{appearance:none;cursor:pointer;width:42px;height:24px;border-radius:20px;background:#64748b;padding:3px;border:none;flex:none}.n1153 input[role=switch]:checked{background:#11675b}.n1153 input[role=switch]:before{content:"";display:block;background:white;width:18px;height:18px;border-radius:100%}.n1153 input[role=switch]:checked:before{transform:translateX(18px)}.n1153 article{border-top:1px solid #dae3e7;padding:16px 0}.n1153 textarea{width:100%;padding:12px;border-radius:8px;font:inherit}.n1153 .box{background:#ecf6f3;padding:16px;border-radius:12px;white-space:pre-wrap;overflow-wrap:anywhere}.n1153 details{margin:8px 0 0 0}.n1153 button{cursor:pointer;padding:10px 16px;border-radius:9px}'}</style>
 <h3>Notificações automáticas</h3>
 <p>Em Hospedagem → Pré-reservas, use Preparar aviso pelo WhatsApp para revisar e enviar uma mensagem em uma conversa existente. O envio é manual. Os eventos automáticos continuam em simulação, sem consumir mensagens.</p>
 <fieldset disabled={busy} style={{border:0,padding:0,minWidth:0}}>
 <div className="box line"><label><input type="checkbox" role="switch" checked={form.enabled} onChange={e=>change({...form,enabled:e.target.checked})}/>Habilitar modelos e simulações</label>
 <strong>{form.enabled?count+' selecionadas':'Pausadas · escolhas preservadas'}</strong></div>
 <h4>Hotelaria</h4>
 <p>O chatbot precisa estar habilitado em Personalização para registrar os eventos. O lembrete de chegada é previsto para a véspera às 10h, no horário de Brasília, ou na confirmação se for posterior.</p>
 {events.map(([k,title,original])=>{
 const item=form.items[k];
 return <article key={k}><div className="line"><label><input type="checkbox" role="switch" checked={item.enabled} onChange={e=>update(k,{enabled:e.target.checked})}/>{title}</label>
 <small>{item.enabled?(form.enabled?(k==='checkin'||k==='checkout'?'Somente simulação':'Disponível para envio manual'):'Pausada pelo controle geral'):'Desativada'}</small></div>
 <details><summary>Editar e visualizar mensagem</summary>
 <p>Campos disponíveis · {'{entrada} · {saida}'}{k==='payment'?' · {prazo}':''}</p>
 <textarea aria-label={title} rows={4} maxLength={900} value={item.text} onChange={e=>update(k,{text:e.target.value})}/>
 <div className="line"><small>{item.text.length}/900</small><button type="button" disabled={original===item.text} onClick={()=>update(k,{text:original})}>Restaurar texto padrão</button></div>
 <p>Prévia com dados de exemplo</p><div className="box">{render(item.text,sample)}</div></details></article>})}
 <div className="line"><button className="primary-button" type="button" disabled={!dirty||busy} onClick={persist}>{busy?'Salvando…':'Salvar notificações'}</button>
 <span role="status">{msg||(dirty?'Alterações não salvas':'')}</span>
 {dirty&&<button type="button" onClick={()=>change(saved)}>Descartar alterações</button>}</div></fieldset><History/></section>
}

function History(){
 const [list,show]=useState([]),[status,note]=useState('');
 async function load(){
  note('Consultando…');show([]);
  try{
   const r=await fetch(endpoint+'?simulations=1',{cache:'no-store'});
   const data=await r.json();
   if(!r.ok||!Array.isArray(data.history))throw Error(data.message||'Histórico indisponível.');
   show(data.history);note(data.history.length?'':'Nenhum evento registrado.');
  }catch(e){note(e.message)}
 }
 return <details style={{marginTop:24}} onToggle={e=>{if(e.currentTarget.open)load()}}>
 <summary>Histórico de simulações da empresa</summary>
 <p>Últimos 20 registros. Os horários são previsões de teste. Nenhuma mensagem foi enviada.</p>
 <button type="button" onClick={load} disabled={status==='Consultando…'}>Atualizar histórico</button>
 <p role="status">{status}</p>
 {list.map((row,i)=><article key={i} className="line">
 <strong>{events.find(([id])=>id===row.event_key)?.[1]||'Evento'}</strong>
 <span>{row.invalidated_at?'Invalidado':'Simulação'} · {new Date(row.due_at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})} (Brasília)</span>
 </article>)}</details>
}
