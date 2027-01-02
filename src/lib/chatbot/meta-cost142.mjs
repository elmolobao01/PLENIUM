export const categories=['utility','marketing','service','authentication','authentication_international'];
const money=/^\d{1,10}(\.\d{1,8})?$/;
const units=s=>BigInt(s.split('.')[0]+(s.split('.')[1]||'').padEnd(8,'0'));
export function instant(v){
 if(typeof v!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d{1,3})?)?(Z|[+-]\d\d:\d\d)$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v.slice(0,10)+'T00:00Z').toISOString().slice(0,10)!==v.slice(0,10))throw Error('Use data ISO válida com fuso horário.');
 return new Date(v).toISOString()
}
export function parseRates(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>100)throw Error('Informe de 1 a 100 tarifas.');
 const seen=new Map();
 return rows.map((r,i)=>{
 const fail=()=>{throw Error('Confira mercado, moeda, categoria, valor, fonte e faixas na linha '+(i+1)+'.')};
 if(!r||!categories.includes(r.category)||!/^[A-Z]{2}$/.test(r.market)||!/^[A-Z]{3}$/.test(r.currency)||typeof r.cost!=='string'||!money.test(r.cost)||!units(r.cost)||typeof r.source!=='string'||r.source.length>500||!/^https:\/\/([a-z0-9-]+\.)*(facebook\.com|whatsapp\.com|whatsappbusiness\.com|meta\.com)\/[a-zA-Z0-9_./%-]+$/.test(r.source))fail()
 const from=instant(r.from),until=r.until?instant(r.until):null;
 if(until&&until<=from)fail();
 let last=1,value=units(r.cost);
 const tiers=r.tiers??[];
 if(!Array.isArray(tiers)||tiers.length>50||tiers.length&&!['utility','authentication','authentication_international'].includes(r.category))fail()
 const steps=tiers.map(t=>{
 if(!t||!Number.isSafeInteger(t.start)||t.start>999999999999999||t.start<=last||typeof t.cost!=='string'||!money.test(t.cost)||!units(t.cost)||units(t.cost)>=value)fail()
 last=t.start;value=units(t.cost);return {start:last,cost:t.cost}
 });
 const key=[r.market,r.currency,r.category].join('.');
 for(const prior of seen.get(key)||[])if(prior.from===from||prior.from<from&&prior.until&&prior.until>from||from<prior.from&&until&&until>prior.from)throw Error('Há vigências sobrepostas no lote.');
 seen.set(key,[...(seen.get(key)||[]),{from,until}]);
 return {market:r.market,currency:r.currency,category:r.category,cost:r.cost,from,until,tiers:steps,source:r.source};
 }).sort((x,y)=>x.from.localeCompare(y.from))
}
