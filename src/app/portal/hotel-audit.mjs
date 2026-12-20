const minute=60000;
export function elapsed(a,b){
 const n=Date.parse(b)-Date.parse(a);
 return Number.isFinite(n)&&n>=0?n/minute:null;
}
export function workAudit(order,events){
 const list=[...events].sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)||Number(a.id)-Number(b.id));
 let phase='waiting',since=order.created_at,redo=false,started=false,complete=false,invalid=false;
 const times={waiting:0,executing:0,suspended:0,inspection:0,rework:0,reworkWait:0};
 const parts=[],services=[],charges=[];
 for(const {action,created_at:at,detail:d={}} of list){
  if(d?.materials)parts.push(d.materials);
  if(d?.solution)services.push(d.solution);
  if(String(d?.cost??'').trim())charges.push(String(d.cost).trim().replace(',','.'));
  const next={start:'executing',pause:'suspended',materials:'suspended',provider:'suspended',
    finish:d?.status==='inspection'||(order.inspection_required&&!d?.status)?'inspection':'done',
    approve:'done',reject:'waiting',reopen:'waiting'}[action];
  if(!next)continue;
  if(action==='start')started=true;
  const n=elapsed(since,at);
  if(n===null||!({waiting:['start'],executing:['pause','materials','provider','finish'],suspended:['start'],inspection:['approve','reject'],done:['reopen']}[phase]||[]).includes(action))invalid=true;
  if(phase!=='done')times[redo&&phase==='executing'?'rework':redo&&phase==='waiting'?'reworkWait':phase]+=n;
  if(action==='reject'||action==='reopen')redo=true;
  phase=next;since=at;complete=next==='done';
 }
 if(!started||!complete||invalid||order.status!=='done')for(const k in times)times[k]=null;
 else for(const k in times)times[k]=Math.round(times[k]*100)/100;
 const cost=charges.length&&charges.every(c=>/^\d+(\.\d{1,2})?$/.test(c))?charges.reduce((sum,c)=>sum+Math.round(Number(c)*100),0)/100:null;
 const stop=order.finished_at;
 return {...times,cost,materials:parts.join(' • ')||null,solutions:services.join(' • ')||null,
  blockedMinutes:order.room_id&&order.block_from&&stop?elapsed(order.block_from,stop):null};
}

export function inventoryMetrics({days,from,to,category,revenue,extras,stays,arrivals}){
 const period=days.filter(x=>x.day>=from&&x.day<=to);
 const covered=period.filter(x=>x.complete===true&&!x.missing&&!x.conflicts);
 const ok=covered.length===period.length&&period.every(x=>Number.isFinite(Date.parse(x.day))&&new Date(x.day).toISOString().slice(0,10)===x.day)&&new Set(period.map(x=>x.day)).size===period.length&&period.every(x=>
  ['rooms','occupied','unavailable','missing','conflicts'].every(k=>Number.isSafeInteger(x[k])&&x[k]>=0)
  &&x.occupied+x.unavailable<=x.rooms)&&period.length===(Date.parse(to)-Date.parse(from))/86400000+1&&period.every(x=>!x.missing&&!x.conflicts);
 const sum=k=>ok&&period.every(x=>Number.isSafeInteger(x[k])&&x[k]>=0)?period.reduce((n,d)=>n+d[k],0):null;
 const capacity=ok?sum('rooms')-sum('unavailable'):null;
 const guests=new Map();
 for(const x of stays)if(x.guest_id&&x.arrival>=from&&x.arrival<=to)guests.set(x.guest_id,(guests.get(x.guest_id)||0)+1);
 const explicit=arrivals.filter(x=>['no_show','noshow'].includes(x.status)||x.no_show===true).length;
 let additional=0,known=true;
 for(const e of extras){
  if(e.cancellation||String(e.snapshot?.charged_quantity??'').trim()!==''&&Number(e.snapshot.charged_quantity)===0)continue;
  const s=e.snapshot||{},dates=s.days?.length?s.days.map(x=>x.date):[s.date];
  if(!dates.every(x=>/^\d{4}-\d\d-\d\d$/.test(x||''))){known=false;continue}
  const inside=dates.filter(x=>x>=from&&x<=to);
  if(!inside.length)continue;
  if(inside.length!==dates.length||s.total==null||s.total===''||!Number.isFinite(+s.total))known=false;
  else additional+=Math.round(+s.total*100);
 }
 const comparable=capacity>0&&revenue!=null&&!category;
 return {coverage:new Set(covered.map(d=>d.day)).size,blocked:sum('unavailable'),inventory:period,capacity,free:ok?capacity-sum('occupied'):null,
  occupancy:capacity>0?sum('occupied')/capacity:null,maintenanceNights:sum('maintenance'),
  revpar:comparable?revenue/capacity:null,trevpar:comparable&&known?(revenue+additional/100)/capacity:null,
  recurrence:guests.size?[...guests.values()].filter(n=>n>1).length/guests.size:null,
  noShow:explicit||((arrivals.length&&arrivals.every(x=>x.no_show===false))?0:null)};
}

// Primeiro instante pertencente à data civil. Trata mudanças de fuso à meia-noite.
export function localBoundary(date,zone){
 const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'});
 const t=Date.parse(date);
 let lo=t-86400000,hi=t+86400000;
 while(hi-lo>1){
  const mid=Math.floor((lo+hi)/2);
  if(fmt.format(mid)<date)lo=mid;else hi=mid;
 }
 return new Date(hi).toISOString();
}
