"use client";

import {useEffect,useState} from 'react';
import HotelActionDialog from './hotel-action-dialog';

const actions={
 room_incident:'Registrar ocorrência',
 maintenance_progress:'Registrar andamento',
 resolve_incident:'Resolver ocorrência',
};
const eventLabels={
 room_incident:'Ocorrência registrada',
 maintenance_progress:'Andamento registrado',
 resolve_incident:'Ocorrência resolvida',
};
const states={cleaning:'Limpeza',maintenance:'Manutenção'};

import {LinkedOrder} from './hotel-work';
export default function HotelIncidents({unit,onUnitChange,onSaved}){
 const [data,setData]=useState(null);
 const [page,P]=useState(0),[order,O]=useState(null);
 const [filter,setFilter]=useState('');
 const [form,setForm]=useState(null);
 const [revision,reload]=useState(0);
 const [saving,setSaving]=useState(false);
 const [pending,setPending]=useState(true);
 const [loadError,setLoadError]=useState('');
 const [formError,setFormError]=useState('');
 const [message,setMessage]=useState('');
 const url=`/api/portal/hotelaria?kind=operations&unit=${encodeURIComponent(unit)}`;
 useEffect(()=>{
  const controller=new AbortController();
  setLoadError('');setPending(true);
  fetch(url+'&incidents=1&page='+page+'&incidentRoom='+encodeURIComponent(filter),{cache:'no-store',signal:controller.signal}).then(async response=>{
   const result=await response.json();
   if(!response.ok)throw Error(result.message||'Não foi possível consultar as ocorrências.');
   if(controller.signal.aborted)return;
   setData(result);
   if(!unit&&result.unit)onUnitChange(result.unit);
  }).catch(error=>{if(!controller.signal.aborted)setLoadError(error.message);}).finally(()=>{if(!controller.signal.aborted)setPending(false)});
  return()=>controller.abort();
 },[url,revision,page,filter]);

 function open(room,action){
  setFormError('');
  setMessage('');
  setForm({room,action,reason:'',blocking:false});
 }

 async function save(event){
  event.preventDefault();
  if(saving||!form.reason.trim())return;
  setSaving(true);
  setFormError('');
  try{
   const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...form,room:form.room.id,reason:form.reason.trim()})});
   const result=await response.json();
   if(!response.ok)throw Error(result.message||'Não foi possível registrar a operação.');
   setForm(null);
   setMessage('Operação registrada.');
   onSaved?.();
   P(0);setFilter('');reload(value=>value+1);
  }catch(error){setFormError(error.message);}finally{setSaving(false);}
 }

 const history=data?.events||[];
 const displayed=history;
 const choices=(data?.choices||[]).map(x=>[x.id,x.name]);
 const dateFormat=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:data?.timezone||'America/Bahia'});

 return <section className="client-panel hotel-incidents">
  <label>Unidade <select value={unit} disabled={saving} onChange={event=>onUnitChange(event.target.value)}>
   <option value="">Selecione</option>
   {(data?.units||[]).map(option=><option key={option.id} value={option.id}>{option.name}</option>)}
  </select></label>
  {loadError&&<div role="alert">{loadError} <button type="button" className="ghost-button" onClick={()=>reload(value=>value+1)}>Tentar novamente</button></div>}
  {!data&&!loadError&&<p role="status">Consultando ocorrências…</p>}
  {message&&<p role="status">{message}</p>}
  {unit&&data&&<>
   <h2>Acomodações em limpeza ou manutenção</h2>
   {!data.rooms?.length&&!data.work_orders?.length&&<p>Nenhuma acomodação em limpeza ou manutenção.</p>}
   <div className="hotel-incidents-grid">{(data.rooms||[]).map(room=><article key={room.id}>
    <h3>Acomodação {room.name}</h3>
    <p>{states[room.state]}{room.blocked&&<strong> · Liberação bloqueada</strong>}</p>
    {room.blocked&&room.last_event?.reason&&<p>{room.last_event.reason}</p>}
    {data.writable&&<div className="hotel-actions">
     <button type="button" className="ghost-button" onClick={()=>open(room,'room_incident')}>{actions.room_incident}</button>
     {room.state==='maintenance'&&<button type="button" className="ghost-button" onClick={()=>open(room,'maintenance_progress')}>{actions.maintenance_progress}</button>}
     {room.blocked&&<button type="button" className="primary-button" onClick={()=>open(room,'resolve_incident')}>{actions.resolve_incident}</button>}
    </div>}
   </article>)}</div>
   {!!data.work_orders?.length&&<section><h3>Ordens de manutenção abertas</h3><div className="hotel-incidents-grid">{data.work_orders.map(o=><article key={o.id}><strong>Acomodação {o.room_name} · {o.title}</strong><p>{o.overdue?"Prazo vencido — bloqueio mantido": "Intervenção programada ou em andamento"}</p><button type="button" className="ghost-button" onClick={()=>O(o)}>Abrir ordem</button></article>)}</div></section>}<h2>Histórico de ocorrências</h2>
   {!!choices.length&&<label>Acomodação <select value={filter} onChange={event=>{P(0);setFilter(event.target.value)}}>
    <option value="">Todas</option>
    {choices.map(([id,name])=><option key={id} value={id}>{name}</option>)}
   </select></label>}
   {!displayed.length?<p>Nenhuma ocorrência registrada.</p>:<div className="hotel-table-scroll"><table>
    <thead><tr><th>Data e hora</th><th>Acomodação</th><th>Operação</th><th>Detalhes</th></tr></thead>
    <tbody>{displayed.map(event=><tr key={event.id}>
     <td>{dateFormat.format(new Date(event.created_at))}</td><td>{event.room_name}</td>
     <td>{eventLabels[event.action]}<br/><small>{event.actor_name}</small></td><td>{event.operation_detail?.reason||'—'}
      {event.orders?.map(o=><button key={o.id} type="button" className="ghost-button" onClick={()=>O({...o,room_name:event.room_name})}>Abrir ordem {o.order_number?'#'+o.order_number:o.title}</button>)}{event.operation_detail?.blocking&&<small>Impediu a liberação</small>}</td>
    </tr>)}</tbody>
   </table></div>}
   <div className="hotel-actions"><button disabled={pending||!!loadError||!page} onClick={()=>P(page-1)}>Anterior</button> Página {page+1} <button disabled={pending||!!loadError||!data.more} onClick={()=>P(page+1)}>Próxima</button></div>
   {order&&<LinkedOrder order={order} unit={unit} close={()=>O(null)}/>}
  </>}
  {form&&<HotelActionDialog title={actions[form.action]} busy={saving} onClose={()=>setForm(null)}>
   <p>Acomodação {form.room.name}</p>
   {formError&&<p role="alert">{formError}</p>}
   <form className="hotel-incident-form" onSubmit={save}>
    <label>{form.action==='resolve_incident'?'Descreva a resolução':'Detalhes'}<textarea required maxLength={500} rows={4}
     value={form.reason} onChange={event=>setForm({...form,reason:event.target.value})} disabled={saving}/></label>
    {form.action!=='resolve_incident'&&<label className="hotel-inline-check"><input type="checkbox" checked={form.blocking}
     onChange={event=>setForm({...form,blocking:event.target.checked})} disabled={saving}/> Impede liberação</label>}
    <div className="hotel-actions"><button type="submit" className="primary-button" disabled={saving||!form.reason.trim()}>Confirmar</button></div>
   </form>
  </HotelActionDialog>}
 </section>;
}
