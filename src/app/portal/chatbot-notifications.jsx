"use client";
import {useEffect,useState} from 'react';
import {events,defaults,validate,render,timingDefaults,timeUnits,displayUnit,parseTime,formatTime} from '../../lib/chatbot/notifications.mjs';

const endpoint='/api/portal/chatbot';
const sample={hotel:'Pousada Exemplo',hospede:'Maria',reserva:'ABC123',chegada:'14:00',partida:'12:00',precheckin:'https://www.pleniumgestao.com.br/pre-checkin#teste',total:'R$ 1.300,00',sinal:'R$ 650,00',link:'https://exemplo.com',entrada:'12/03/2027',saida:'14/03/2027',prazo:'10/03/2027 às 16h'};
export default function Notifications({segment}){
 const [digital,permit]=useState(false);
 const [category,setCategory]=useState(0),[editing,setEditing]=useState(null),[draft,setDraft]=useState(null),[unit,setUnit]=useState("minutes"),[raw,setRaw]=useState(""),[dialogMsg,setDialogMsg]=useState("");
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
 async function persist(candidate=form,fromDialog=false){
  lock(true);
  try{
   const value=validate(candidate);
   const r=await fetch(endpoint,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({notificationsOnly:value})});
   const data=await r.json();
   if(!r.ok||!data.notifications)throw Error(data.message||'Confira se o SQL 11.5.3 foi aplicado.');
   const next=validate(data.notifications);
   saveLocal(next);set(fromDialog?{...form,items:{...form.items,[editing]:{...next.items[editing],enabled:form.items[editing].enabled}}}:next);say('Preferências salvas.');
   if(fromDialog){setDraft({...next.items[editing],enabled:form.items[editing].enabled});setDialogMsg('Configuração salva com sucesso.');}
   return true;
  }catch(e){say(e.message);if(fromDialog)setDialogMsg(e.message);return false}finally{lock(false)}
 }
 if(segment&&!['HOTELARIA','RESERVAS'].includes(segment))return <section className="client-panel"><h3>Notificações automáticas</h3><p>Ainda não há eventos configuráveis para este segmento.</p></section>;
 if(!form)return <section className="client-panel" role="status">{msg}</section>;
 const count=events.filter(([k])=>form.items[k].enabled).length;
 return <section className="client-panel n1153">
 <style>{` .n1153 .line{display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:space-between}.n1153 label{display:flex;align-items:center;gap:10px;font-weight:600}.n1153 input[type=checkbox]{appearance:auto!important;position:static!important;width:18px!important;height:18px!important;flex:0 0 18px;margin:0;accent-color:#11675b}.n1153 input[type=checkbox]:before,.n1153 input[type=checkbox]:after{content:none!important}.n1153 article{border-bottom:1px solid #dae3e7;padding:14px 0}.n1153 textarea{width:100%;padding:12px;border-radius:8px;font:inherit;box-sizing:border-box}.n1153 .box{background:#ecf6f3;padding:16px;border-radius:12px;white-space:pre-wrap;overflow-wrap:anywhere}.n1153 button{cursor:pointer;padding:10px 14px;border-radius:9px}.n1153 summary{cursor:pointer;font-weight:600}.n1153 .tabs{display:flex;gap:8px;flex-wrap:wrap;margin:20px 0}.n1153 .tabs button[aria-pressed=true]{background:#e5eaf0;font-weight:700;border-bottom:3px solid currentColor}.n1153 .notice-dialog{width:min(900px,94vw);max-height:90vh;border:0;border-radius:16px;padding:24px;box-sizing:border-box;color:#172334;background:white;overflow:auto}.n1153 .notice-dialog::backdrop{background:#14203399}.n1153 .editor{display:grid;grid-template-columns:1fr 1fr;gap:20px}.n1153 .editor label{display:grid;margin:12px 0}.n1153 .preview{background:#efeae2;border-radius:12px;overflow:hidden;padding:14px;overflow-wrap:anywhere}.n1153 .preview header{background:#075e54;color:white;padding:14px;margin:-14px -14px 16px}.n1153 .bubble{background:white;padding:14px;border-radius:10px;white-space:pre-wrap}.n1153 .actions{position:sticky;bottom:0;background:white;padding:12px 0;z-index:1}.n1153 .fields{display:flex;flex-wrap:wrap;gap:5px}.n1153 .fields button{font-size:12px;padding:5px 8px}@media(max-width:650px){.n1153 .editor{grid-template-columns:1fr}.n1153 .notice-dialog{padding:14px}}`}</style>
 <h3>Notificações automáticas</h3>
 <p>Estas escolhas valem para toda a empresa. Para pedidos online e reservas autorizadas pela recepção. O envio real usa a franquia e exige modelos aprovados na Meta, agendador ativo e autorização do hóspede na página de reservas.</p>
 <fieldset disabled={busy} style={{border:0,padding:0,minWidth:0}}>
 <div className="box line"><label><input type="checkbox" role="switch" checked={form.enabled} onChange={e=>change({...form,enabled:e.target.checked})}/>Ativar notificações automáticas</label>
 <strong>{form.enabled?count+' selecionadas':'Pausadas · escolhas preservadas'}</strong></div>
 <label><input type="checkbox" checked={form.live} onChange={e=>change({...form,live:e.target.checked})}/>Enviar automaticamente pelo WhatsApp</label>
 <div className="line">{[['lead','Avisar antes do vencimento'],['delay','Tolerância após a entrada']].map(([key,title])=><label key={key}>{title} (min)<input type="number" min="1" max="1440" value={form[key]??''} onChange={e=>change({...form,[key]:e.target.value===''?'':Number(e.target.value)})}/></label>)}</div>
 <h4>Pré-reservas e hospedagem</h4>
 <p>As mensagens reais usam o texto do modelo de utilidade em português (Brasil). Cadastre na Meta o corpo numerado mostrado em cada prévia, sem cabeçalho ou botões.</p>
 <p>O chatbot precisa estar habilitado em Personalização para registrar os eventos. Os horários personalizados valem para novos eventos ou eventos reagendados por alterações na reserva. Eventos vencidos não são enviados retroativamente.</p>
 <nav className="tabs" aria-label="Categorias de notificações">{['Pré-reservas','Reservas e pagamentos','Hospedagem','Pré-check-in digital'].slice(0,digital?4:3).map((g,i)=><button type="button" key={g} aria-pressed={category===i} onClick={()=>setCategory(i)}>{g}</button>)}</nav>
 {events.filter(([k])=>[['received','payment','reminder','proof','expired','rejected','cancelled'],['paid','confirmed','changed','cancel_stay'],['checkin','late','arrival','departure','checkout','review'],['pre_invite','pre_remind','pre_received']][category].includes(k)).map(([k,title])=>{const item=form.items[k];return <article key={k} className="line"><label><input type="checkbox" checked={item.enabled} onChange={e=>update(k,{enabled:e.target.checked})}/>{title}</label><div className="line"><small>{item.enabled?(form.enabled?(form.live?'Automática':'Simulação'):'Pausada pelo controle geral'):'Desativada'}{item.minutes?' · '+formatTime(item.minutes,item.timeUnit):''}</small><button type="button" onClick={()=>{setDraft({...item});const u=displayUnit(item.minutes??timingDefaults[k],item.timeUnit);setUnit(u);setRaw(String((item.minutes??timingDefaults[k])/timeUnits[u]));setDialogMsg('');setEditing(k)}}>Configurar</button></div></article>})}
 {editing&&draft&&<dialog className="notice-dialog" ref={el=>{if(el&&!el.open)el.showModal()}} onCancel={e=>{e.preventDefault();if(!busy)setEditing(null)}}><div className="line"><h3>{events.find(([k])=>k===editing)[1]}</h3><button type="button" disabled={busy} onClick={()=>setEditing(null)} aria-label="Fechar">×</button></div><div className="editor"><div>
 {Object.hasOwn(timingDefaults,editing)&&<label>{editing.startsWith('pre_')?'Antes do check-in previsto':editing==='review'?'Após o check-out':'Antes da meia-noite da data prevista (horário local)'}<div className="line"><input type="number" min={1/timeUnits[unit]} max={10080/timeUnits[unit]} step="any" value={raw} onChange={e=>{setRaw(e.target.value);setDialogMsg('')}}/><select value={unit} onChange={e=>{const u=e.target.value;if(raw.trim()&&Number.isFinite(Number(raw)))setRaw(String(Number(raw)*timeUnits[unit]/timeUnits[u]));setUnit(u);setDialogMsg('')}}><option value="minutes">Minutos</option><option value="hours">Horas</option><option value="days">Dias</option></select></div></label>}
 <label>Modelo aprovado na Meta<input value={draft.template||''} onChange={e=>{setDraft({...draft,template:e.target.value});setDialogMsg('')}}/></label><label>Mensagem<textarea rows={6} maxLength={900} value={draft.text} onChange={e=>{setDraft({...draft,text:e.target.value});setDialogMsg('')}}/></label><small>{draft.text.length}/900</small><div className="fields">{['entrada','saida','total','sinal','hospede','hotel','reserva','chegada','partida',...(['payment','received','reminder'].includes(editing)?['prazo','link']:[]),...(['pre_invite','pre_remind'].includes(editing)?['precheckin']:[])].map(v=><button type="button" key={v} onClick={()=>setDraft({...draft,text:(draft.text+' {'+v+'}').slice(0,900)})}>{v}</button>)}</div><button type="button" onClick={()=>setDraft({...draft,text:events.find(([k])=>k===editing)[2]})}>Restaurar texto padrão</button></div><div><div className="preview"><header>WhatsApp · Pousada Exemplo</header><div className="bubble">{render(draft.text,sample)}</div><small>Prévia com dados fictícios</small></div><p>Corpo para aprovação na Meta</p><div className="box">{numbered(draft.text)}</div></div></div><div className="line actions"><button type="button" disabled={busy} onClick={()=>setEditing(null)}>Fechar</button><button type="button" disabled={dirty||busy||(Object.hasOwn(timingDefaults,editing)&&(Number(raw)*timeUnits[unit]!==draft.minutes||unit!==draft.timeUnit))||!draft.template||JSON.stringify(draft)!==JSON.stringify(form.items[editing])} onClick={()=>test(editing)}>Testar modelo salvo</button><button type="button" className="primary-button" disabled={busy} onClick={()=>{try{const item={...draft,...(Object.hasOwn(timingDefaults,editing)?{minutes:parseTime(raw,unit),timeUnit:unit}:{})};persist({...saved,items:{...saved.items,[editing]:{...item,enabled:saved.items[editing].enabled}}},true)}catch(e){setDialogMsg(e.message)}}}>{busy?'Salvando…':'Salvar configuração'}</button></div><p role="status" aria-live="polite">{dialogMsg}</p></dialog>}
 <div className="line actions"><button className="primary-button" type="button" disabled={!dirty||busy} onClick={()=>persist()}>{busy?'Salvando…':'Salvar notificações'}</button>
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
