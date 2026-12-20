import {addDay,calendarCell} from './hotel-calendar-model.mjs';
export function dashboardModel(data){
 const rooms=data.rooms||[], bookings=(data.reservations||[]).filter(b=>['reserved','occupied'].includes(b.status));
 const today=data.today,zone=data.policy?.timezone||'America/Bahia';
 const states={available:0,reserved:0,occupied:0,checkout:0,cleaning:0,maintenance:0,unverified:0};
 for(const r of rooms){const state=r.work?.blocked&&r.display_state==='available'?'maintenance':r.display_state;states[state in states?state:'unverified']++;}
 const byRoom=new Map();
 for(const b of bookings){
  if(!byRoom.has(b.room_id))byRoom.set(b.room_id,[]);
  byRoom.get(b.room_id).push(b);
 }
 const days=Array.from({length:7},(_,i)=>{const date=addDay(today,i);let booked=0,blocked=0,commercialBooked=0,free=0,other=0;for(const room of rooms){const c=calendarCell(room,byRoom.get(room.id)||[],date,today,zone);const b=!!c.booking||c.state==='occupied', x=!!c.blocked||c.state==='maintenance';if(b)booked++;if(x)blocked++;else if(b)commercialBooked++;else if(c.state==='available')free++;else other++;}return {date,booked,blocked,commercialBooked,free,other,commercialCapacity:rooms.length-blocked,commercialPercent:rooms.length>blocked?Math.round(commercialBooked/(rooms.length-blocked)*100):null,capacity:rooms.length,percent:rooms.length?Math.round(booked/rooms.length*100):null};});
 const arrivals=day=>bookings.filter(b=>b.status==='reserved'&&b.arrival===day).length;
 const departures=day=>bookings.filter(b=>b.departure===day).length;
 let projected=0,priced=0,missing=0;
 for(const b of bookings){for(const {date} of days){if(date<b.arrival||date>=b.departure)continue;const n=b.tariff_nights?.find(x=>x.date===date);const raw=n?.source==='legacy'?null:n?.amount;if(raw==null||raw===''||!Number.isFinite(Number(raw))){missing++;continue;}projected+=Math.round(Number(raw)*100);priced++;}}
 return {states,days,arrivals:arrivals(today),departures:departures(today),tomorrowArrivals:arrivals(addDay(today,1)),tomorrowDepartures:departures(addDay(today,1)),late:bookings.filter(b=>b.status==='occupied'&&b.departure<today).length,occupancy:rooms.length?Math.round(states.occupied/rooms.length*100):null,projected:projected/100,priced,missing};
}
