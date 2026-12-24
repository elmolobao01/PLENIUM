export const addDay=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
export const localDay=(value,zone)=>new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
// A ordem ainda consta da lista de impeditivas abertas. Vencimento não é liberação.
export function blocksPeriod(room,arrival,departure,today,zone){
 const windows=room.work?.blocks||[];
 if(!windows.length)return Boolean(room.work?.blocked&&departure>today);
 return windows.some(({from,until})=>{
  if(!from||!Number.isFinite(Date.parse(from)))return true;
  if(localDay(from,zone)>=departure)return false;
  if(until==='infinity'||!Number.isFinite(Date.parse(until)))return true;
  const end=localDay(until,zone);
  return end>=arrival||(end<today&&departure>today)||(end===today&&room.work?.blocked&&Date.parse(until)<=Date.now()&&departure>today);
 });
}
export function calendarCell(room,bookings,day,today,zone){
 const booking=bookings.find(b=>['reserved','occupied'].includes(b.status)&&b.arrival<=day&&day<b.departure);
 const blocked=blocksPeriod(room,day,addDay(day,1),today,zone)||(day===today&&(room.state==='maintenance'));
 if(booking)return {state:booking.status,booking,blocked};
 if(blocked)return {state:'maintenance'};
 if(room.holds?.some(h=>h.arrival<=day&&day<h.departure&&Date.parse(h.until_at)>Date.now()))return {state:'pending'};
 if(day===today&&(room.work?.cleaning||room.work?.inspection||['cleaning','checkout','unverified'].includes(room.state)))return {state:room.state==='unverified'?'unverified':'cleaning'};
 if(day===today&&room.state==='occupied')return {state:'occupied'};
 if(day<today)return {state:'past'};
 return {state:'available'};
}
