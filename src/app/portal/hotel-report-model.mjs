export function accountReport(row, account){
 const base={...row,lodging:account.summary?.lodging??null,discount:account.summary?.service_discount??null,surcharge:account.summary?.service_surcharge??null};
 const entries=(account.entries||[]).map(e=>{const s=e.snapshot||{};return {id:e.id,reservation_id:row.id,guest_name:row.guest_name,room_name:row.room_name,date:s.date,name:s.name,item_kind:s.item_kind,quantity:s.charged_quantity??s.quantity,original:s.original,discount:s.discount,surcharge:s.surcharge,total:s.total,status:e.cancellation?'reversed':Number(s.charged_quantity??s.quantity)===0?'included':'charged',net:e.cancellation?0:s.total??null};});
 const sum=kind=>!Array.isArray(account.entries)||entries.some(e=>e.status==='charged'&&(e.item_kind==null||e.net==null))?null:entries.filter(e=>e.item_kind===kind&&e.status==='charged').reduce((a,e)=>a+Math.round(Number(e.net)*100),0)/100;
 return {row:{...base,products:sum('product'),services:sum('service')},entries,payments:(account.payments||[]).map(p=>({...p,reservation_id:row.id,guest_name:row.guest_name,room_name:row.room_name,net:p.kind==='reverse'?-Number(p.amount):Number(p.amount)}))};
}

export function groupedTotals(rows,key,value,quantity){const groups=new Map();for(const r of rows){const k=r[key]??'Não identificado';const g=groups.get(k)||{name:k,total:0,quantity:0,unknown:false};if(r[value]==null)g.unknown=true;else g.total+=Math.round(Number(r[value])*100);if(quantity)g.quantity+=Number(r[quantity]||0);groups.set(k,g);}return [...groups.values()].map(g=>({...g,total:g.unknown?null:g.total/100}));}
