"use client";
import {useEffect,useRef,useState} from 'react';
const CACHE_TTL=30000;
import {ServiceItems,ServiceLines,StayServices} from './hotel-services';
import {availability} from './hotel-availability.mjs';
const states={available:['Disponível','#6B7280'],reserved:['Reservado','#EAB308'],occupied:['Ocupado','#16A34A'],checkout:['Check-out realizado','#2563EB'],cleaning:['Aguardando limpeza','#EA580C'],maintenance:['Manutenção','#DC2626'],unverified:['Situação não apurada','#64748b']};
const money=n=>Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const dateLabel=new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'});
function QuoteDetails({quote}) {
 const serviceNames=[...new Map(quote.nights.flatMap(n=>[...(n.services||[]),...(n.package_services||[])]).map(s=>[s.id,s.name])).values()];
 return <section aria-label="Composição tarifária da hospedagem">
  <h4>Composição tarifária da hospedagem</h4>
  <div style={{overflowX:'auto'}}><table><thead><tr>
   <th>Data e dia da semana</th><th>Tarifa</th><th>Valor original</th><th>Descontos</th><th>Acréscimos</th><th>Valor final</th>
  </tr></thead><tbody>{quote.nights.map(n=>{
   const adjustment=Number(n.package_adjustment||0);
   const sum=type=>(n.rules||[]).filter(r=>r.config?.type===type).reduce((total,r)=>total+Number(r.amount||0),0);
   return <tr key={n.date}><td>{dateLabel.format(new Date(n.date+'T00:00:00Z'))}</td>
    <td>{n.tariff_name||n.daily_name||'Diária'}</td><td>{money(n.base??n.amount)}</td>
    <td>{money(sum('discount')+Math.max(0,-adjustment))}</td>
    <td>{money(sum('surcharge')+Math.max(0,adjustment))}</td><td>{money(n.amount)}</td></tr>;
  })}</tbody></table></div>
  <p>{quote.nights.length} noite(s) · {quote.stay_total!=null?'Adicional':'Total da hospedagem'} {money(quote.total)}</p>
  {quote.package_name&&<p>Pacote contratado · {quote.package_name}
   {quote.package_charge&&` · ${money(quote.package_charge.total)} · Descontos ${money(quote.package_charge.discount)} · Acréscimos ${money(quote.package_charge.surcharge)}`}
  </p>}
  <ServiceLines lines={quote.service_lines}/>
  {quote.grand_total!=null&&<strong>Total com serviços {money(quote.grand_total)}</strong>}
  {quote.stay_total!=null&&<p>Total da hospedagem {money(quote.stay_total)}</p>}
  {serviceNames.length>0&&<p>Serviços inclusos · {serviceNames.join(', ')}</p>}
  {quote.warnings?.length>0&&<ul>{quote.warnings.map(w=><li key={w.date}>{w.date} · {w.message}</li>)}</ul>}
 </section>;
}
export default function HotelMap({dashboard=false,onOpen,mode='Mapa de Hospedagem',unit='',onUnitChange,cache}){
 const [units,U]=useState([]),[data,D]=useState(null),[selected,R]=useState(''),[error,E]=useState(''),[busy,B]=useState(false),[version,V]=useState(0),[extensions,X]=useState({}),[form,F]=useState({guest:'',arrival:'',departure:'',nightly:'',travel_reason_id:'',booking_channel_id:'',travel_reason_other:''});
 useEffect(()=>{
  let live=true;
  const key=unit||'';
  const entry=cache?.get(key);
  const hit=entry&&Date.now()-entry.at<=CACHE_TTL?entry:null;
  let pending=false;
  D(hit?.data||null); E('');
  if(hit?.data){U(hit.data.units||[]);}
  async function load(){
   if(pending)return;pending=true;
   try{
    const r=await fetch(`/api/portal/hotelaria?kind=operations&unit=${encodeURIComponent(unit)}&history=${mode==='Consumos'?'1':'0'}`,{cache:'no-store'});
    const d=await r.json();
    if(!r.ok){cache?.clear();throw Error(d.message||'Consulta indisponível.');}
    if(!live)return;
    U(d.units||[]);D(d);
    if(d.unit){cache?.set(d.unit,{data:d,at:Date.now()});}
    if(!unit&&d.unit)onUnitChange(d.unit);
   }catch(e){if(live){D(null);E(e.message);}}finally{pending=false;}
  }
  if(!hit)load();
  const refresh=()=>{const recent=cache?.get(key);if(!document.hidden&&(!recent||Date.now()-recent.at>CACHE_TTL))load();};
  document.addEventListener('visibilitychange',refresh);
  return()=>{live=false;document.removeEventListener('visibilitychange',refresh);};
 },[unit,version,cache]);
 const [filter,setFilter]=useState('all');
 const [period,P]=useState({arrival:'',departure:''});
 const periodMode=mode==='Mapa de disponibilidade';
 const rooms=data?.rooms||[], room=rooms.find(r=>r.id===selected), reservations=data?.reservations||[];
 const result=availability(rooms,reservations,period);
 const rate=data?.rates?.find(t=>t.active!==false&&t.category===room?.category);
 const [serviceItems,setServiceItems]=useState([]),[extensionServices,setExtensionServices]=useState({});
 const [override,O]=useState(false);
 const [quotation,QQ]=useState(null);
 const signature=(action,extra)=>JSON.stringify([unit,selected,action,extra]);
 const [variant,SV]=useState('');
 const [reservationOpen,setReservationOpen]=useState(false);
 const reservationDialog=useRef(null);
 const [reserveResult,setReserveResult]=useState(null);
 const [refreshQuote,setRefreshQuote]=useState(0);
 const variants=[...new Map((data?.daily_options||[])
  .filter(x=>x.category===room?.category&&x.occupancy===room?.occupancy_type)
  .map(x=>[x.variant||x.name,x])).entries()].sort((a,b)=>a[1].name.localeCompare(b[1].name,'pt-BR'));
 const quoteInput={arrival:form.arrival,departure:form.departure,rate_override:override,
  daily_variant:override?'':variant,nightly:override?form.nightly:undefined,service_items:serviceItems};
 const reserveKey=JSON.stringify(quoteInput);
 const quoteReady=reservationOpen&&data?.writable&&selected&&form.arrival&&form.departure>form.arrival&&serviceItems.every(i=>i.service_id&&Number(i.quantity)>0)
  &&(override?form.nightly!==''&&Number(form.nightly)>=0:!variants.length||variants.some(([id])=>id===variant));
 const currentQuote=reserveResult?.key===reserveKey&&reserveResult.room===selected?reserveResult:null;
 useEffect(()=>{
  const dialog=reservationDialog.current;
  if(reservationOpen&&dialog&&!dialog.open)dialog.showModal();
  return()=>{if(dialog?.open)dialog.close()};
 },[reservationOpen]);
 useEffect(()=>{
  if(!quoteReady)return;
  const controller=new AbortController();
  const timer=setTimeout(async()=>{
   try {
    const response=await fetch(`/api/portal/hotelaria?kind=operations&unit=${encodeURIComponent(unit)}`,{
     method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,
     body:JSON.stringify({action:'quote',room:selected,...JSON.parse(reserveKey)})
    });
    const result=await response.json();
    if(!controller.signal.aborted)setReserveResult({key:reserveKey,room:selected,
     data:response.ok?result:null,error:response.ok?null:result.message});
   } catch {
    if(!controller.signal.aborted)setReserveResult({key:reserveKey,room:selected,error:'Consulta tarifária indisponível.'});
   }
  },300);
  return()=>{clearTimeout(timer);controller.abort()};
 },[quoteReady,reserveKey,selected,unit,refreshQuote]);
 useEffect(()=>{O(false);SV('');F(f=>({...f,nightly:rate?String(rate.nightly):''}));},[selected,unit,rate?.nightly]);
 async function act(action,extra={}){if(busy)return;if(['reserve','quote'].includes(action)&&(!extra.arrival||!extra.departure||extra.departure<=extra.arrival||(extra.rate_override&&(extra.nightly===''||!Number.isFinite(Number(extra.nightly))||Number(extra.nightly)<0)))){E('Informe um período válido e uma diária válida.');return;}B(true);E('');const previousAt=cache?.get(unit)?.at||0;if(!action.startsWith('quote'))cache?.clear();try{const r=await fetch(`/api/portal/hotelaria?kind=operations&unit=${encodeURIComponent(unit)}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,room:selected,...extra})});const d=await r.json();if(!r.ok)throw Error(d.message);if(action.startsWith('quote')){QQ({...d,key:signature(action,extra)});return;}QQ(null);if(action==='extend'){setExtensionServices(items=>({...items,[extra.reservation]:[]}));}if(action==='reserve'){setReservationOpen(false);setReserveResult(null);setServiceItems([]);}if(d.room?.id===selected&&Array.isArray(d.reservations)&&data?.unit===unit){const next={...data,rooms:data.rooms.map(x=>x.id===selected?d.room:x),reservations:[...data.reservations.filter(x=>x.room_id!==selected),...d.reservations]};D(next);cache?.set(unit,{data:next,at:previousAt});}else V(v=>v+1);}catch(e){QQ(null);if(action==='reserve')setReserveResult(null);E(e.message)}finally{B(false)}}
 const button=(label,action,extra)=> <button type="button" disabled={busy} onClick={()=>act(action,extra)}>{label}</button>;
 return <section className="client-panel">{dashboard&&<h2>Dashboard do negócio</h2>}<label>Unidade <select disabled={busy} value={unit} onChange={e=>{QQ(null);onUnitChange(e.target.value);R('');setFilter('all')}}><option value="">Selecione a unidade</option>{units.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label>{error&&<p role="alert">{error}</p>}{!data&&!error&&<p>Carregando…</p>}{dashboard?<><div className="client-metrics">{Object.entries(states).map(([k,[label,color]])=><article key={k}><span>{label}</span><strong style={{color}}>{rooms.filter(r=>r.display_state===k).length}</strong></article>)}</div><button className="primary-button" onClick={onOpen}>Abrir Mapa de Hospedagem</button></>:<><div className="hotel-map-filters" aria-label="Filtrar apartamentos"><button type="button" aria-pressed={filter==='all'} onClick={()=>{setFilter('all');R('')}}>Todos <strong>{rooms.length}</strong></button>{Object.entries(states).filter(([k])=>k!=='unverified'||rooms.some(r=>r.display_state===k)).map(([k,[label,color]])=><button type="button" key={k} aria-pressed={filter===k} onClick={()=>{setFilter(filter===k?'all':k);R('')}}><i style={{background:color}}/><span>{label}</span><strong>{rooms.filter(r=>r.display_state===k).length}</strong></button>)}</div><div className="hotel-map-heading"><h3>Apartamentos</h3><span>{rooms.filter(r=>filter==='all'||r.display_state===filter).length} de {rooms.length}</span></div><div className="hotel-room-grid">{rooms.filter(r=>filter==='all'||r.display_state===filter).map(r=><button type="button" key={r.id} aria-pressed={selected===r.id} onClick={()=>{QQ(null);R(r.id)}} style={{background:states[r.display_state][1],color:r.display_state==='reserved'?'#422006':'white'}}><strong>▣ {r.name}</strong><span>{[r.accommodation_type,r.occupancy_type,r.category,r.floor].filter(Boolean).join(" · ")}</span><small>{states[r.display_state][0]}</small></button>)}</div>{data&&!rooms.some(r=>filter==='all'||r.display_state===filter)&&<p>Nenhum apartamento nesta situação.</p>}{periodMode&&<section className="client-panel"><h3>Consultar disponibilidade por período</h3><div className="inline-unit-form"><label>Entrada <input type="date" value={period.arrival} onChange={e=>P(p=>({...p,arrival:e.target.value}))}/></label><label>Saída <input type="date" min={period.arrival||undefined} value={period.departure} onChange={e=>P(p=>({...p,departure:e.target.value}))}/></label></div>{!result.valid?<p>Informe entrada e saída posteriores à entrada.</p>:<><p>Consulta indicativa dos registros carregados. A confirmação depende da validação no servidor.</p><div className="activity-list">{result.items.map(item=><div key={item.room.id}><div><strong>{item.room.name} · {item.label}</strong><small>{item.room.category}</small></div><button type="button" disabled={busy} onClick={()=>{R(item.room.id);F(f=>({...f,...period}));}}>Consultar apartamento</button></div>)}</div></>}</section>}{room&&<section className="client-panel"><h3>{room.name} · {states[room.display_state][0]}</h3>{data.writable&&<div>{room.state==='unverified'&&button('Confirmar quarto livre e limpo','initialize')}{room.state==='checkout'&&button('Encaminhar para limpeza','cleaning')}{['cleaning','maintenance'].includes(room.state)&&button('Confirmar liberação','release')}{room.state==='available'&&button('Bloquear para manutenção','maintenance')}</div>}{reservations.filter(b=>b.room_id===room.id).map(b=><article key={b.id}><p>{data.guests.find(g=>g.id===b.guest_id)?.name} · {b.arrival} a {b.departure} · {b.status} · Total: {money(b.tariff_total??(Number(b.nightly)*(Date.parse(b.departure)-Date.parse(b.arrival))/86400000))}</p>{b.tariff_nights?.length>0&&<details><summary>Ver composição contratada</summary>
 <QuoteDetails quote={{nights:b.tariff_nights,total:b.tariff_total,package_name:b.tariff_nights[0]?.package_name,package_charge:b.tariff_nights[0]?.package_charge}}/>
 </details>}<StayServices key={b.id+'services'} url={`/api/portal/hotelaria?kind=operations&unit=${encodeURIComponent(unit)}`}
 room={room.id} reservation={b} services={data.services||[]} writable={data.writable} canReverse={data.rateOverride}/>
 {data.writable&&<>{b.status==='reserved'&&<>{button('Check-in','checkin',{reservation:b.id})}{button('Cancelar reserva','cancel',{reservation:b.id})}</>}{b.status==='occupied'&&<>{button('Check-out','checkout',{reservation:b.id})}<label>Nova saída <input type="date" value={extensions[b.id]||''} onChange={e=>X(x=>({...x,[b.id]:e.target.value}))}/></label><ServiceItems items={extensionServices[b.id]||[]} services={data.services||[]} onChange={items=>setExtensionServices(values=>({...values,[b.id]:items}))}/>
 <button type="button" disabled={busy||(extensionServices[b.id]||[]).some(i=>!i.service_id||Number(i.quantity)<=0)||!extensions[b.id]||extensions[b.id]<=b.departure} onClick={()=>act('quote_extension',{reservation:b.id,departure:extensions[b.id],service_items:extensionServices[b.id]||[]})}>Cotar prorrogação</button>{quotation?.key===signature('quote_extension',{reservation:b.id,departure:extensions[b.id],service_items:extensionServices[b.id]||[]})&&<>{<QuoteDetails quote={quotation}/>}{button('Confirmar prorrogação','extend',{reservation:b.id,departure:extensions[b.id],service_items:extensionServices[b.id]||[],quote:quotation.quote})}</>}</>}</>}</article>)}{data.writable&&['available','occupied','checkout','cleaning'].includes(room.state)&&
 <button type="button" disabled={busy} onClick={()=>{E('');setReserveResult(null);setReservationOpen(true)}}>Nova reserva</button>}
 {reservationOpen&&<dialog className="hotel-guest-modal" ref={reservationDialog} onCancel={e=>{
  e.preventDefault();if(!busy){E('');setReservationOpen(false);}
 }}>
 <form onSubmit={e=>{e.preventDefault();if(quoteReady&&currentQuote?.data)act('reserve',{...form,...quoteInput,quote:currentQuote.data.quote})}}>
 <div className="hotel-modal-heading"><h3>Nova reserva · {room.name}</h3><button type="button" disabled={busy}
  onClick={()=>{E('');setReservationOpen(false)}} aria-label="Fechar reserva">×</button></div>
 {error&&<p role="alert">{error}</p>}{variants.length>0&&<label>Modalidade da diária<select required={!override} disabled={override} value={variant} onChange={e=>SV(e.target.value)}><option value="">Selecione</option>{variants.map(([id,item])=><option key={id} value={id}>{item.name}{id.startsWith('row:')?' · diária legada':''}</option>)}</select></label>}{data.rateOverride&&<label><input type="checkbox" checked={override} onChange={e=>{O(e.target.checked);if(!e.target.checked)F(f=>({...f,nightly:rate?String(rate.nightly):''}));}}/> Autorizar valor manual</label>}<label>Hóspede <select required value={form.guest} onChange={e=>F({...form,guest:e.target.value})}><option value="">Selecione</option>{data.guests.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>{[['travel_reason_id','Motivo da viagem','travel_reason'],['booking_channel_id','Canal da reserva','channel']].map(([k,label,kind])=><label key={k}>{label}<select value={form[k]||''} onChange={e=>F(f=>({...f,[k]:e.target.value}))}><option value="">Não informado</option>{(data.travelOptions||[]).filter(c=>c.kind===kind).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>)}{(data.travelOptions||[]).some(c=>c.id===form.travel_reason_id&&c.name.toLowerCase()==='outros')&&<label>Especifique o motivo<input required value={form.travel_reason_other} onChange={e=>F(f=>({...f,travel_reason_other:e.target.value}))}/></label>}{[['arrival','Entrada','date'],['departure','Saída','date'],...(override?[['nightly','Valor da diária manual','number']]:[])].map(([k,label,type])=><label key={k}>{label}<input required={k!=='nightly'||override} readOnly={k==='nightly'&&!override} type={type} min={type==='number'?0:undefined} step={type==='number'?'0.01':undefined} value={form[k]} onChange={e=>F({...form,[k]:e.target.value})}/></label>)}<ServiceItems items={serviceItems} services={data.services||[]} onChange={setServiceItems}/>{quoteReady&&!currentQuote&&!error&&<p role="status">Calculando cotação…</p>}
 {quoteReady&&currentQuote?.error&&<p role="alert">{currentQuote.error}</p>}
 {quoteReady&&currentQuote?.data&&<QuoteDetails quote={currentQuote.data}/>}
 {quoteReady&&(currentQuote?.error||error)&&<button type="button" disabled={busy} onClick={()=>{
  E('');setReserveResult(null);setRefreshQuote(v=>v+1);
 }}>Recalcular cotação</button>}
 <button disabled={busy||!quoteReady||!currentQuote?.data}>Confirmar reserva</button></form></dialog>}</section>}</>}</section>;
}
