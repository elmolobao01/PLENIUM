import {localBoundary} from './hotel-audit.mjs';
const day=86400000;
const shift=(d,n)=>new Date(Date.parse(d)+n*day).toISOString().slice(0,10);

// A primeira observação só delimita a busca. A RPC decide se o dia foi integral.
export async function coverageStart({stamp,zone,now=Date.now(),from,to,days,category,read}){
 if(!stamp)return {first:null,potential:null};
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'});
 const start=date.format(Date.parse(stamp)),last=shift(date.format(now),-1);
 const potential=shift(start,Date.parse(stamp)===Date.parse(localBoundary(start,zone))?0:1);
 for(let cursor=potential;cursor<=last;){
  const reuse=!category&&cursor>=from&&cursor<=to;
  let end=reuse?to:shift(cursor,30);
  if(!category&&cursor<from&&end>=from)end=shift(from,-1);
  if(end>last)end=last;
  const batch=reuse?days:await read(cursor,end);
  const found=batch.find(d=>d.day>=cursor&&d.day<=end&&d.complete===true&&d.missing===0&&d.conflicts===0&&d.rooms>0&&d.occupied+d.unavailable<=d.rooms);
  if(found)return {first:found.day,potential};
  cursor=shift(end,1);
 }
 return {first:null,potential};
}
