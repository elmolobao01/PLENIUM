// Session-owned, memory-only read cache. Never use for operational availability or writes.
export function createPortalReadCache(fetcher=fetch,clock=Date.now){
 const entries=new Map();
 const kind=url=>new URL(url,'https://local.invalid').searchParams.get('kind');
 const ttl=url=>kind(url)==='catalog'?900000:300000;
 function clear(){entries.clear();}
 function invalidate(kinds){for(const key of entries.keys())if(kinds.includes(kind(key)))entries.delete(key);}
 function read(url){
  const k=kind(url);if(!['rooms','guests','rates','catalog'].includes(k))return Promise.reject(Error('Consulta não elegível para cache.'));
  const current=entries.get(url);
  if(current&&(current.pending||clock()-current.at<ttl(url)))return current.promise;
  const entry={pending:true,at:0};
  entry.promise=Promise.resolve().then(()=>fetcher(url,{cache:'no-store'})).then(async r=>{
   const d=await r.json();if(!r.ok){if([401,403].includes(r.status))clear();throw Error(d.message||'Consulta indisponível.');}
   if(entries.get(url)!==entry)throw Error('Consulta invalidada. Atualize os registros.');
   entry.pending=false;entry.at=clock();
   const parsed=new URL(url,'https://local.invalid');
   if(!parsed.searchParams.get('unit')&&d.units?.length===1&&Array.isArray(d.items))entries.set(url.replace('unit=','unit='+encodeURIComponent(d.units[0].id)),entry);
   return d;
  }).catch(e=>{if(entries.get(url)===entry)entries.delete(url);throw e;});
  entries.set(url,entry);while(entries.size>80)entries.delete(entries.keys().next().value);return entry.promise;
 }
 return {read,clear,invalidate};
}
export const createHotelReadCache=createPortalReadCache;
