const clean=x=>String(x??'').normalize('NFC').replace(/[\u200B-\u200D\uFEFF]/g,'').trim().replace(/\s+/g,' ');
const key=x=>clean(x).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
export function floorName(value,catalog=[]){
 const raw=clean(value);
 if(!raw)return '';
 const floors=catalog.filter(x=>x.kind==='floor');
 const exact=floors.find(x=>x.id===raw||x.name===value);
 if(exact)return exact.name;
 const matches=floors.filter(x=>key(x.name)===key(raw));
 if(matches.length===1)return matches[0].name;
 if(matches.length>1)return String(value);
 return key(raw)==='terreo'?'Térreo':raw;
}
export function withFloors(rooms,stored,catalog){
 const index=new Map(stored.map(x=>[x.id,x.floor]));
 return rooms.map(r=>({...r,floor:floorName(index.get(r.id)??r.floor,catalog)}));
}
export function floorOrder(a,b){
 const rank=x=>key(x)==='terreo'?-1:key(x)==='sem pavimento'?1:0;
 return rank(a)-rank(b)||a.localeCompare(b,'pt-BR',{numeric:true});
}
