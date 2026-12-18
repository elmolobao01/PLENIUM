const day=n=>new Date(n+'T00:00:00Z').getTime();
const iso=n=>new Date(n).toISOString().slice(0,10);
const step=86400000;
export const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(day(s))&&iso(day(s))===s;
export function previousPeriod(from,to){const n=day(to)-day(from)+step;return {from:iso(day(from)-n),to:iso(day(from)-step)};}
export function indicators({rooms,reservations,orders,from,to,category}){
 const selected=rooms.filter(r=>!category||r.category===category), ids=new Set(selected.map(r=>r.id));
 const rs=reservations.filter(r=>ids.has(r.room_id)), ws=orders.filter(w=>ids.has(w.room_id)||(!category&&!w.room_id));
 const stays=rs.filter(r=>['occupied','checkout'].includes(r.status));
 const arrivals=rs.filter(r=>r.arrival>=from&&r.arrival<=to), completed=stays.filter(r=>r.status==='checkout'&&r.departure>=from&&r.departure<=to);
 const ratio=(a,b)=>b?a/b:null, mean=a=>ratio(a.reduce((x,y)=>x+y,0),a.length);
 let sold=0, revenue=0, missing=0;const series=[];
 for(let t=day(from);t<=day(to);t+=step){const date=iso(t);let count=0;for(const r of stays){if(r.arrival>date||r.departure<=date)continue;count++;const raw=r.tariff_nights?.find(n=>n.date===date)?.amount;if(raw==null||raw===''||!Number.isFinite(Number(raw)))missing++;else revenue+=Number(raw);}sold+=count;series.push({date,sold:count});}
 const work=area=>{const done=ws.filter(w=>w.area===area&&w.status==='done'&&w.finished_at?.slice(0,10)>=from&&w.finished_at?.slice(0,10)<=to);return {completed:done.length,minutes:mean(done.map(w=>w.started_at?(Date.parse(w.finished_at)-Date.parse(w.started_at))/60000:NaN).filter(n=>Number.isFinite(n)&&n>=0))};};
 const lead=arrivals.filter(r=>r.created_at).map(r=>(day(r.arrival)-day(r.created_at.slice(0,10)))/step).filter(n=>Number.isFinite(n)&&n>=0);
 return {sold,revenue:missing?null:revenue,missing,adr:missing?null:ratio(revenue,sold),arrivals:arrivals.length,cancelled:arrivals.filter(r=>r.status==='cancelled').length,cancelRate:ratio(arrivals.filter(r=>r.status==='cancelled').length,arrivals.length),lead:mean(lead),stay:mean(completed.map(r=>(day(r.departure)-day(r.arrival))/step)),completed:completed.length,cleaning:work('cleaning'),maintenance:work('maintenance'),series};
}
