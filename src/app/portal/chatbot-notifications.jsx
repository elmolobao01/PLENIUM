"use client";
import {useEffect,useState} from 'react';
import {events,defaults,validate,render,timingDefaults} from '../../lib/chatbot/notifications.mjs';

const endpoint='/api/portal/chatbot';
const sample={hotel:'Pousada Exemplo',hospede:'Maria',reserva:'ABC123',chegada:'14:00',partida:'12:00',precheckin:'https://www.pleniumgestao.com.br/pre-checkin#teste',total:'R$ 1.300,00',sinal:'R$ 650,00',link:'https://exemplo.com',entrada:'12/03/2027',saida:'14/03/2027',prazo:'10/03/2027 às 16h'};
export default function Notifications({segment}){
 const [digital,permit]=useState(false);
 const [form,set]=useState(null),[saved,saveLocal]=useState(null),[msg,say]=useState('Carregando…'),[busy,lock]=useState(false);
 useEffect(()=>{
  const c=new AbortController();
  (async()=>{
   const r=await fetch(endpoint,{cache:'no-store',signal:c.signal});
   const d=await r.json();
   if(!r.ok)throw Error(d.message);
   if(!d.config)throw Error(d.plan==='NONE'?'É necessário um contrato ativo de chatbot.':'Salve a personalização do chatbot primeiro.');
   const value=validate(d.config.notifications??defaults());
   permit(d.digital===true);
   if(!d.digital)for(const [k,v] of Object.entries(value.items))if(k.startsWith('pre_'))v.enabled=false;
   set(value);saveLocal(value);say('');
  })().catch(e=>{if(!c.signal.aborted)say(e.message)});
  return ()=>c.abort();
 },[]);
 async function test(key){
  const phone=window.prompt('Seu WhatsApp autorizado para teste, com DDI e DDD (apenas números)');
  if(!phone||!window.confirm('Enviar o modelo salvo com dados de exemplo para '+phone+'? Consome a franquia e pode ter cobrança da Meta.'))return;
  lock(true);try{
   const res=await fetch(endpoint,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({noticeTest:key,phone,confirm:true})});
   const d=await res.json();say(res.ok?'Teste agendado. Consulte Envios automáticos.':d.message);
  }catch{say('Confira o histórico antes de tentar novamente.')}finally{lock(false)}
 }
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
 <p>Estas escolhas valem para toda a empresa. Para pedidos online e reservas autorizadas pela recepção. O envio real usa a franquia e exige modelos aprovados na Meta, agendador ativo e autorização do hóspede na página de reservas.</p>
 <fieldset disabled={busy} style={{border:0,padding:0,minWidth:0}}>
 <div className="box line"><label><input type="checkbox" role="switch" checked={form.enabled} onChange={e=>change({...form,enabled:e.target.checked})}/>Ativar notificações automáticas</label>
 <strong>{form.enabled?count+' selecionadas':'Pausadas · escolhas preservadas'}</strong></div>
 <label><input type="checkbox" checked={form.live} onChange={e=>change({...form,live:e.target.checked})}/>Enviar automaticamente pelo WhatsApp</label>
 <div className="line">{[['lead','Avisar antes do vencimento'],['delay','Tolerância após a entrada']].map(([key,title])=><label key={key}>{title} (min)<input type="number" min="1" max="1440" value={form[key]||''} onChange={e=>change({...form,[key]:Number(e.target.value)})}/></label>)}</div>
 <h4>Pré-reservas e hospedagem</h4>
 <p>As mensagens reais usam o texto do modelo de utilidade em português (Brasil). Cadastre na Meta o corpo numerado mostrado em cada prévia, sem cabeçalho ou botões.</p>
 <p>O chatbot precisa estar habilitado em Personalização para registrar os eventos. Os horários personalizados valem para novos eventos ou eventos reagendados por alterações na reserva. Eventos vencidos não são enviados retroativamente.</p>
 {['Pré-reservas','Reservas e pagamentos','Hospedagem','Pré-check-in digital · ECO e INTEGRA'].slice(0,digital?4:3).map((group,index)=><section key={group}><h4>{group}</h4>
 {events.filter(([k])=>[['received','payment','reminder','proof','expired','rejected','cancelled'],['paid','confirmed','changed','cancel_stay'],['checkin','late','arrival','departure','checkout','review'],['pre_invite','pre_remind','pre_received']][index].includes(k)).map(([k,title,original])=>{
 const item=form.items[k];
 return <article key={k}><div className="line"><label><input type="checkbox" role="switch" checked={item.enabled} onChange={e=>update(k,{enabled:e.target.checked})}/>{title}</label>
 <small>{item.enabled?(form.enabled?(form.live?'Automática':'Simulação'):'Pausada pelo controle geral'):'Desativada'}</small></div>
 <details><summary>Editar e visualizar mensagem</summary>
 {Object.hasOwn(timingDefaults,k)&&<label>{k.startsWith('pre_')?'Minutos antes do check-in previsto':k==='review'?'Minutos após o check-out':'Minutos antes da meia-noite da data prevista (horário local)'}<input type="number" min="1" max="10080" value={item.minutes??timingDefaults[k]} onChange={e=>update(k,{minutes:Number(e.target.value)})}/></label>}
 <label>Modelo aprovado na Meta<input value={item.template||''} onChange={e=>update(k,{template:e.target.value})}/></label>
 <p>Campos disponíveis · {'{entrada} · {saida} · {total} · {sinal}'}{['payment','received','reminder'].includes(k)?' · {prazo} · {link}':''}</p>
 <p>{'{hospede} · {hotel} · {reserva} · {chegada} · {partida}'}{['pre_invite','pre_remind'].includes(k)?' · {precheckin}':''}</p>
 <button type="button" disabled={dirty||!item.template||busy} onClick={()=>test(k)}>Enviar teste do modelo salvo</button>
 <textarea aria-label={title} rows={4} maxLength={900} value={item.text} onChange={e=>update(k,{text:e.target.value})}/>
 <div className="line"><small>{item.text.length}/900</small><button type="button" disabled={original===item.text} onClick={()=>update(k,{text:original})}>Restaurar texto padrão</button></div>
 <p>Corpo para aprovação na Meta</p><div className="box">{numbered(item.text)}</div><p>Prévia com dados de exemplo</p><div className="box">{render(item.text,sample)}</div></details></article>})}</section>)}
 <div className="line"><button className="primary-button" type="button" disabled={!dirty||busy} onClick={persist}>{busy?'Salvando…':'Salvar notificações'}</button>
 <span role="status">{msg||(dirty?'Alterações não salvas':'')}</span>
 {dirty&&<button type="button" onClick={()=>change(saved)}>Descartar alterações</button>}</div></fieldset><History real/><History/></section>
}

function numbered(text){let i=0;return text.replace(/\{[a-z]+\}/g,()=> '{{'+(++i)+'}}')}
function History({real=false}){
 const [list,show]=useState([]),[status,note]=useState('');
 async function load(){
  note('Consultando…');show([]);
  try{
   const r=await fetch(endpoint+(real?'?deliveries=1':'?simulations=1'),{cache:'no-store'});
   const data=await r.json();
   if(!r.ok||!Array.isArray(data.history))throw Error(data.message||'Histórico indisponível.');
   show(data.history);note(data.history.length?'':'Nenhum evento registrado.');
  }catch(e){note(e.message)}
 }
 return <details style={{marginTop:24}} onToggle={e=>{if(e.currentTarget.open)load()}}>
 <summary>{real?'Envios automáticos da empresa':'Histórico de simulações da empresa'}</summary>
 <p>{real?'Últimos 40 eventos por horário previsto. Aceite pela Meta não confirma entrega.':'Últimas 20 simulações sem envio.'}</p>
 <button type="button" onClick={load} disabled={status==='Consultando…'}>Atualizar histórico</button>
 <p role="status">{status}</p>
 {list.map((row,i)=><article key={i} className="line">
 <strong>{events.find(([id])=>id===row.event_key)?.[1]||'Evento'}</strong>
 <span>{real?({pending:'Agendado',blocked:'Bloqueado',obsolete:'Invalidado',sending:'Em processamento',accepted:'Aceito pela Meta',rejected:'Recusado',uncertain:'Conferir envio'}[row.state]+' '+(row.reason||'')):row.invalidated_at?'Invalidado':'Simulação'} · {new Date(row.due_at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})} (Brasília)</span>
 </article>)}</details>
}
