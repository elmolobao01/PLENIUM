"use client";
import HotelPrecheckin from './hotel-precheckin';
import {RoomWork} from './hotel-work';
import {usePreparation} from './hotel-preparation';
import {missedArrivals,bookingForm,nextStay,shiftState,windowsForRoom,roomPeriod} from './hotel-booking-context.mjs';
import Hotelaria from './hotelaria';
import HotelActionDialog from './hotel-action-dialog';
import {RoomFeatureIcons} from './hotel-room-features';
import {useEffect,useRef,useState} from 'react';
const CACHE_TTL=30000;
import {ServiceItems,ServiceLines,StayServices} from './hotel-services';
import {GuestPicker,Companions,QuickGuest} from './hotel-guest-quick';
import {StayAccount} from './hotel-finance';
import HotelMapBoard,{localDate,localTime,stayStatus} from './hotel-map-board';
import HotelCalendar from './hotel-calendar';
import {historyLabel,mergeHistory} from './hotel-history.mjs';
import {addDay,calendarCell,blocksPeriod} from './hotel-calendar-model.mjs';
const states={available:['Disponível','#6B7280'],reserved:['Reservado','#EAB308'],occupied:['Ocupado','#16A34A'],checkout:['Check-out realizado','#2563EB'],cleaning:['Aguardando limpeza','#EA580C'],maintenance:['Manutenção','#DC2626'],unverified:['Situação não apurada','#64748b']};
const money=n=>Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const dateLabel=new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'});
import {policyText} from './hotel-stay-policy.mjs';
function QuoteDetails({quote,compact=false}) {
 const serviceNames=[...new Map(quote.nights.flatMap(n=>[...(n.services||[]),...(n.package_services||[])]).map(s=>[s.id,s.name])).values()];
 return <section aria-label="Composição tarifária da hospedagem">
  {quote.lodging_policy&&<p>{policyText(quote.lodging_policy)}</p>}{!compact&&<h4>Composição tarifária da hospedagem</h4>}
  <div className="hotel-table-scroll"><table><thead><tr>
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
  {quote.grand_total!=null&&<strong>Total com adicionais {money(quote.grand_total)}</strong>}
  {quote.stay_total!=null&&<p>Total da hospedagem {money(quote.stay_total)}</p>}
  {serviceNames.length>0&&<p>Serviços inclusos · {serviceNames.join(', ')}</p>}
  {quote.warnings?.length>0&&<ul>{quote.warnings.map(w=><li key={w.date}>{w.date} · {w.message}</li>)}</ul>}
 </section>;
}
function RoomHistory({events,room,unit,zone}){
 const [work,W]=useState([]),[page,P]=useState(0),[more,M]=useState(false),[error,E]=useState(''),[loading,L]=useState(true);
 useEffect(()=>{const c=new AbortController();L(true);E('');fetch('/api/portal/hotelaria?'+new URLSearchParams({kind:'operations',unit,roomHistory:room,page:String(page)}),{signal:c.signal,cache:'no-store'}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.message);if(!c.signal.aborted){W(old=>page?[...old,...d.events]:d.events);M(d.more);}}).catch(e=>{if(!c.signal.aborted)E(e.message);}).finally(()=>{if(!c.signal.aborted)L(false);});return()=>c.abort();},[room,unit,page]);
 const all=mergeHistory(events,work);
 return <div className="hotel-blocked-detail">{error&&<p role="alert">Histórico de ordens indisponível: {error}</p>}{loading&&<p>Consultando histórico…</p>}{all.length?<ol className="hotel-history-timeline">{all.map((e,i)=><li key={`${e.source}-${e.id||i}`}><strong>{historyLabel(e.action)}{e.order_title&&` · ${e.order_title}`}</strong><small>{new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:zone}).format(new Date(e.created_at))} · {e.actor_name||'Responsável não informado'}</small>{(e.detail?.reason||e.operation_detail?.reason)&&<p>{e.detail?.reason||e.operation_detail?.reason}</p>}</li>)}</ol>:!loading&&!error&&<p>Nenhum evento disponível.</p>}{more&&<button disabled={loading} onClick={()=>P(p=>p+1)}>Carregar mais eventos de ordens</button>}</div>;
}
function BlockedRoomPanel({room,unit,day,zone,events}){
 const [panel,setPanel]=useState(''),[orders,setOrders]=useState([]),[loading,setLoading]=useState(false),[failure,setFailure]=useState('');
 useEffect(()=>{
  if(panel!=='orders')return;
  const controller=new AbortController();setLoading(true);setFailure('');setOrders([]);
  (async()=>{try{
   const found=[];let page=0;
   const local=value=>new Intl.DateTimeFormat('sv-SE',{timeZone:zone}).format(new Date(value));
   while(true){
    const params=new URLSearchParams({kind:'work',area:'maintenance',unit,page:String(page)});
    const response=await fetch('/api/portal/hotelaria?'+params,{signal:controller.signal,cache:'no-store'});
    const result=await response.json();if(!response.ok)throw Error(result.message||'Consulta indisponível.');
    const rows=result.orders||[];
    found.push(...rows.slice(0,30).filter(o=>o.room_id===room.id&&o.block_from&&o.block_until&&local(o.block_from)<=day&&(o.block_until==='infinity'||Date.parse(o.block_until)<=Date.now()||local(o.block_until)>=day)));
    if(rows.length<=30)break;page++;
   }
   if(!controller.signal.aborted)setOrders(found);
  }catch(e){if(!controller.signal.aborted)setFailure(e.message);}finally{if(!controller.signal.aborted)setLoading(false);}})();
  return()=>controller.abort();
 },[panel,room.id,unit,day,zone]);
 const format=value=>value==='infinity'?'Sem previsão':value?new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:zone}).format(new Date(value)):'Não informado';
 return <section className="hotel-blocked-content">
  <div className="hotel-blocked-status"><span aria-hidden="true"/>Reservas bloqueadas por manutenção</div>
  <p>Estado físico atual · {states[room.state]?.[0]||"Não informado"}</p>
  <p className="hotel-room-meta">{[room.category,room.occupancy_type,room.accommodation_type,room.floor].filter(Boolean).join(' · ')} · Capacidade {room.capacity}</p>
  <div className="hotel-blocked-message" role="status"><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-7 7a2.1 2.1 0 0 1-3-3l7-7a6 6 0 0 1 7.9-7.9z"/></svg><div><strong>Bloqueio de manutenção vigente</strong><p>A acomodação está indisponível para reservas no período selecionado.</p></div></div>
  <div className="hotel-blocked-actions"><button type="button" aria-expanded={panel==='orders'} onClick={()=>setPanel(panel==='orders'?'':'orders')}>Consultar ordem de serviço</button><button type="button" aria-expanded={panel==='history'} onClick={()=>setPanel(panel==='history'?'':'history')}>Histórico operacional</button></div>
  {panel==='orders'&&<div className="hotel-blocked-detail">{loading?<p>Consultando ordem de serviço…</p>:failure?<p role="alert">{failure}</p>:orders.length?orders.map(o=><article key={o.id}><strong>{o.title}</strong><p>{o.details?.description||'Sem descrição registrada.'}</p><p>Início: {format(o.block_from)} · Previsão: {format(o.block_until)}</p><p>{({waiting:'Aguardando atendimento',scheduled:'Programada',running:'Em execução',inspection:'Aguardando inspeção',rework:'Retrabalho',suspended:'Suspensa',materials:'Aguardando materiais',provider:'Aguardando prestador'})[o.status]||'Ordem em aberto'}</p></article>):<p>Nenhuma ordem vinculada ao período foi localizada. Consulte a equipe de manutenção.</p>}</div>}
  {panel==='history'&&<RoomHistory events={events} room={room.id} unit={unit} zone={zone}/>}
 </section>;
}
export default function HotelMap({reservationsOnly=false,dashboard=false,onOpen,mode='Mapa de Hospedagem',unit='',onUnitChange,cache,onGuestSaved}){
 const [quickWork,setQuickWork]=useState(null);
 const [sendPreparation,preparationDialog]=usePreparation(unit);
 const [units,U]=useState([]),[data,D]=useState(null),[selected,R]=useState(''),[error,E]=useState(''),[busy,B]=useState(false),[version,V]=useState(0),[extensions,X]=useState({}),[form,F]=useState({guest:'',arrival:'',departure:'',nightly:'',adults:1,children:0});
 useEffect(()=>{
  let live=true;
  const key=unit||'';
  const entry=cache?.get(key);
  const hit=entry&&Date.now()-entry.at<=CACHE_TTL?entry:null;
  let pending=false;
  D(hit?.data||null); E('');
  if(hit?.data){U(hit.data.units||[]);}
  async function load(background=false){
   if(pending)return;pending=true;
   try{
    const r=await fetch(`/api/portal/hotelaria?kind=operations&unit=${encodeURIComponent(unit)}&history=${['Consumos','Check-out','Fechamento financeiro'].includes(mode)?'1':'0'}&compactGuests=1`,{cache:'no-store'});
    const d=await r.json();
    if(!r.ok){cache?.clear();throw Error(d.message||'Consulta indisponível.');}
    if(!live||background&&roomDialog.current?.open)return;
    U(d.units||[]);D(d);E("");
    if(d.unit){cache?.set(d.unit,{data:d,at:Date.now()});}
    if(!unit&&d.unit)onUnitChange(d.unit);
   }catch(e){if(live&&!background){D(null);E(e.message);}}finally{pending=false;}
  }
  load();
  const refresh=()=>{const recent=cache?.get(key);if(!document.hidden&&(!recent||Date.now()-recent.at>CACHE_TTL))load(true);};
  const timer=setInterval(()=>{if(!document.hidden&&!roomDialog.current?.open)load(true)},30000);
  document.addEventListener('visibilitychange',refresh);
  return()=>{live=false;clearInterval(timer);document.removeEventListener('visibilitychange',refresh);};
 },[unit,version,cache,mode]);
 const [filter,setFilter]=useState('all');
 const referenceMap=!dashboard&&mode==='Mapa de Hospedagem';
 const periodMode=mode==='Mapa de disponibilidade';
 const reception=mode==='Recepção';
 const [receptionAction,setReceptionAction]=useState('');
 const [receptionMessage,setReceptionMessage]=useState('');
 const [receptionRegistration,setReceptionRegistration]=useState(false);
 const consumeRoom=useRef(null);
 const workMode=['Limpeza e Governança','Manutenção'].includes(mode);
 const rooms=data?.rooms||[], room=rooms.find(r=>r.id===selected), reservations=data?.reservations||[];
 const [serviceItems,setServiceItems]=useState([]),[extensionServices,setExtensionServices]=useState({});
 const [override,O]=useState(false);
 const [quotation,QQ]=useState(null);
 const signature=(action,extra)=>JSON.stringify([unit,selected,action,extra]);
 const [variant,SV]=useState('');
 const [agreement,setAgreement]=useState(null);
 const [reservationOpen,setReservationOpen]=useState(false);
 const reservationDialog=useRef(null);
 const [reserveResult,setReserveResult]=useState(null);
 const [refreshQuote,setRefreshQuote]=useState(0);
 const [companions,setCompanions]=useState([]),[payer,setPayer]=useState('');
 const [overrideReason,setOverrideReason]=useState('');
 const [quickGuest,setQuickGuest]=useState(null);
 const [commercial,setCommercial]=useState(null);
 const [earlyTime,ET]=useState(''),[earlyReason,ER]=useState('');
 const [immediate,setImmediate]=useState(false),[editing,setEditing]=useState(null);
 const [events,setEvents]=useState([]);
 const [adjust,J]=useState(null);
 const shiftPending=useRef(false);
 const [incident,NI]=useState(null);
 const roomDialog=useRef(null);
 const [agendaId,setAgendaId]=useState(null);
 const zone=data?.policy?.timezone||'America/Bahia';
 const [calendarDay,setCalendarDay]=useState(null);
 const today=data?.today||new Intl.DateTimeFormat('sv-SE',{timeZone:zone}).format(new Date());
 const blockedOn=(candidate,day)=>{if(!candidate)return false;const cell=calendarCell(candidate,[],day,today,zone);return cell.state==='maintenance'||!!cell.blocked;};
 const selectedBlocked=!!room&&(periodMode&&calendarDay?blockedOn(room,calendarDay):!!room.work?.blocked||room.state==='maintenance'||blockedOn(room,today));
 const mapMode=periodMode||referenceMap||!mode;
 const focusDay=periodMode?calendarDay:today;
 const period=roomPeriod(room,reservations,focusDay,today,zone,periodMode);
 const roomDisplay=selectedBlocked?'maintenance':mapMode?period.state:room?.display_state;
 const agenda=mapMode&&period.free&&agendaId&&reservations.find(b=>b.room_id===selected&&b.status==='reserved'&&b.id===agendaId);
 const focused=agenda||period.booking;
 const roomRows=reservations.filter(b=>b.room_id===selected&&(!mapMode||b.id===focused?.id));
 if(referenceMap&&!reservationsOnly&&!workMode){
  for(const past of missedArrivals(room,reservations,today)){
   if(!roomRows.some(row=>row.id===past.id))roomRows.push(past);
  }
 }
 const activeStay=roomRows.find(b=>b.status==="occupied");
 const rangeBlocked=!!room&&!!form.arrival&&form.departure>form.arrival&&(
  blocksPeriod(room,form.arrival,form.departure,today,zone)||(!room.work?.blocks?.length&&room.state==='maintenance'));

 useEffect(()=>{
  const dialog=roomDialog.current;
  if(selected&&dialog&&!dialog.open)dialog.showModal();
  if(!selected&&dialog?.open)dialog.close();
 },[selected,!!room]);
 useEffect(()=>{
  if(!selected||!unit)return;
  const controller=new AbortController();
  detailRequest.current=controller;setEvents([]);J(null);NI(null);
  fetch(`/api/portal/hotelaria?kind=operations&unit=${encodeURIComponent(unit)}`,{
   method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json'},
   body:JSON.stringify({action:'room_detail',room:selected})
  }).then(async response=>{
   const detail=await response.json();if(!response.ok)throw Error(detail.message);
   if(controller.signal.aborted)return;
   if(detail.room?.id!==selected||!Array.isArray(detail.reservations))throw Error('Detalhes incompletos. Atualize o mapa.');
   setEvents(detail.events||[]);
   D(prev=>prev&&({...prev,rooms:prev.rooms.map(x=>x.id===selected?{...x,...detail.room}:x),
    reservations:[...prev.reservations.filter(r=>r.room_id!==selected),...detail.reservations]}));
  }).catch(e=>{if(!controller.signal.aborted)E(e.message)});
  return()=>controller.abort();
 },[selected,unit]);
 const dirtyBooking=useRef(false);
 const revision=useRef(0);
 const detailRequest=useRef(null);
 function clearDraft(){
  dirtyBooking.current=false;revision.current++;setAgreement(null);
  E('');QQ(null);setReserveResult(null);setCommercial(null);setImmediate(false);setEditing(null);
  setServiceItems([]);setCompanions([]);setPayer('');ET('');ER('');SV('');O(false);
  setOverrideReason('');setQuickGuest(null);setRefreshQuote(v=>v+1);
 }
 function closeBooking(force=false){
  if(!force&&(busy||quickGuest||dirtyBooking.current&&!window.confirm('Descartar alterações da reserva?')))return;
  clearDraft();F(bookingForm(today));setReservationOpen(false);
 }
 function openReservation(booking=null,day=null,end=null){
  clearDraft();
  const initial=bookingForm(today,day,booking);
  F(end&&end>initial.arrival?{...initial,departure:end}:initial);
  if(booking){
   setEditing(booking.id);setCompanions(booking.occupancy_snapshot?.companions||[]);setPayer(booking.occupancy_snapshot?.payer||'');
   SV(booking.tariff_nights?.[0]?.daily_variant||'');
  }
  setReservationOpen(true);
 }
 const upcoming=nextStay(reservations,selected,today,editing);
 const shiftRow=adjust&&reservations.find(x=>x.id===adjust.reservation&&x.room_id===selected);
 const shift=shiftRow&&shiftState(shiftRow,adjust.kind);
 const windows=windowsForRoom(room,reservations,today).filter(h=>!mapMode||h.id!==period.booking?.id||!!h.until_at);
 const hasAgenda=windows.some(h=>h.status==='reserved');
 const nextWindow=windows.find(h=>h.departure>focusDay);
 const newButton=data?.writable&&!selectedBlocked&&!workMode&&!agenda&&
  (mapMode?period.free:!activeStay&&!period.booking&&period.state!=='pending'&&['available','checkout','cleaning'].includes(room?.state));
 const [,tickHolds]=useState(0);
 useEffect(()=>{
  const expiry=Math.min(...(room?.holds||[]).map(h=>Date.parse(h.until_at)).filter(t=>t>Date.now()));
  if(!Number.isFinite(expiry))return;
  const timer=setTimeout(()=>tickHolds(v=>v+1),Math.min(2147483647,expiry-Date.now()+50));
  return ()=>clearTimeout(timer);
 },[room,windows.length]);
 const when=t=>Number.isFinite(Date.parse(t))?new Date(t).toLocaleString('pt-BR',{timeZone:zone}):'Não registrado';
 const feeMode=m=>({fixed:'Valor fixo',hour:'Valor por hora',free:'Sem cobrança',percent:'Percentual da diária'})[m]||'Não registrado';
 const guests=data?.guests||[];
 const nights=Math.max(0,(Date.parse(form.departure)-Date.parse(form.arrival))/86400000||0);
 const capacityOk=Number(form.adults)>=1&&Number(form.children)>=0&&Number(form.adults)+Number(form.children)<=Number(room?.capacity);
 const optionsKey=JSON.stringify([unit,selected,form.arrival,form.departure,form.adults,form.children,editing]);
 const optionReady=reservationOpen&&data?.writable&&selected&&nights>0&&capacityOk&&!rangeBlocked;
 const offers=commercial?.key===optionsKey?commercial:null;
 const variants=offers?.options||[];
 const selectedOffer=variants.find(o=>o.id===variant);
 const conflict=!override&&selectedOffer?.arrival_conflict;
 const agreementKey=JSON.stringify([optionsKey,variant,form.guest,immediate,override,conflict]);
 useEffect(()=>{setAgreement(null)},[agreementKey]);
 const agreed=agreement?.key===agreementKey?agreement:null;
 const canAgree=!!conflict&&data?.rateOverride&&!editing&&!immediate;
 const quoteInput={...(canAgree&&agreed?.review?{agreed_entry:{time:agreed.time,reason:agreed.reason.trim()}}:{}),arrival:form.arrival,departure:form.departure,guest:form.guest,
  adults:form.adults,children:form.children,immediate,immediate_time:immediate?earlyTime:undefined,immediate_reason:immediate?earlyReason:undefined,edit_reservation:editing,companions:companions.filter(g=>g.id),payer,
  rate_override:override,daily_variant:override?'':variant,nightly:override?form.nightly:undefined,
  override_reason:override?overrideReason:undefined,service_items:serviceItems};
 const reserveKey=JSON.stringify(quoteInput);
 const quoteReady=optionReady&&(!conflict||(canAgree&&agreed?.review))&&form.guest&&serviceItems.every(i=>i.service_id&&Number(i.quantity)>0)
  &&(override?form.nightly!==''&&Number(form.nightly)>=0&&overrideReason.trim():!!selectedOffer);
 useEffect(()=>{
  if(!optionReady)return;
  const controller=new AbortController();
  const timer=setTimeout(async()=>{
   try{
    const [unitId,roomId,arrival,departure,adults,children,edit_reservation]=JSON.parse(optionsKey);
    const response=await fetch(`/api/portal/hotelaria?kind=operations&unit=${encodeURIComponent(unitId)}`,{
     method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,
     body:JSON.stringify({action:'quote_options',room:roomId,arrival,departure,adults,children,edit_reservation})
    });
    const result=await response.json();
    if(!controller.signal.aborted)setCommercial({key:optionsKey,...result,
     error:response.ok&&Array.isArray(result.options)?null:(result.message||'Falha ao consultar as diárias no servidor.')});
   }catch{if(!controller.signal.aborted)setCommercial({key:optionsKey,error:'Consulta de diárias indisponível.'});}
  },300);
  return()=>{clearTimeout(timer);controller.abort();};
 },[optionReady,optionsKey,refreshQuote]);
 function openNewGuest(after,guest){
  setQuickGuest({guest,after});
 }
 function rememberGuest(guest){
  D(current=>({...current,guests:[...(current.guests||[]).filter(g=>g.id!==guest.id),guest]
    .sort((x,y)=>x.name.localeCompare(y.name,'pt-BR'))}));
 }
 function saveQuickGuest(guest){
  rememberGuest(guest);
  cache?.clear();
  quickGuest.after(guest);
  setQuickGuest(null);
 }
 const currentQuote=reserveResult?.key===reserveKey&&reserveResult.room===selected?reserveResult:null;
 useEffect(()=>{
  const dialog=reservationDialog.current;
  if(reservationOpen&&dialog&&!dialog.open)dialog.showModal();
  return()=>{if(dialog?.open)dialog.close()};
 },[reservationOpen,selected]);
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
     data:response.ok?result:null,error:response.ok?null:(result.message||'Falha ao consultar a cotação no servidor.')});
   } catch {
    if(!controller.signal.aborted)setReserveResult({key:reserveKey,room:selected,error:'Consulta tarifária indisponível.'});
   }
  },300);
  return()=>{clearTimeout(timer);controller.abort()};
 },[quoteReady,reserveKey,selected,unit,refreshQuote]);
 
 const [cancellation,setCancellation]=useState(null);
 useEffect(()=>setCancellation(null),[selected,unit]);
 const [consumeRequest,setConsumeRequest]=useState(0);
 const [accountRevision,refreshAccount]=useState(0);
 const [serviceBusy,setServiceBusy]=useState(false);
 const [destination,setDestination]=useState('');
 const [roomAction,setRoomAction]=useState(null);
 useEffect(()=>{
  setDestination('');setRoomAction(null);
  setConsumeRequest(selected&&consumeRoom.current===selected?1:0);
  consumeRoom.current=null;
 },[selected,unit]);
 function openAction(action){E('');setRoomAction(action);}
 function regularize(id,stay){
  if(!data.canComplete){E('Solicite a regularização a um gestor ou recepcionista autorizado.');return}
  setQuickGuest({guest:{id},stay,after:g=>{
   D(prev=>({...prev,reservations:prev.reservations.map(x=>x.guest_id===id?{...x,registration_state:g.registration_state}:x)}));
   E('Cadastro regularizado. Confirme o check-in na reserva.');
  }});
 }
 async function act(action,extra={}){if(busy||serviceBusy||shiftPending.current)return;if(['reserve','quote'].includes(action)&&(!extra.arrival||!extra.departure||extra.departure<=extra.arrival||(extra.rate_override&&(extra.nightly===''||!Number.isFinite(Number(extra.nightly))||Number(extra.nightly)<0)))){E('Informe um período válido e uma diária válida.');return;}B(true);E('');const previousAt=cache?.get(unit)?.at||0;if(!action.startsWith('quote'))cache?.clear();try{if(action==='adjust_schedule')shiftPending.current=true;if(action==='adjust_schedule'&&!extra.confirmation){
 const res=await fetch('/api/portal/hotelaria?kind=operations&unit='+encodeURIComponent(unit),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...extra,action,room:selected,preview:true})});
 const d=await res.json();if(!res.ok||!d.fee)throw Error(d.message||'Prévia indisponível.');
 if(d.operation==='cancel'&&extra.mode!=='cancel')throw Error('Para restaurar o horário contratado, use Cancelar autorização.');
 J({...extra,review:d});return;
 }
 detailRequest.current?.abort();
 const r=await sendPreparation('/api/portal/hotelaria?kind=operations&unit='+encodeURIComponent(unit),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...extra,action,room:selected})});const d=await r.json();if(!r.ok&&d.guestId&&action==='reserve'&&extra.immediate&&data.rateOverride){setQuickGuest({guest:{id:d.guestId},complete:true,after:()=>E('Cadastro atualizado. Confirme novamente a entrada imediata.')});return}if(!r.ok&&d.guestId&&action==='checkin')return regularize(d.guestId,extra.reservation);if(!r.ok)throw Error(d.message);if(action.startsWith('quote')){QQ({...d,key:signature(action,extra)});return;}QQ(null);if(action==='transfer_room'&&d.destination){R(d.destination);V(v=>v+1);return;}if(action==='adjust_schedule')refreshAccount(v=>v+1);if(action==='cancel')setCancellation(null);if(d.events)setEvents(d.events);J(null);NI(null);if(action==='extend'){setRoomAction(null);setExtensionServices(items=>({...items,[extra.reservation]:[]}));}if(action==='reserve'){if(periodMode)setCalendarDay(extra.arrival);setAgendaId(null);closeBooking(true);}if(d.room?.id===selected&&Array.isArray(d.reservations)&&data?.unit===unit){const next={...data,rooms:data.rooms.map(x=>x.id===selected?d.room:x),reservations:[...data.reservations.filter(x=>x.room_id!==selected),...d.reservations]};D(next);cache?.set(unit,{data:next,at:0});}else V(v=>v+1);}catch(e){QQ(null);if(action==='adjust_schedule')J(v=>v&&({...v,review:null}));if(action==='reserve')setReserveResult(null);E(e.message)}finally{shiftPending.current=false;B(false)}}
 const button=(label,action,extra)=> <button type="button" disabled={busy} onClick={()=>act(action,extra)}>{label}</button>;
 const [accountFooter,setAccountFooter]=useState(null);
 const stayAccount=(b,fixedActions=false)=><StayAccount fixedActions={fixedActions} footerTarget={accountFooter} roomBusy={busy||serviceBusy} roomError={error} refreshAccount={accountRevision} key={b.id+'account'} unit={unit} reservation={b} guests={guests} writable={data.writable}
 manage={data.rateOverride} opened={['Check-out','Fechamento financeiro'].includes(mode)||(reception&&receptionAction==='checkout')}
 onCheckout={notes=>act('checkout',{reservation:b.id,notes})} onNewGuest={openNewGuest}
 onOccupancy={occupancy_snapshot=>{
  D(current=>({...current,reservations:current.reservations.map(r=>r.id===b.id?{...r,occupancy_snapshot}:r)}));
  cache?.clear();
 }}/>;
 const renewalForm=booking=>{
  const departure=extensions[booking.id]||'';
  const items=extensionServices[booking.id]||[];
  const request={reservation:booking.id,departure,service_items:items};
  const quote=quotation?.key===signature('quote_extension',request)?quotation:null;
  return <>
   <label>Nova saída <input type="date" value={departure} onChange={e=>X(dates=>({...dates,[booking.id]:e.target.value}))}/></label>
   <ServiceItems items={items} services={data.services||[]}
    onChange={next=>setExtensionServices(values=>({...values,[booking.id]:next}))}/>
   <button type="button" disabled={busy||departure<=booking.departure||items.some(item=>!item.service_id||Number(item.quantity)<=0)}
    onClick={()=>act('quote_extension',request)}>Cotar prorrogação</button>
   {quote&&<>
    <QuoteDetails quote={quote}/>
    {button('Confirmar prorrogação','extend',{...request,quote:quote.quote})}
   </>}
  </>;
 };

 const pendingCheckin=booking=>booking.status==='reserved'&&data?.today&&
  booking.arrival<=data.today&&booking.departure>data.today;
 const receptionRooms=receptionAction==='reserve'
  ?rooms.filter(candidate=>['available','checkout','cleaning'].includes(candidate.state)&&!candidate.work?.blocked&&!blockedOn(candidate,today))
  :rooms.filter(candidate=>reservations.some(booking=>booking.room_id===candidate.id&&
   (receptionAction==='checkin'?pendingCheckin(booking):booking.status==='occupied')));
 function selectReceptionRoom(id){
  E('');QQ(null);
  if(receptionAction==='consume')consumeRoom.current=id;
  R(id);
  if(receptionAction==='reserve')openReservation();
 }

 return <section className={`client-panel hotel-map-panel${referenceMap?' hotel-map-reference':''}`}>
 {preparationDialog}
 {dashboard&&<h2>Dashboard do negócio</h2>}<label className="hotel-map-unit">Unidade <select disabled={busy} value={unit} onChange={e=>{QQ(null);onUnitChange(e.target.value);R('');setFilter('all');setReceptionAction('');setReceptionMessage('')}}><option value="">Selecione a unidade</option>{units.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label>{error&&<p role="alert">{error}</p>}{!data&&!error&&<p>Carregando…</p>}{dashboard?<><div className="client-metrics">{Object.entries(states).map(([k,[label,color]])=><article key={k}><span>{label}</span><strong style={{color}}>{rooms.filter(r=>r.display_state===k).length}</strong></article>)}</div><button className="primary-button" onClick={onOpen}>Abrir Mapa de Hospedagem</button></>:<>
 {data?.unit&&!rooms.length&&<p role="status">Não há acomodações disponíveis no cadastro desta unidade. Confira Cadastros → Acomodações com o gestor antes de reservar.</p>}
 {reception&&data?.writable&&unit&&<section className="hotel-reception-actions" aria-label="Ações da recepção">
  <div className="hotel-actions">
   <button type="button" className="primary-button" disabled={busy} onClick={()=>{
    setReceptionMessage('');setReceptionAction('');
    setReceptionRegistration(true);
   }}>Cadastrar cliente</button>
   {[['consume','Registrar consumo'],['reserve','Nova reserva'],['checkin','Check-in'],['checkout','Check-out']].map(([key,label])=>
    <button type="button" key={key} className="ghost-button" disabled={busy} aria-pressed={receptionAction===key}
     onClick={()=>{E('');setReceptionMessage('');setReceptionAction(key);}}>{label}</button>)}
  </div>
  {receptionMessage&&<p role="status">{receptionMessage}</p>}
  {receptionAction&&<div className="hotel-reception-rooms">
   <h3>Selecione a acomodação</h3>
   {!receptionRooms.length&&<p>Nenhuma acomodação para esta ação.</p>}
   {receptionRooms.map(candidate=><div key={candidate.id}>
    <strong>{candidate.name}{candidate.category&&` · ${candidate.category}`}{receptionAction==='checkin'&&' · Check-in pendente'}</strong>
    <button type="button" className="ghost-button" disabled={busy} onClick={()=>selectReceptionRoom(candidate.id)}
     aria-label={`Selecionar acomodação ${candidate.name}`}>Selecionar</button>
   </div>)}
  </div>}
 </section>}
 {reception&&data&&!data.writable&&<p>Seu perfil tem acesso de consulta.</p>}
 {periodMode&&data&&<HotelCalendar data={data} busy={busy} onCell={(candidate,day)=>{
  E('');QQ(null);R(candidate.id);setCalendarDay(day);setAgendaId(null);
 }}/>}
 {!reception&&!periodMode&&<HotelMapBoard data={data} states={states} selected={selected}
  onRoom={id=>{
   E('');QQ(null);setAgendaId(null);R(id);
  }} reference={referenceMap}
  filter={filter} onFilter={setFilter} mode={mode}/>}
 {room&&<dialog className={`hotel-guest-modal hotel-room-dialog${selectedBlocked?' hotel-blocked-dialog':''}`} ref={roomDialog} onCancel={e=>{e.preventDefault();if(!busy){R('');}}} aria-labelledby="hotel-room-dialog-title">
 <div className="hotel-modal-heading"><h3 id="hotel-room-dialog-title">Acomodação {room.name}{!selectedBlocked&&` · ${roomDisplay==='pending'?'Pré-reserva vigente':states[roomDisplay]?.[0]||''}`}</h3>
  <button type="button" aria-label="Fechar acomodação" onClick={()=>{R('');E('')}} disabled={busy}>×</button></div>
 {selectedBlocked?<BlockedRoomPanel key={`${room.id}-${calendarDay||today}`} room={room} unit={unit} day={periodMode&&calendarDay?calendarDay:today} zone={zone} events={events}/>:<>
 <section className="hotel-room-content"><p className="hotel-room-meta">{[room.category,room.occupancy_type,room.accommodation_type,room.floor].filter(Boolean).join(' · ')} · capacidade {room.capacity}</p>
 <RoomFeatureIcons items={room.room_features} details/>
 {!reservationsOnly&&!workMode&&data.writable&&data.canOpenWork&&<div className="hotel-actions">
  <button type="button" disabled={busy||!!room.work?.cleaning||!!room.work?.inspection} onClick={()=>setQuickWork({area:'cleaning',unit,roomId:room.id})}>Limpeza</button>
  <button type="button" disabled={busy} onClick={()=>setQuickWork({area:'maintenance',unit,roomId:room.id})}>Manutenção</button>
 </div>}
 {quickWork&&quickWork.unit===unit&&quickWork.roomId===room.id&&<RoomWork {...quickWork} onClose={()=>setQuickWork(null)} onSaved={()=>{setQuickWork(null);cache?.clear();R('');V(n=>n+1)}}/>}
 {periodMode&&calendarDay&&<p>Dia selecionado · {localDate(calendarDay)}</p>}
 {newButton&&<div className="hotel-actions"><button type="button" className="primary-button" disabled={busy||serviceBusy} onClick={()=>openReservation(null,periodMode?calendarDay:null)}>{windows.some(h=>h.online)?'Nova reserva em período livre':mapMode&&hasAgenda?'Nova reserva':'Reserva'}</button></div>}
 {!!windows.length&&<aside className="stay-conditions"><strong>Agenda da acomodação</strong>
 {windows.map((h,i)=><p key={h.id||i}>
 {h===nextWindow&&<strong>Próxima indisponibilidade · </strong>}<b>{h.online?[h.online.selecting?'Seleção online':'Pré-reserva online',h.online.guest,h.online.variant].filter(Boolean).join(' · '):h.until_at?'Pré-reserva vigente':'Reserva confirmada'}</b> · {localDate(h.arrival)} às {localTime(h.planned_checkin_at,zone,h.lodging_policy?.checkin||'—')} até {localDate(h.departure)} às {localTime(h.planned_checkout_at,zone,h.lodging_policy?.checkout||'—')}
 <br/>Preparação · {h.lodging_policy?.cleaning_minutes??h.cleaning_minutes??'Não informada'} min
 {h.until_at&&' · Retenção até '+when(h.until_at)}{h.online&&!h.online.selecting&&<><br/>Somente consulta. A confirmação é feita em Hospedagem → Pré-reservas.</>}
 {mapMode&&period.free&&h.id&&!h.until_at&&<button type="button" className="ghost-button" disabled={busy||serviceBusy} onClick={()=>{E('');setCancellation(null);setAgendaId(h.id)}}>Consultar reserva de {localDate(h.arrival)}</button>}
 </p>)}</aside>}
 {agenda&&<button type="button" className="ghost-button" disabled={busy||serviceBusy} onClick={()=>{E('');setCancellation(null);setAgendaId(null)}}>Voltar à acomodação</button>}
 {error&&<p role="alert">{error}</p>}
 {room.work?.cleaning&&<p>Atividade aberta em Limpeza e Governança.</p>}
 {room.work?.inspection&&<p>Inspeção pendente.</p>}
 {selectedBlocked?<p role="status">Bloqueio de manutenção vigente no período selecionado. Consulte a ordem no menu Manutenção.</p>:room.work?.maintenance&&<p>Ordem de manutenção aberta.</p>}
 {room.operations?.expected_at&&<p>Liberação estimada às {localTime(room.operations.expected_at,zone)}.</p>}
 {!workMode&&data.writable&&<div className="hotel-actions">
  {room.state==='unverified'&&button('Confirmar livre e limpa','initialize')}
  {room.state==='checkout'&&button('Encaminhar para limpeza','cleaning')}
  {room.state==='cleaning'&&<p>Execute a atividade pelo menu Limpeza e Governança.</p>}
  
  {room.state==='maintenance'&&<p>Execute a ordem pelo menu Manutenção.</p>}
  {room.state==='maintenance'&&room.operations?.completed_at&&button('Encaminhar para limpeza','cleaning')}
  {['cleaning','maintenance'].includes(room.state)&&<>
   <button type="button" onClick={()=>NI({action:'room_incident',reason:'',blocking:false})}>Registrar ocorrência</button>
   {room.state==='maintenance'&&<button type="button" onClick={()=>NI({action:'maintenance_progress',reason:'',blocking:false})}>Registrar andamento</button>}
   {room.operations?.blocked&&<button type="button" onClick={()=>NI({action:'resolve_incident',reason:''})}>Resolver ocorrência</button>}
   {room.operations?.completed_at&&!room.operations?.blocked&&!room.work?.cleaning&&!room.work?.inspection&&!room.work?.maintenance&&button('Liberar acomodação','release')}
  </>}
 </div>}
 {incident&&<form className="hotel-guest-fields" onSubmit={e=>{e.preventDefault();act(incident.action,incident)}}>
  <label>Detalhes<input required maxLength={500} value={incident.reason} onChange={e=>NI({...incident,reason:e.target.value})}/></label>
  {incident.action!=='resolve_incident'&&<label className="hotel-inline-check"><input type="checkbox" checked={incident.blocking} onChange={e=>NI({...incident,blocking:e.target.checked})}/> Impede liberação</label>}
  <button className="primary-button" disabled={busy}>Registrar</button>
 </form>}
 {workMode?<p>Gerencie as atividades e ordens na fila do respectivo setor.</p>:<>{!!roomRows.length&&<h4>{agenda?"Reserva agendada":"Hospedagem e reservas da acomodação"}</h4>}
 {referenceMap&&room.unresolvedBookings===null&&<p role="alert">Não foi possível consultar todas as entradas pendentes. Atualize o mapa.</p>}
{roomRows.map(b=>{
 const missed=b.status==='reserved'&&!!today&&b.departure<=today;
 const total=b.tariff_total??(Number(b.nightly)*(Date.parse(b.departure)-Date.parse(b.arrival))/86400000);
 const guestName=b.guest_name||data.guests.find(g=>g.id===b.guest_id)?.name||'Hóspede titular';
 return <article className="hotel-stay-card" key={b.id}>
  {missed&&<aside className="stay-conditions"><strong>Período encerrado sem check-in</strong>
   <p>Se a estadia foi adiada, edite as datas. Em caso de não comparecimento, confira a conta antes de cancelar e informe o motivo. Se houve hospedagem, solicite a conferência da recepção.</p></aside>}
  <header className="hotel-stay-header">
   <div><h5>{guestName} {b.originLabel&&<small> · {b.originLabel}</small>} {b.registration_state==='pre'&&<mark>Pré-cadastro</mark>}</h5><span>{stayStatus[b.status]||'Situação não informada'}</span></div>
   <div><small>Total da hospedagem</small><strong>{Number.isFinite(Number(total))?money(total):'—'}</strong></div>
  </header>
  <dl className="hotel-stay-dates">
   <div><dt>Entrada</dt><dd>{localDate(b.arrival)} às {localTime(b.planned_checkin_at,b.lodging_policy?.timezone||zone,data?.policy?.checkin)}</dd></div>
   <div><dt>Saída</dt><dd>{localDate(b.departure)} às {localTime(b.planned_checkout_at,b.lodging_policy?.timezone||zone,data?.policy?.checkout)}</dd></div>
   <div><dt>Ocupação</dt><dd>{Number(b.occupancy_snapshot?.adults||1)+Number(b.occupancy_snapshot?.children||0)} hóspede(s)</dd></div>
   {b.tariff_nights?.[0]?.daily_name&&<div><dt>Diária</dt><dd>{b.tariff_nights[0].daily_name}</dd></div>}
  </dl>
  {b.lodging_policy&&<section className="stay-conditions"><strong>Condições contratadas</strong><p>{policyText(b.lodging_policy,false)}</p></section>}
  {b.tariff_nights?.length>0&&<details className="hotel-stay-disclosure"><summary>Composição contratada</summary>
   <div className="hotel-stay-disclosure-body">
    <QuoteDetails compact quote={{nights:b.tariff_nights,total,package_name:b.tariff_nights[0]?.package_name,package_charge:b.tariff_nights[0]?.package_charge}}/>
   </div>
  </details>}
 <StayServices key={b.id+'services'} url={`/api/portal/hotelaria?kind=operations&unit=${encodeURIComponent(unit)}`}
 room={room.id} reservation={b} services={data.services||[]} writable={data.writable} canReverse={data.canReverseService??data.rateOverride}
 consumeRequest={b.id===activeStay?.id?consumeRequest:0} roomBusy={busy}
 onMutation={()=>{refreshAccount(value=>value+1);cache?.clear();}} onBusyChange={setServiceBusy}/>
 {b.status!=='occupied'&&b.status!=='reserved'&&stayAccount(b)}
 {data.writable&&['early','late'].map(kind=>shiftState(b,kind)).filter(Boolean).map(a=>
 <button key={a.kind} type="button" className="ghost-button" disabled={busy||serviceBusy} onClick={()=>{E('');J({reservation:b.id,kind:a.kind,time:'',reason:'',mode:a.active||!a.editable?'inspect':'change'})}}>{a.title}</button>)}
 {b.status==='reserved'&&data.canPrecheckin&&<HotelPrecheckin key={unit+b.id} incomplete={b.registration_state==="pre"} unit={unit} reservation={b.id} refresh={state=>{cache?.clear();D(prev=>prev&&({...prev,reservations:prev.reservations.map(row=>row.id===b.id?{...row,precheckin_state:state}:row)}))}}/>} {b.status==='reserved'&&<div className="hotel-reservation-actions">{!reservationsOnly&&stayAccount(b)}{data.writable&&<><button type="button" disabled={busy||serviceBusy} onClick={()=>openReservation(b)}>Editar reserva</button>{cancellation?.reservation===b.id?<form className="hotel-cancellation-panel" onSubmit={e=>{
  e.preventDefault();
  if(cancellation.reason.trim())act('cancel',{reservation:b.id,confirmed:true,reason:cancellation.reason.trim()});
 }}>
  <h5>Confirmar cancelamento da reserva</h5>
  <label>Justificativa do cancelamento<textarea placeholder="Informe o motivo do cancelamento" required maxLength={500} rows={3} disabled={busy}
   value={cancellation.reason} onChange={e=>setCancellation({...cancellation,reason:e.target.value})}/></label>
  <div className="hotel-actions">
   <button type="button" disabled={busy} onClick={()=>setCancellation(null)}>Manter reserva</button>
   <button type="submit" className="primary-button" disabled={busy||!cancellation.reason.trim()}>Confirmar cancelamento</button>
  </div>
 </form>:<button type="button" disabled={busy} onClick={()=>setCancellation({reservation:b.id,reason:''})}>Cancelar reserva</button>}{!missed&&!reservationsOnly&&(!mapMode||pendingCheckin(b))&&(!reception||receptionAction!=='checkin'||pendingCheckin(b))&&<div className="hotel-reservation-primary">{!activeStay&&!room.operations?.blocked&&!room.work?.cleaning&&!room.work?.inspection&&!room.work?.blocked&&!['maintenance','cleaning','unverified','occupied','checkout'].includes(calendarCell(room,[],today,today,zone).state)?<button type="button" className="primary-button" disabled={busy||serviceBusy} onClick={()=>b.registration_state==='pre'?regularize(b.guest_id,b.id):act('checkin',{reservation:b.id})}>Realizar check-in</button>:<span>Check-in indisponível: pendência operacional.</span>}</div>}</>}</div>}</article>})}{activeStay&&<div className="hotel-occupied-actions" key={activeStay.id}>
  {data.writable&&roomAction==='transfer'&&<HotelActionDialog title="Mudar quarto" busy={busy||serviceBusy} onClose={()=>setRoomAction(null)}>
   {error&&<p role="alert">{error}</p>}
   <form className="hotel-stay-disclosure-body hotel-guest-fields" onSubmit={e=>{
    e.preventDefault();if(destination)act('transfer_room',{reservation:activeStay.id,destination});
   }}>
    <label>Quarto de destino<select required value={destination} onChange={e=>setDestination(e.target.value)}>
     <option value="">Selecione</option>
     {rooms.filter(candidate=>candidate.id!==room.id&&candidate.state==='available'&&candidate.display_state==='available')
      .map(candidate=><option key={candidate.id} value={candidate.id}>{candidate.name} · {candidate.category}</option>)}
    </select></label>
    <button className="primary-button" disabled={busy||serviceBusy||!destination}>Confirmar mudança</button>
   </form>
  </HotelActionDialog>}
  {data.writable&&roomAction==='renewal'&&<HotelActionDialog title="Adicionar diária" busy={busy||serviceBusy} onClose={()=>setRoomAction(null)}>
   {error&&<p role="alert">{error}</p>}
   {renewalForm(activeStay)}
  </HotelActionDialog>}
  {stayAccount(activeStay,true)}
 </div>}


 </>}
 </section>
 {!workMode&&activeStay&&data.writable&&<footer ref={setAccountFooter} className="hotel-room-payment-footer" aria-label="Ações da conta da hospedagem">
  <button type="button" className="ghost-button" disabled={busy||serviceBusy} onClick={()=>openAction('transfer')}>Mudar quarto</button>
  <button type="button" className="ghost-button" disabled={busy||serviceBusy} onClick={()=>openAction('renewal')}>Adicionar diária</button>
  <button type="button" className="ghost-button" disabled={busy||serviceBusy} onClick={()=>setConsumeRequest(value=>value+1)}>Registrar consumo</button>
 </footer>}</>}
 </dialog>}
 {shift&&<HotelActionDialog guard closeLabel="Fechar" title={shift.title+' · '+room.name} busy={busy} error={error} onClose={()=>{J(null);E('')}} footer={adjust.mode==='inspect'?shift.editable&&<>
 <button type="button" className="primary-button" disabled={busy} onClick={()=>J({...adjust,mode:'change',time:shift.time})}>Alterar autorização</button>
 <button type="button" className="ghost-button shift-revoke" disabled={busy} onClick={()=>J({...adjust,mode:'cancel',time:shift.slot})}>Cancelar autorização</button></>:<button form="shift-request" className="primary-button" disabled={busy||serviceBusy}>{adjust.review?(adjust.mode==='cancel'?'Confirmar cancelamento':'Confirmar autorização'):'Verificar disponibilidade e valor'}</button>}>
 <section className="stay-conditions shift-summary">
 <strong>Contratado · {shift.slot} · Limite de {shift.policy[shift.kind+'_minutes']} min</strong>
 <p>{feeMode(shift.policy[shift.kind+'_mode']||'free')} · {shift.policy.admin_required?'Exige Administrador ou Gestor':'Autorização operacional'}</p>
 {shift.active&&<><b>Autorizado · {shift.time}</b>
 {shift.last&&<p>{(shift.last.fee||shift.last).minutes??'—'} min · Adicional vigente {((shift.last.fee||shift.last).total!=null)?money((shift.last.fee||shift.last).total):'não registrado'}<br/>{shift.last.reason} · {shift.last.actor_name||shift.last.operator||'Operador histórico não identificado'} · {when(shift.last.at)}</p>}</>}
 {!shift.editable&&<p>Entrada realizada. Autorização disponível apenas para consulta.</p>}
 </section>
 {!!shift.history.length&&<details className="shift-history"><summary>Histórico das alterações ({shift.history.length})</summary>
 {[...shift.history].reverse().map((h,i)=><article key={i}>
 <strong>{({grant:'Autorização',change:'Alteração',cancel:'Cancelamento'})[h.operation]||'Registro de horário'} · {localTime(h.time,shift.policy.timezone||zone,'—')}</strong>
 <small>{when(h.at)} · {h.actor_name||h.operator||'Operador histórico não identificado'}</small>
 <span>{h.reason}</span>{h.delta!=null&&<b>Ajuste na conta · {money(h.delta)}</b>}</article>)}</details>}
 {adjust.mode!=='inspect'&&<form id="shift-request" className="hotel-guest-fields" onSubmit={e=>{
  e.preventDefault();
  if(!adjust.reason.trim()){E('Informe a justificativa para continuar.');return}
  const {review,...request}=adjust;
  if(review&&review.operation==='cancel'&&adjust.mode!=='cancel'){E('Use Cancelar autorização para restabelecer o horário contratado.');return}
  act('adjust_schedule',{...request,confirmation:review?.confirmation});
 }}>
 <label>{adjust.mode==='cancel'?'Restabelecer horário contratado':'Novo horário'}<input type="time" required disabled={busy||adjust.mode==='cancel'} value={adjust.time} onChange={e=>{E('');J({...adjust,time:e.target.value,review:null})}}/></label>
 <label>Justificativa<textarea rows={3} required maxLength={500} disabled={busy} value={adjust.reason} onChange={e=>{E('');J({...adjust,reason:e.target.value,review:null})}}/></label>
 {shift.policy.exceptions&&adjust.mode!=='cancel'&&<label><input type="checkbox" checked={!!adjust.exceptional} disabled={busy} onChange={e=>J({...adjust,exceptional:e.target.checked,review:null})}/> Solicitar exceção à gestão</label>}
 {adjust.review&&<div className="shift-amounts" role="status">{adjust.mode==='cancel'&&<p>Confirme o cancelamento para restabelecer o horário de {shift.slot}.</p>}<strong>Disponibilidade verificada · {adjust.review.fee.minutes} min · {money(adjust.review.fee.total)}</strong>
 <p>Anterior {money(adjust.review.previous)} · Ajuste na conta {money(adjust.review.delta)}</p>
 <p>{adjust.review.fee.terms} {adjust.review.fee.base!=null&&'Base '+money(adjust.review.fee.base)}</p>
 {adjust.review.delta<0&&<p>Os pagamentos serão preservados. Não haverá devolução automática.</p>}</div>}
 </form>}</HotelActionDialog>}
 {room&&reservationOpen&&<dialog key={revision.current} className="hotel-guest-modal hotel-reservation-modal" ref={reservationDialog} onCancel={e=>{
  e.preventDefault();if(!busy&&!quickGuest){closeBooking();}
 }}>
 <form autoComplete="off" onChangeCapture={()=>dirtyBooking.current=true} onSubmit={e=>{e.preventDefault();if(quoteReady&&currentQuote?.data?.quote)act('reserve',{...quoteInput,quote:currentQuote.data.quote})}}>
  <div className="hotel-modal-heading"><h3>{editing?'Editar reserva':'Reserva'} · {room.name}</h3>
   <button type="button" disabled={busy} onClick={()=>{closeBooking();}} aria-label="Fechar reserva">×</button>
  </div>
  <div className="hotel-reservation-body">
  {error&&<p role="alert">{error}</p>}
  <section><h4>Acomodação</h4><dl className="hotel-folio-totals">
   {[['Identificação',room.name],['Tipo',room.accommodation_type],['Categoria',room.category],['Tipo de ocupação da acomodação',room.occupancy_type],
     ['Capacidade',room.capacity],['Pavimento',room.floor]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value??'—'}</dd></div>)}
  </dl></section>
  {!editing&&upcoming&&<aside className="stay-conditions"><strong>Próxima reserva agendada</strong>
  <p>{localDate(upcoming.arrival)} às {localTime(upcoming.planned_checkin_at,zone,upcoming.lodging_policy?.checkin)} até {localDate(upcoming.departure)} às {localTime(upcoming.planned_checkout_at,zone,upcoming.lodging_policy?.checkout)}</p>
  {((prep)=>Number.isFinite(prep)&&<p>Preparação · {prep} min {Number.isFinite(Date.parse(upcoming.planned_checkin_at))&&' · Saída recomendada até '+new Intl.DateTimeFormat('pt-BR',{timeZone:zone,dateStyle:'short',timeStyle:'short'}).format(new Date(Date.parse(upcoming.planned_checkin_at)-prep*60000))}</p>)(currentQuote?.data?.lodging_policy?.cleaning_minutes??selectedOffer?.lodging_policy?.cleaning_minutes)}
  {!selectedOffer&&!currentQuote?.data&&<small>O intervalo de preparação depende da tarifa escolhida.</small>}</aside>}
  {!editing&&<details><summary>Consultar outras acomodações</summary>
  <p>Selecione para consultar o período informado. A troca inicia outra reserva.</p>
  {rooms.filter(r=>r.id!==selected&&Number(r.capacity)>=Number(form.adults)+Number(form.children)&&!r.work?.blocked).map(r=><button type="button" className="ghost-button" key={r.id} disabled={busy} onClick={()=>{
   if(dirtyBooking.current&&!confirm('Trocar acomodação e manter apenas as datas?'))return;
   if(periodMode){setCalendarDay(form.arrival);setAgendaId(null)}R(r.id);openReservation(null,form.arrival,form.departure);
  }}>{r.name} · {r.category}</button>)}</details>}
  <section><h4>Dados da hospedagem</h4>
   <small>{selectedOffer?.lodging_policy&&!override?policyText(selectedOffer.lodging_policy):'Confira os horários na cotação.'}</small>
   <GuestPicker unit={unit} guests={guests} onSelect={rememberGuest} excluded={companions.map(g=>g.id)} value={form.guest} onChange={guest=>{F(f=>({...f,guest}));setPayer('');}}/>
   <div className="hotel-actions">
    <button type="button" onClick={()=>openNewGuest(g=>F(f=>({...f,guest:g.id})))}>Cadastrar novo hóspede</button>
    {form.guest&&<button type="button" onClick={()=>openNewGuest(g=>F(f=>({...f,guest:g.id})),guests.find(g=>g.id===form.guest))}>Atualizar hóspede</button>}
   </div>
   {!reservationsOnly&&!editing&&room.state==='available'&&data?.today&&(!periodMode||form.arrival===data.today)&&<label className="hotel-inline-check">
    <input type="checkbox" checked={immediate} onChange={event=>{
     setImmediate(event.target.checked);
     if(event.target.checked){
      F(current=>({...current,arrival:data.today}));
      ET(localTime(new Date().toISOString(),zone));
      ER('');
     }
    }}/> Fazer check-in agora
   </label>}
   <div className="hotel-guest-fields">
    {[['arrival','Entrada'],['departure','Saída']].map(([key,label])=><label key={key}>{label}<input required type="date"
     value={form[key]} readOnly={key==='arrival'&&immediate} onChange={e=>F(f=>({...f,[key]:e.target.value}))}/></label>)}
    {[['adults','Adultos',1],['children','Crianças',0]].map(([key,label,min])=><label key={key}>{label}<input required
     type="number" min={min} max={room.capacity} value={form[key]} onChange={e=>F(f=>({...f,[key]:e.target.value}))}/></label>)}
    <p>{nights} noite(s) · {(Number(form.adults)||0)+(Number(form.children)||0)} hóspede(s)</p>
   </div>
   {!capacityOk&&<p role="alert">A acomodação admite até {room.capacity} pessoa(s), somando adultos e crianças.</p>}
   {immediate&&earlyTime<((!override&&selectedOffer?.lodging_policy?.checkin)||data?.policy?.checkin||'14:00')&&<div className="hotel-guest-fields">
    <label>Entrada antecipada<input type="time" value={earlyTime} onChange={e=>ET(e.target.value)}/></label>
    <label>Justificativa<input maxLength={500} value={earlyReason} onChange={e=>ER(e.target.value)}/></label>
   </div>}
   <details><summary>Acompanhantes e responsável financeiro</summary>
    <Companions unit={unit} excluded={[form.guest]} guests={guests.filter(g=>g.id!==form.guest)} value={companions} onChange={setCompanions}
     onNew={openNewGuest} max={Number(form.adults)+Number(form.children)-1}/>
    <GuestPicker label="Responsável financeiro" unit={unit} restricted
     guests={[...guests.filter(g=>g.id===form.guest),...companions.filter(g=>g.id).map(g=>({id:g.id,name:g.name||guests.find(x=>x.id===g.id)?.name||'Acompanhante'}))]}
     value={payer} onChange={setPayer}/>
    {!payer&&<small>Na ausência de seleção, o responsável é o titular.</small>}
  </details>
  </section>
  <section><h4>Diárias disponíveis</h4>
   {!optionReady&&<p>Informe entrada, saída e ocupação para consultar.</p>}
   {optionReady&&!offers&&<p role="status">Consultando diárias…</p>}
   {optionReady&&offers?.error&&<p role="alert">{offers.error}</p>}
   {optionReady&&<p><small>Categoria da acomodação: {room.category||'Não informada'}
    {offers?.occupancy&&` · Ocupação tarifária: ${offers.occupancy}`}</small></p>}
   {optionReady&&offers&&!offers.error&&!variants.length&&<ul role="status" className="hotel-rate-issues">
      {(offers.issues?.length?[...new Set(offers.issues)]:['Nenhuma modalidade com preço válido foi retornada.']).map(issue=><li key={issue}>{issue}</li>)}
   </ul>}
   {optionReady&&offers?.error&&<button type="button" className="ghost-button" onClick={()=>{setCommercial(null);setRefreshQuote(v=>v+1)}}>Consultar novamente</button>}
   {!override&&variants.map(o=>{
    const included=[...new Set(o.nights.flatMap(n=>[...(n.services||[]),...(n.package_services||[])].map(i=>i.name)))];
    const nightlyPrices=[...new Set(o.nights.map(n=>`${n.tariff_name||'Diária'}: ${money(n.base??n.amount)}`))];
    const warnings=[...new Set((o.warnings||[]).map(w=>w.message))];
    return <label className="hotel-rate-option" key={o.id}>
     <input type="radio" name="hotel-variant" value={o.id} checked={variant===o.id} onChange={()=>SV(o.id)}/>
     <span><strong>{o.name}</strong><small>{o.nights.length} noite(s){o.package_name&&` · ${o.package_name}`}</small>
      {o.arrival_conflict&&<small>Entrada às {o.arrival_conflict.original} em conflito · saída anterior às {o.arrival_conflict.exit}</small>}
      {included.length>0&&<small>Inclusos: {included.join(', ')}</small>}
      {nightlyPrices.length>0&&<small>Valores por noite · {nightlyPrices.join(' · ')}</small>}
      {warnings.length>0&&<small>{warnings.join(' · ')}</small>}</span>
     <strong>{money(o.total)}</strong>
    </label>;
   })}
   {conflict&&<aside className="stay-conditions">
    <strong>Ajustar entrada · {selectedOffer.name} · {money(selectedOffer.total)}</strong>
    <p>Entrada da tarifa às {conflict.original}. A reserva anterior termina às {conflict.exit} de {localDate(form.arrival)}.
     {' '}Preparação de {conflict.required} min, com liberação prevista para {conflict.ready}.</p>
    {!canAgree?<p role="alert">{immediate?'Desmarque a hospedagem imediata para negociar uma nova reserva.':'Ajuste disponível para Administrador ou Gestor em nova reserva.'}</p>:<>
     <p>Combine a nova entrada com o hóspede. O valor da diária permanece o mesmo. O check-in depende da liberação da acomodação.</p>
     <div className="hotel-guest-fields">
      <label>Entrada combinada<input type="time" min={conflict.exit} value={agreed?.time||''} disabled={busy}
       onChange={e=>setAgreement({key:agreementKey,time:e.target.value,reason:agreed?.reason||''})}/></label>
      <label>Justificativa do ajuste<input type="text" maxLength={500} value={agreed?.reason||''} disabled={busy}
       onChange={e=>setAgreement({key:agreementKey,time:agreed?.time||'',reason:e.target.value})}/></label>
     </div>
     {agreed?.time&&agreed.time<conflict.exit&&<p role="alert">A entrada não pode ocorrer antes das {conflict.exit}.</p>}
     {!form.guest&&<p>Selecione o hóspede titular para revalidar.</p>}
     <button type="button" className="ghost-button" disabled={busy||!form.guest||!agreed?.time||agreed.time<conflict.exit||!agreed.reason.trim()}
      onClick={()=>{E('');setReserveResult(null);setAgreement({...agreed,review:true});setRefreshQuote(v=>v+1)}}>Revalidar disponibilidade</button>
     {agreed?.review&&currentQuote?.data&&<p role="status">Entrada revalidada às {agreed.time}. Confira a cotação e confirme a reserva.</p>}
    </>}
   </aside>}
   {variants.length>0&&!!offers?.issues?.length&&<details><summary>Detalhes da disponibilidade</summary><ul>{[...new Set(offers.issues)].map(issue=><li key={issue}>{issue}</li>)}</ul></details>}
   {data.rateOverride&&<label className="hotel-inline-check"><input type="checkbox" checked={override} onChange={e=>O(e.target.checked)}/> Alteração manual excepcional</label>}
   {override&&<div className="hotel-guest-fields">
    <label>Valor por diária<input required type="number" min="0" step=".01" value={form.nightly} onChange={e=>F(f=>({...f,nightly:e.target.value}))}/></label>
    <label>Justificativa<input required maxLength={500} value={overrideReason} onChange={e=>setOverrideReason(e.target.value)}/></label>
   </div>}
  </section>
  <ServiceItems items={serviceItems} services={data.services||[]} onChange={setServiceItems}/>
  {rangeBlocked&&<p role="alert">O período selecionado possui bloqueio de manutenção.</p>}
 {quoteReady&&!currentQuote&&!error&&<p role="status">Calculando cotação…</p>}
 {quoteReady&&currentQuote?.error&&<p role="alert">{currentQuote.error}</p>}
 {quoteReady&&currentQuote?.data&&<QuoteDetails quote={currentQuote.data}/>}
 {selectedOffer&&!form.guest&&!override&&<details><summary>Composição das diárias selecionadas</summary><QuoteDetails quote={selectedOffer}/></details>}
 {quoteReady&&(currentQuote?.error||error)&&<button type="button" disabled={busy} onClick={()=>{
  E('');setReserveResult(null);setRefreshQuote(v=>v+1);
 }}>Recalcular cotação</button>}
 </div>
 <div className="hotel-modal-footer">
  {currentQuote?.data&&<strong>Total {money(currentQuote.data.grand_total??currentQuote.data.total)}</strong>}
  {editing&&<button type="button" className="ghost-button" disabled={busy} onClick={()=>{closeBooking();}}>Voltar sem salvar</button>}
  <button className="primary-button" disabled={busy||!quoteReady||!currentQuote?.data?.quote} >{editing?'Salvar alteração':'Confirmar reserva'}</button>
 </div></form></dialog>}</>}
 {receptionRegistration&&unit&&<Hotelaria kind="guests" guestModalUnit={unit}
  onClose={()=>setReceptionRegistration(false)} onSaved={(kind,guest)=>{
   onGuestSaved?.(kind);
   if(guest){rememberGuest(guest);setReceptionMessage(`Cliente ${guest.name} cadastrado.`);}
  }}/>}
 {quickGuest&&<QuickGuest unit={unit} guest={quickGuest.guest} stay={quickGuest.stay} complete={quickGuest.complete} onClose={()=>setQuickGuest(null)} onSaved={saveQuickGuest}/>}
 </section>;
}
