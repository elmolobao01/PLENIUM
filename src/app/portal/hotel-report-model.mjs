// Ajustes já aplicados à diária. Eles explicam o valor líquido e não alteram o saldo.
export function lodgingAdjustments(nights){
 const empty={nightDiscount:null,nightSurcharge:null};
 if(!Array.isArray(nights)||!nights.length)return empty;
 let minus=0,plus=0;
 for(const n of nights){
  if(n.source==='legacy'||!Array.isArray(n.rules))return empty;
  for(const rule of n.rules){
   const kind=rule.config?.type;
   if(!['discount','surcharge'].includes(kind))continue;
   if(rule.amount==null||!Number.isFinite(+rule.amount))return empty;
   const cents=Math.round(+rule.amount*100);
   if(kind==='discount')minus+=cents;else plus+=cents;
  }
  if(n.package&&n.package_adjustment==null)return empty;
  const delta=Math.round(Number(n.package_adjustment??0)*100);
  if(!Number.isFinite(delta))return empty;
  if(delta<0)minus-=delta;else plus+=delta;
 }
 return {nightDiscount:minus/100,nightSurcharge:plus/100};
}
export function accountReport(row, account){
 const paid=kind=>Array.isArray(account.payments)&&account.payments.every(x=>['payment','reverse'].includes(x.kind)&&String(x.amount??'').trim()&&Number.isFinite(+x.amount))?account.payments.filter(x=>x.kind===kind).reduce((n,x)=>n+Math.round(+x.amount*100),0)/100:null;
 const base={...row,...lodgingAdjustments(account.nights),received:paid('payment'),reversed:paid('reverse'),total:account.total??row.total,paid:account.paid??row.paid,balance:account.balance??row.balance,credit:account.credit??row.credit,lodging:account.summary?.lodging??null,discount:account.summary?.service_discount??null,surcharge:account.summary?.service_surcharge??null};
 const entries=(account.entries||[]).map(e=>{const s=e.snapshot||{};return {id:e.id,reservation_id:row.id,guest_name:row.guest_name,room_name:row.room_name,date:s.date,name:s.name,item_kind:s.classification==='schedule'?'schedule':s.item_kind,quantity:s.charged_quantity??s.quantity,original:s.original,discount:s.discount,surcharge:s.surcharge,total:s.total,status:e.cancellation?'reversed':Number(s.charged_quantity??s.quantity)===0?'included':'charged',net:e.cancellation?0:s.total??null};});
 const sum=kind=>!Array.isArray(account.entries)||entries.some(e=>e.status==='charged'&&(!['product','service','schedule'].includes(e.item_kind)||!String(e.net??'').trim()||!Number.isFinite(+e.net)))?null:entries.filter(e=>e.item_kind===kind&&e.status==='charged').reduce((a,e)=>a+Math.round(Number(e.net)*100),0)/100;
 return {row:{...base,products:sum('product'),services:sum('service'),schedule:sum('schedule')},entries,payments:(account.payments||[]).map(p=>({...p,reservation_id:row.id,guest_name:row.guest_name,room_name:row.room_name,net:!String(p.amount??'').trim()||!Number.isFinite(+p.amount)?null:p.kind==='reverse'?-Number(p.amount):p.kind==='payment'?Number(p.amount):null}))};
}

export function groupedTotals(rows,key,value,quantity){const groups=new Map();for(const r of rows){const k=r[key]??'Não identificado';const g=groups.get(k)||{name:k,total:0,quantity:0,unknown:false};if(r[value]==null)g.unknown=true;else g.total+=Math.round(Number(r[value])*100);if(quantity)g.quantity+=Number(r[quantity]||0);groups.set(k,g);}return [...groups.values()].map(g=>({...g,total:g.unknown?null:g.total/100}));}
