export const addDay=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
export const localDay=(value,zone)=>new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
export function calendarCell(room,bookings,day,today,zone){
 const booking=bookings.find(b=>['reserved','occupied'].includes(b.status)&&b.arrival<=day&&day<b.departure);
 const blocked=(room.work?.blocks||[]).some(b=>localDay(b.from,zone)<=day&&(b.until==='infinity'||localDay(b.until,zone)>=day));
 if(booking)return {state:booking.status,booking,blocked};
 if(blocked||day>=today&&room.work?.blocked&&!(room.work?.blocks||[]).length||day===today&&room.state==='maintenance')return {state:'maintenance'};
 if(day===today&&(room.work?.cleaning||room.work?.inspection||['cleaning','checkout','unverified'].includes(room.state)))return {state:room.state==='unverified'?'unverified':'cleaning'};
 if(day===today&&room.state==='occupied')return {state:'occupied'};
 if(day<today)return {state:'past'};
 return {state:'available'};
}
