"use client";
import HotelActionDialog from './hotel-action-dialog';
import {useState,useEffect,useRef} from 'react';
import {hotelMoney as money} from './hotel-tariff-fields';

export function ServiceItems({services,items,onChange}) {
 return <fieldset><legend>Produtos e serviços adicionais</legend>
  {items.map((item,index)=><div key={index} className="hotel-guest-fields">
   <label>Serviço<select required value={item.service_id} onChange={e=>update(index,{service_id:e.target.value})}>
    <option value="">Selecione</option>{services.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
   </select></label>
   <label>Quantidade<input required type="number" min="1" max="999" value={item.quantity}
    onChange={e=>update(index,{quantity:e.target.value})}/></label>
   <button type="button" onClick={()=>onChange(items.filter((_,i)=>i!==index))}>Remover serviço</button>
  </div>)}
  <button type="button" disabled={!services.length||items.length>=40} onClick={()=>onChange([...items,{service_id:'',quantity:1}])}>Adicionar serviço</button>
 </fieldset>;
 function update(index,value){onChange(items.map((item,i)=>i===index?{...item,...value}:item));}
}

export function ServiceLines({lines}) {
 if(lines?.some(l=>l.classification==='schedule'))return <>
  <ServiceLines lines={lines.filter(l=>l.classification!=='schedule')}/>
  <section><h4>Ajustes de horário</h4>
  {lines.filter(l=>l.classification==='schedule').map((line,i)=><p key={line.id||i}>{line.name} · {money(line.total)} {line.cancellation?'· Estornado':''}</p>)}
  </section>
 </>;
 if(!lines?.length)return null;
 return <div><h4>Serviços e consumos</h4><div className="hotel-table-scroll"><table>
  <thead><tr><th>Serviço</th><th>Data</th><th>Quantidade cobrada</th><th>Original</th><th>Descontos</th><th>Acréscimos</th><th>Total</th></tr></thead>
  <tbody>{lines.map((line,index)=><tr key={line.id||index}>
   <td>{line.name}{line.item_kind==='product'&&' · Produto'}{line.included_quantity>0&&` · ${line.included_quantity} incluso(s)`}{line.cancellation&&' · Estornado'}</td>
   <td>{line.date}</td><td>{line.charged_quantity??line.quantity}</td><td>{money(line.original)}</td>
   <td>{money(line.discount)}</td><td>{money(line.surcharge)}</td><td>{money(line.total)}</td>
  </tr>)}</tbody></table></div></div>;
}

export function StayServices({url,room,reservation,services,writable,canReverse,initiallyOpen=false,consumeRequest,onMutation,onBusyChange,roomBusy=false}) {
 const [statement,setStatement]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [item,setItem]=useState({service_id:'',quantity:1,date:'',guest_id:''});
 const [open,setOpen]=useState(initiallyOpen),[reversal,setReversal]=useState(null),[reason,setReason]=useState('');
 const requestId=useRef(null),version=useRef(0);
 const [consumeOpen,setConsumeOpen]=useState(false);
 useEffect(()=>{if(consumeRequest)setConsumeOpen(true);},[consumeRequest]);
 const post=async(action,body)=>{
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({action,room,reservation:reservation.id,...body})});
  const data=await response.json();
  if(!response.ok)throw Error(data.message);
  return data;
 };
 useEffect(()=>{
  if(!open)return;
  let live=true;
  const readVersion=version.current;
  post('service_history',{}).then(data=>{if(live&&readVersion===version.current)setStatement(data)}).catch(e=>{if(live&&readVersion===version.current)setError(e.message)});
  return()=>{live=false};
 },[open,url,room,reservation.id,reservation.departure,reservation.planned_checkin_at,reservation.planned_checkout_at]);
 async function commit(action,payload){
  if(busy||roomBusy)return;
  version.current++;
  onBusyChange?.(true);setBusy(true);setError('');
  try{
   setStatement(await post(action,payload));
   onMutation?.();
   if(action==='consume'){setConsumeOpen(false);requestId.current=null;setItem({service_id:'',quantity:1,date:item.date,guest_id:''});}
   setReversal(null);setReason('');
  }catch(e){setError(e.message)}finally{setBusy(false);onBusyChange?.(false)}
 }
 const entries=statement?.entries||[];
 const lines=entries.map(r=>({...r.snapshot,id:r.id,cancellation:r.cancellation}));
 const totals=statement?.summary;
 const shifts=entries.reduce((sum,e)=>sum+(!e.cancellation&&e.snapshot?.classification==='schedule'?Math.round(Number(e.snapshot.total)*100):0),0)/100;
 function change(key,value){requestId.current=null;setItem(i=>({...i,[key]:value}));}
 const consumptionForm=<form className="hotel-guest-fields" onSubmit={e=>{
   e.preventDefault();requestId.current??=crypto.randomUUID();commit('consume',{request_id:requestId.current,service:item});
  }}>
   <label>Serviço consumido<select required value={item.service_id} onChange={e=>change('service_id',e.target.value)}>
    <option value="">Selecione</option>{services.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
   </select></label>
   <label>Quantidade<input required type="number" min="1" max="999" value={item.quantity} onChange={e=>change('quantity',e.target.value)}/></label>
   <label>Data de consumo<input required type="date" min={reservation.arrival} value={item.date} onChange={e=>change('date',e.target.value)}/></label>
   <label>Vínculo<select value={item.guest_id} onChange={e=>change('guest_id',e.target.value)}>
    <option value="">Acomodação</option><option value={reservation.guest_id}>Hóspede titular</option>
    {(reservation.occupancy_snapshot?.companions||[]).map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
   </select></label>
   <button className="primary-button" disabled={busy||roomBusy}>Confirmar consumo</button>
  </form>;
 return <><details className="hotel-stay-disclosure" open={open} onToggle={e=>setOpen(e.currentTarget.open)}><summary>Consumos e demonstrativo</summary>
  <div className="hotel-stay-disclosure-body">
  {error&&<p role="alert">{error}</p>}
  {open&&!statement&&!error&&<p role="status">Carregando consumos…</p>}
  {totals&&<dl className="hotel-stay-statement">
   {[['Hospedagem',totals.lodging],['Produtos e serviços',Number(totals.services)-shifts],['Adicionais de horário',shifts],['Descontos',totals.service_discount],
    ['Acréscimos',totals.service_surcharge],['Total',totals.total]].map(([label,value])=><div key={label}>
    <dt>{label}</dt><dd>{money(value)}</dd>
   </div>)}
  </dl>}
  <ServiceLines lines={lines}/>
  {statement&&entries.length===0&&<p>Nenhum consumo registrado.</p>}
  {entries.length>0&&<ul>{entries.map(entry=><li key={entry.id}>
   {entry.snapshot.name} · {entry.snapshot.classification==='schedule'?'Cobrança adicional':entry.origin==='reservation'?'Contratado':'Consumido'} · {new Date(entry.created_at).toLocaleString('pt-BR')}
   {entry.cancellation?` · Estorno: ${entry.cancellation.reason}`:entry.snapshot.classification==='schedule'?' · Ajuste pelo horário da reserva':canReverse&&['reserved','occupied'].includes(reservation.status)&&
    <button type="button" disabled={busy} onClick={()=>setReversal(entry.id)}>Estornar {entry.snapshot.name}</button>}
  </li>)}</ul>}
  {reversal&&<form onSubmit={e=>{e.preventDefault();commit('reverse_service',{entry:reversal,reason})}}>
   <label>Motivo do estorno<input required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
   <button disabled={busy}>Confirmar estorno</button><button type="button" onClick={()=>setReversal(null)}>Voltar</button>
  </form>}

  </div>
 </details>
 {writable&&reservation.status==='occupied'&&(consumeRequest===undefined?consumptionForm:consumeOpen&&
  <HotelActionDialog title="Registrar consumo" busy={busy||roomBusy} onClose={()=>setConsumeOpen(false)}>
   {error&&<p role="alert">{error}</p>}
   {consumptionForm}
  </HotelActionDialog>)}
 </>;
}
