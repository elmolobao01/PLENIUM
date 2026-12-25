import {addDay} from './hotel-calendar-model.mjs';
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
 const early=booking.status==='reserved',p=booking.lodging_policy;
 const edge=(early?p?.entry_policy:p?.exit_policy)||p;
 const kind=early?'early':'late';
 if(!['reserved','occupied'].includes(booking.status)||!edge?.[kind])return null;
 return {kind,policy:edge,title:early?'Check-in antecipado':'Check-out tardio',slot:early?edge.checkin:edge.checkout};
}
