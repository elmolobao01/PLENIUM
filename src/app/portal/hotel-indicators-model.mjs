import {workAudit,inventoryMetrics} from './hotel-audit.mjs';
const day=n=>new Date(n+'T00:00:00Z').getTime();
const iso=n=>new Date(n).toISOString().slice(0,10);
const step=86400000;
export const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(day(s))&&iso(day(s))===s;
export function previousPeriod(from,to){const n=day(to)-day(from)+step;return {from:iso(day(from)-n),to:iso(day(from)-step)};}
export function indicators({rooms,reservations,orders,events=[],inventory=[],extras=[],zone="America/Bahia",from,to,category}){
 const selected=rooms.filter(r=>!category||r.category===category), ids=new Set(selected.map(r=>r.id));
 const rs=reservations.filter(r=>!category||ids.has(r.room_id)), ws=orders.filter(w=>ids.has(w.room_id)||(!category&&!w.room_id));
 const stays=rs.filter(r=>['occupied','checkout'].includes(r.status));
 const arrivals=rs.filter(r=>r.arrival>=from&&r.arrival<=to), completed=stays.filter(r=>r.status==='checkout'&&r.departure>=from&&r.departure<=to);
 const ratio=(a,b)=>b?a/b:null, mean=a=>ratio(a.reduce((x,y)=>x+y,0),a.length);
 let sold=0, revenue=0, missing=0;const series=[];
 for(let t=day(from);t<=day(to);t+=step){const date=iso(t);let count=0;for(const r of stays){if(r.arrival>date||r.departure<=date)continue;count++;const line=r.tariff_nights?.find(n=>n.date===date);const raw=line?.source==='legacy'?null:line?.amount;if(raw==null||raw===''||!Number.isFinite(Number(raw)))missing++;else revenue+=Math.round(Number(raw)*100);}sold+=count;series.push({date,sold:count});}
 revenue/=100;
 const duration=(a,b)=>a&&b?(Date.parse(b)-Date.parse(a))/60000:NaN;
 const good=a=>a.filter(n=>Number.isFinite(n)&&n>=0);
 const local=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'});
 const byOrder=new Map();
 for(const event of events){
  if(!byOrder.has(event.order_id))byOrder.set(event.order_id,[]);
  byOrder.get(event.order_id).push(event);
 }
 const work=area=>{
  const done=ws.filter(w=>w.area===area&&w.status==='done'&&w.finished_at&&local.format(Date.parse(w.finished_at))>=from&&local.format(Date.parse(w.finished_at))<=to);
  const histories=done.map(w=>byOrder.get(w.id)||[]);
  
  const audits=done.map((w,i)=>workAudit(w,histories[i]));
  const covered=audits.length>0&&audits.every(a=>a.executing!=null);
  const average=k=>mean(audits.map(x=>x[k]).filter(Number.isFinite));
  return {suspended:average('suspended'),inspection:average('inspection'),execution:average('executing'),completed:done.length,minutes:mean(good(done.map(w=>duration(w.started_at,w.finished_at)))),waitMinutes:average('waiting'),reworkMinutes:average('rework'),reworkWait:average('reworkWait'),activeMinutes:mean(audits.filter(a=>a.executing!=null).map(a=>a.executing+a.rework)),rework:covered?histories.filter(h=>h.some(e=>['reject','reopen'].includes(e.action))).length:null,inspected:covered?histories.filter(h=>h.some(e=>['approve','reject'].includes(e.action))).length:null};
 };
 const lead=arrivals.filter(r=>r.created_at).map(r=>(day(r.arrival)-day(local.format(Date.parse(r.created_at))))/step).filter(n=>Number.isFinite(n)&&n>=0);
 const metrics=inventoryMetrics({days:inventory,from,to,category,extras,stays,arrivals,revenue:missing?null:revenue});
 const contracted=rs.filter(r=>['reserved','occupied','checkout'].includes(r.status));
 let booked=0,consistent=metrics.capacity>0&&!category;
 for(const d of metrics.inventory){
  const night=contracted.filter(r=>r.arrival<=d.day&&d.day<r.departure);
  const active=new Set(d.room_ids),blocked=new Set(d.blocked_ids);
  if(active.size!==d.rooms||blocked.size!==d.unavailable||night.some(r=>!active.has(r.room_id)||blocked.has(r.room_id)))consistent=false;
  if(night.length>d.rooms-d.unavailable||new Set(night.map(x=>x.room_id)).size!==night.length)consistent=false;
  booked+=night.length;
 }
 if(!consistent){metrics.revpar=null;metrics.trevpar=null}
 // IDs são usados apenas no servidor para conferir as diárias do recorte.
 metrics.inventory=metrics.inventory.map(({room_ids,blocked_ids,...day})=>day);
 return {...metrics,commercial:consistent?booked/metrics.capacity:null,sold,revenue:missing?null:revenue,missing,adr:missing?null:ratio(revenue,sold),arrivals:arrivals.length,cancelled:arrivals.filter(r=>r.status==='cancelled').length,cancelRate:ratio(arrivals.filter(r=>r.status==='cancelled').length,arrivals.length),lead:mean(lead),stay:mean(completed.map(r=>(day(r.departure)-day(r.arrival))/step)),completed:completed.length,cleaning:work('cleaning'),maintenance:work('maintenance'),series};
}
