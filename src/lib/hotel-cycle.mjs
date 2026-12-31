// A disponibilidade vem das janelas do motor. Metadados nunca criam bloqueios.
export function attachOnline(rooms,requests,now=Date.now()){
 for(const room of rooms)for(const h of room.holds||[]){
  const matches=requests.filter(a=>a.room===room.id&&a.arrival===h.arrival&&a.departure===h.departure&&Date.parse(a.expires)===Date.parse(h.until_at)&&Date.parse(a.expires)>now&&(a.state==='holding'||a.state==='pending'&&String(a.manual)==='true'));
  if(matches.length!==1)continue;
  const m=matches[0];
  h.online={selecting:m.state==='holding',pre:m.registration_state==='pre',guest:m.state==='pending'?m.guest:undefined,variant:m.variant};
 }
}
export function attachOrigins(stays,web,sales){
 const site=new Set(web.map(x=>x.reservation)),offers=new Set(sales.map(x=>x.reservation));
 for(const b of stays)b.originLabel=site.has(b.id)?'Online':offers.has(b.id)?'Comercial':'Interna';
}
export function validContact(name,phone){
 return typeof name==='string'&&!!name.trim()&&typeof phone==='string'&&/^\d{10,15}$/.test(phone.replace(/\D/g,''));
}
