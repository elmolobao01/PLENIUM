"use client";
import {precheckinLabel} from '../../lib/precheckin-status.mjs';
import {conflict} from './hotel-stay-policy.mjs';
import {floorOrder} from './hotel-floor.mjs';
import {RoomFeatureIcons} from './hotel-room-features';
import {useEffect,useState} from 'react';

const dayMs=86400000;
const offset=(day,n)=>new Date(Date.parse(day)+n*dayMs).toISOString().slice(0,10);
export const localDate=value=>value?.split('-').reverse().join('/')||'—';
export const stayStatus={reserved:'Reservada',occupied:'Ocupada',checkout:'Check-out realizado',cancelled:'Cancelada'};
export function localTime(value,timezone,fallback){
 if(!value)return fallback||'—';
 return new Intl.DateTimeFormat('pt-BR',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:timezone}).format(new Date(value));
}
const fields=[['floor','Pavimento'],['category','Categoria'],['occupancy_type','Ocupação'],['accommodation_type','Tipo']];
function localDay(zone,now){
 return new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
}
export default function HotelMapBoard({data,states,selected,onRoom,filter,onFilter,reference=false,mode,informative=false}){
 const [criteria,C]=useState({});
 const [clock,NC]=useState(()=>new Date());
 useEffect(()=>{const timer=setInterval(()=>NC(new Date()),30000);return()=>clearInterval(timer);},[]);
 const zone=data?.policy?.timezone||'America/Bahia';
 const today=localDay(zone,clock),tomorrow=offset(today,1);
 const pending=room=>room.holds?.some(h=>Date.parse(h.until_at)>clock&&h.arrival<=today&&h.departure>today);
 if(data?.rooms?.some(pending))states={...states,pending:['Pré-reserva','#6941a5']};
 const byRoom=new Map();
 for(const booking of data?.reservations||[]){
  if(!['reserved','occupied'].includes(booking.status))continue;
  const list=byRoom.get(booking.room_id)||[];
  list.push(booking);byRoom.set(booking.room_id,list);
 }
 const guestNames=new Map((data?.guests||[]).map(g=>[g.id,g.name]));
 const rows=(data?.rooms||[]).map(room=>{
  if(pending(room)&&room.display_state==='available'&&!room.work?.blocked)room={...room,display_state:'pending'};
  const stays=byRoom.get(room.id)||[];
  const active=stays.find(b=>b.status==='occupied');
  const next=stays.filter(b=>b.status==='reserved').sort((a,b)=>a.arrival.localeCompare(b.arrival))[0];
  const actualMinute=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,hour:'2-digit',minute:'2-digit'}).format(clock);
  const overdue=active&&(active.planned_checkout_at?Date.parse(active.planned_checkout_at)<clock:
   (active.departure<today||active.departure===today&&actualMinute>(data?.policy?.checkout||'12:00')));
  const noShow=next&&next.arrival<=today&&(next.planned_checkin_at?Date.parse(next.planned_checkin_at)<clock:
   (next.arrival<today||actualMinute>(data?.policy?.checkin||'14:00')));
  const cleaningLate=room.state==='cleaning'&&room.operations?.expected_at&&!room.operations?.completed_at
   &&Date.parse(room.operations.expected_at)<clock;
  const horizon=offset(today,Number(next?.lodging_policy?.notice_days||data?.policy?.notice_days||7));
  const labels=[];
  const ordered=stays.filter(s=>['reserved','occupied'].includes(s.status)).sort((x,y)=>x.arrival.localeCompare(y.arrival));
  if(ordered.some((s,i)=>i>0&&conflict(ordered[i-1],s)))labels.push(['risk','Intervalo de preparação insuficiente']);
  if(next?.planned_checkin_at&&next.arrival<=horizon)labels.push(['entry','Entrada prevista · '+localTime(next.planned_checkin_at,zone)]);
  if(active?.planned_checkout_at)labels.push(['exit','Saída prevista · '+localTime(active.planned_checkout_at,zone)]);
  for(const h of room.holds||[])if(Date.parse(h.until_at)>clock)labels.push(['pending',(h.online?(h.online.selecting?'Seleção online · ':'Pré-reserva online · ')+(h.online.guest||'Solicitação em andamento')+' · ':'Pré-reserva · ')+localDate(h.arrival)+' a '+localDate(h.departure)]);
  if(room.work?.inspection)labels.push(['risk','Inspeção pendente']);
  if(room.work?.cleaning)labels.push(['risk','Atividade de limpeza']);
  if(room.work?.blocked)labels.push(['risk','Bloqueio de manutenção']);
  else if(room.work?.maintenance)labels.push(['risk','Ordem de manutenção']);
  if(next?.arrival===today)labels.push(['entry','Check-in hoje']);
  else if(next?.arrival===tomorrow)labels.push(['entry','Reserva amanhã']);
  else if(next?.arrival>tomorrow&&next.arrival<=horizon)labels.push(['entry',`Reserva em ${(Date.parse(next.arrival)-Date.parse(today))/dayMs} dias`]);
  if(overdue)labels.push(['risk','Check-out atrasado']);
  else if(active?.departure===today)labels.push(['exit','Saída hoje']);
  else if(active?.departure===tomorrow)labels.push(['exit','Saída amanhã']);
  if(next&&active?.departure===next.arrival)labels.push(['entry','Nova entrada após saída']);
  if(noShow)labels.push(['risk','Check-in pendente']);
  if(room.state==='maintenance'&&next?.arrival<=horizon)labels.push(['risk','Manutenção com reserva']);
  if(cleaningLate)labels.push(['risk','Limpeza atrasada']);
  if(next&&next.arrival<=tomorrow&&(overdue||cleaningLate||room.operations?.blocked||
   room.operations?.expected_at&&next.planned_checkin_at&&Date.parse(room.operations.expected_at)>Date.parse(next.planned_checkin_at)))
   labels.push(['risk','Risco na liberação']);
  return {room,active,next,labels,overdue,stays};
 });
 const eventFilters=[
  ['entry-today','Entradas hoje',r=>r.stays.some(b=>b.status==='reserved'&&b.arrival===today)],
  ['exit-today','Saídas hoje',r=>r.active?.departure===today],
  ['entry-tomorrow','Entradas amanhã',r=>r.stays.some(b=>b.status==='reserved'&&b.arrival===tomorrow)],
  ['exit-tomorrow','Saídas amanhã',r=>r.stays.some(b=>b.departure===tomorrow)],
  ['overdue','Saídas atrasadas',r=>r.overdue]
 ];
 const checkin=mode==='Check-in',ongoing=mode==='Hospedagens em andamento',checkout=mode==='Check-out';
 const governance=mode==='Limpeza e Governança', maintenance=mode==='Manutenção';
 const queue=checkin||ongoing||checkout;
 const dueArrival=booking=>booking.status==='reserved'&&booking.arrival<=today&&booking.departure>today;
 const dueExit=r=>!!r.active&&(r.overdue||r.active.departure<=today);
 const queueRows=governance?rows.filter(r=>['checkout','cleaning'].includes(r.room.state)).sort((a,b)=>(a.next?.arrival||'9999').localeCompare(b.next?.arrival||'9999')):maintenance?rows.filter(r=>r.room.state==='maintenance'||r.room.state==='available'):checkin?rows.filter(r=>r.stays.some(dueArrival)):queue?rows.filter(r=>r.active):rows;
 const filters=governance?[
 ['all','Todas as atividades',()=>true],
 ['checkout','A encaminhar',r=>r.room.state==='checkout'],
 ['waiting','Aguardando limpeza',r=>r.room.state==='cleaning'&&!r.room.operations?.started_at&&!r.room.operations?.completed_at],
 ['running','Em limpeza',r=>r.room.state==='cleaning'&&!!r.room.operations?.started_at&&!r.room.operations?.completed_at],
 ['completed','Aguardando liberação',r=>r.room.state==='cleaning'&&!!r.room.operations?.completed_at],
 ['blocked','Com impedimento',r=>!!r.room.operations?.blocked],
 ['urgent','Entrada hoje ou amanhã',r=>!!r.next&&r.next.arrival<=tomorrow],
 ]:maintenance?[
 ['all','Todas',()=>true],
 ['maintenance','Em manutenção',r=>r.room.state==='maintenance'&&!r.room.operations?.completed_at],
 ['completed','Concluída / a encaminhar',r=>r.room.state==='maintenance'&&!!r.room.operations?.completed_at],
 ['blocked','Com impedimento',r=>r.room.state==='maintenance'&&!!r.room.operations?.blocked],
 ['available','Disponíveis para intervenção',r=>r.room.state==='available'],
 ['urgent','Reserva próxima',r=>r.room.state==='maintenance'&&!!r.next&&r.next.arrival<=offset(today,Number(r.next.lodging_policy?.notice_days||data?.policy?.notice_days||7))],
 ]:checkin?[
  ['all','Check-ins pendentes',()=>true],
  ['entry-today','Entradas hoje',r=>r.stays.some(b=>dueArrival(b)&&b.arrival===today)],
  ['entry-past','Entradas anteriores',r=>r.stays.some(b=>dueArrival(b)&&b.arrival<today)],
 ]:checkout?[
  ['all','Saídas pendentes',dueExit],
  ['overdue','Saídas atrasadas',r=>r.overdue],
  ['all-occupied','Todas as hospedagens ativas',()=>true],
 ]:ongoing?[
  ['all','Em andamento',()=>true],
  ...eventFilters.filter(([id])=>['exit-today','exit-tomorrow','overdue'].includes(id)),
 ]:[['all','Todos',()=>true],...Object.entries(states).map(([key,[name]])=>[key,name,r=>(r.room.work?.blocked&&r.room.display_state==='available'?'maintenance':r.room.display_state)===key]),...eventFilters];
 const statusFilters=reference?filters.filter(([id])=>!eventFilters.some(([event])=>event===id)):filters;
 const match=filters.find(x=>x[0]===filter)?.[2]||filters[0][2];
 const view=queueRows.filter(r=>match(r)&&fields.every(([key])=>!criteria[key]||r.room[key]===criteria[key])&&
  (!criteria.name||r.room.name.toLocaleLowerCase('pt-BR').includes(criteria.name.toLocaleLowerCase('pt-BR'))));
 const queueEmpty=checkin?'Nenhum check-in pendente.':ongoing?'Nenhuma hospedagem em andamento.':'Nenhuma saída pendente.';
 const floors=[...new Set(view.map(r=>r.room.floor||'Sem pavimento'))].sort(floorOrder);
 if(governance||maintenance)return <>
  <div className="hotel-map-filters" aria-label="Indicadores operacionais">{filters.map(([id,label,test])=><button key={id} type="button" aria-pressed={filter===id} onClick={()=>onFilter(id)}>{label} <strong>{queueRows.filter(test).length}</strong></button>)}</div>
  <label>Pesquisar acomodação <input type="search" value={criteria.name||''} onChange={e=>C({...criteria,name:e.target.value})}/></label>
  <div className="hotel-table-scroll"><table><thead><tr><th>Acomodação</th><th>Atividade</th><th>Próxima entrada</th><th>Previsão de liberação</th><th>Alertas</th><th>Ação</th></tr></thead><tbody>{view.map(({room,next,labels})=>{
   const op=room.operations||{};
   const status=room.state==='checkout'?'A encaminhar para limpeza':room.state==='available'?'Disponível para intervenção':op.completed_at?'Concluída — aguarda liberação':room.state==='maintenance'?'Em manutenção':op.started_at?'Em limpeza':'Aguardando limpeza';
   return <tr key={room.id}><td><strong>{room.name}</strong><small> {room.floor||''}</small></td><td>{status}</td><td>{next?`${localDate(next.arrival)} · ${localTime(next.planned_checkin_at,zone,data?.policy?.checkin)}`:'—'}</td><td>{op.expected_at?localTime(op.expected_at,zone):'—'}</td><td>{op.blocked&&<strong>Liberação bloqueada. </strong>}{labels.map(([kind,label])=><div key={label}>{label}</div>)}</td><td><button type="button" className="ghost-button" onClick={()=>onRoom(room.id)}>Abrir</button></td></tr>;
  })}</tbody></table></div>{!view.length&&<p>Nenhuma acomodação corresponde aos filtros.</p>}
 </>;
 return <>
  <div className="hotel-map-filters" aria-label="Indicadores e filtros do mapa">
   {statusFilters.map(([key,label,test])=><button key={key} type="button" aria-pressed={filter===key} onClick={()=>onFilter(filter===key?'all':key)}>
    {states[key]&&<i data-room-state={key} style={{background:states[key][1]}}/>}{label} <strong>{queueRows.filter(test).length}</strong>
   </button>)}
  </div>
  <details className="hotel-map-extra-filters">
   <summary>Filtros de acomodação{(Object.values(criteria).some(Boolean)||eventFilters.some(([id])=>id===filter))&&' · ativos'}</summary>
   {reference&&<div className="hotel-map-filters" aria-label="Filtros por data">{eventFilters.map(([id,label,test])=><button key={id} type="button" aria-pressed={filter===id} onClick={()=>onFilter(filter===id?'all':id)}>{label} <strong>{queueRows.filter(test).length}</strong></button>)}</div>}
   <div className="hotel-map-criteria">
   <label>Acomodação<input type="search" value={criteria.name||''} onChange={e=>C({...criteria,name:e.target.value})}/></label>
   {fields.map(([key,label])=><label key={key}>{label}<select value={criteria[key]||''} onChange={e=>C({...criteria,[key]:e.target.value})}>
    <option value="">Todos</option>{[...new Set(queueRows.map(r=>r.room[key]).filter(Boolean))].sort(key==='floor'?floorOrder:(a,b)=>a.localeCompare(b,'pt-BR',{numeric:true}))
     .map(x=><option key={x}>{x}</option>)}
   </select></label>)}
   </div>
  </details>
  {data&&!view.length&&<p>{queue&&filter==='all'&&!Object.values(criteria).some(Boolean)?queueEmpty:'Nenhuma acomodação corresponde aos filtros.'}</p>}
  {floors.map(floor=><section className="hotel-map-floor" key={floor}><h3>{floor}</h3>
   <div className={`hotel-map-card-grid${informative?' hotel-map-compact-grid':''}`}>{view.filter(r=>(r.room.floor||'Sem pavimento')===floor).map(({room,active,labels,stays})=>{
    const guestStay=checkin?stays.filter(dueArrival).sort((a,b)=>a.arrival.localeCompare(b.arrival))[0]:active;
    const preStay=guestStay?.status==='reserved'?guestStay:stays.filter(b=>b.status==='reserved'&&b.departure>today).sort((a,b)=>a.arrival.localeCompare(b.arrival))[0];
    const displayState=room.work?.blocked&&room.display_state==='available'?'maintenance':room.display_state;
    const status=states[displayState]||states.unverified;
    const Card=informative?'div':'button';
    const interaction=informative?{}:{type:'button','aria-haspopup':'dialog',
     'aria-expanded':selected===room.id,onClick:()=>onRoom(room.id)};
    return <Card key={room.id} className="hotel-map-room-card" style={{'--room-color':status[1]}}
     data-room-state={displayState} {...interaction}>
     <span className="hotel-map-room-title"><i className="hotel-map-bed" aria-hidden="true"/><strong>{room.name}</strong></span>
     <span className="hotel-map-room-status">{status[0]}</span>
     {!reference&&<span className="hotel-map-room-description">{[room.category,room.occupancy_type,room.accommodation_type].filter(Boolean).join(' · ')}</span>}
     <RoomFeatureIcons items={room.room_features}/>
     {(guestStay||preStay)&&<span className="hotel-map-guest">{(guestStay||preStay).guest_name||guestNames.get((guestStay||preStay).guest_id)||'Hóspede titular'}{!guestStay&&preStay?' · Próxima reserva':''}</span>}
     {(preStay?.registration_state==='pre'||room.holds?.some(h=>h.online?.pre&&Date.parse(h.until_at)>clock))&&<mark>Pré-cadastro</mark>}
     {(guestStay||preStay)?.originLabel&&<small>Origem · {(guestStay||preStay).originLabel}</small>}
     {data.canPrecheckin&&preStay&&<small>Pré-check-in · {precheckinLabel(preStay.precheckin_state||"none")}</small>}
     {labels.length>0&&<span className="hotel-map-alerts">{labels.map(([kind,label])=><small key={label} data-kind={kind}>{label}</small>)}</span>}
    </Card>;
   })}</div>
  </section>)}
 </>;
}
