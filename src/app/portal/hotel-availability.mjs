export function availability(rooms,reservations,period){
 const {arrival,departure}=period;
 const valid=Boolean(arrival&&departure&&arrival<departure);
 if(!valid)return {valid,items:[]};
 const items=rooms.map(room=>{
  const conflict=reservations.some(r=>r.room_id===room.id&&['reserved','occupied'].includes(r.status)&&r.arrival<departure&&r.departure>arrival);
  const blocked=room.work?.blocks?.some(block=>block.from.slice(0,10)<=departure&&block.until.slice(0,10)>=arrival);
  const label=blocked?'Bloqueio de manutenção no período':conflict?'Conflito no período':['maintenance','unverified'].includes(room.state)?'Bloqueado ou não apurado':['checkout','cleaning'].includes(room.state)?'Liberação pendente': 'Sem conflito nos registros carregados';
  return {room,label};
 });
 return {valid,items};
}
