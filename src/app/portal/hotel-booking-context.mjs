import {addDay,calendarCell} from './hotel-calendar-model.mjs';
export function bookingForm(today,day,booking){
 const arrival=booking?.arrival||day||today;
 return {arrival,departure:booking?.departure||addDay(arrival,1),guest:booking?.guest_id||'',nightly:'',
  adults:booking?.occupancy_snapshot?.adults||1,children:booking?.occupancy_snapshot?.children??0};
}
export function nextStay(rows,room,today,exclude){
 return rows.filter(r=>r.room_id===room&&r.id!==exclude&&r.status==='reserved'&&r.arrival>=today)
 .sort((a,b)=>a.arrival.localeCompare(b.arrival)||String(a.planned_checkin_at).localeCompare(String(b.planned_checkin_at)))[0];
}
export function shiftPolicy(booking){
 return shiftState(booking,booking.status==='reserved'?'early':'late');
}

export function windowsForRoom(room,rows,today,now=Date.now()){
 if(!room)return [];
 const holds=(room.holds||[]).filter(h=>Date.parse(h.until_at)>now);
 return rows.filter(r=>r.room_id===room.id&&r.status==='reserved'&&r.departure>today)
 .concat(holds).sort((a,b)=>a.arrival.localeCompare(b.arrival)||Date.parse(a.planned_checkin_at)-Date.parse(b.planned_checkin_at));
}
export function shiftState(booking,kind){
 const early=kind==='early';
 const p=booking.lodging_policy;
 const policy=(early?p?.entry_policy:p?.exit_policy)||p;
 if(!policy?.[kind]||!['reserved','occupied'].includes(booking.status))return null;
 const slot=(early?policy.checkin:policy.checkout)?.slice(0,5);
 const instant=early?booking.planned_checkin_at:booking.planned_checkout_at;
 const history=(booking.schedule_authorizations||[]).filter(h=>h.kind===kind);
 const last=history.at(-1);
 const time=Number.isFinite(Date.parse(instant))?new Intl.DateTimeFormat('pt-BR',{hourCycle:'h23',hour:'2-digit',minute:'2-digit',timeZone:policy.timezone||p.timezone||'America/Bahia'}).format(new Date(instant)):null;
 const active=!!time&&time!==slot;
 const editable=!early||booking.status==='reserved';
 if(!active&&((early&&!editable)||(!early&&booking.status==='reserved'))&&!history.length)return null;
 const label=early?'Check-in antecipado':'Check-out tardio';
 return {kind,slot,policy,active,editable,time,history,last,label,title:active?'Gerenciar '+label.toLowerCase():label};
}

// A diária do calendário identifica a reserva. A cotação confere as horas e a preparação.
export function roomPeriod(room,rows,day,today,zone,calendar){
 if(!room||!day)return {};
 const stays=rows.filter(r=>r.room_id===room.id);
 const cell=calendarCell(room,stays,day,today,zone);
 const occupied=day===today&&stays.find(r=>r.status==='occupied');
 const booking=occupied||cell.booking;
 const state=booking?.status||cell.state;
 const free=!booking&&['available','checkout','cleaning'].includes(state);
 return {booking,state,free};
}

export function missedArrivals(room,rows,today){
 if(!room||!today)return [];
 const pending=new Map();
 for(const b of [...(room.unresolvedBookings||[]),...rows]){
  if(b.room_id!==room.id)continue;
  if(b.status==='reserved'&&!b.actual_checkin_at&&b.departure&&b.departure<=today)pending.set(b.id,b);
  else pending.delete(b.id);
 }
 return [...pending.values()].sort((a,b)=>b.departure.localeCompare(a.departure));
}
