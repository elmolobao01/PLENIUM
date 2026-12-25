const sources={unit:'unidade',plan:'tarifa',period:'período',package:'pacote'};
export const binding=item=>item?.policy_id||(item?.policy_default?'default':'');
export function policyText(p,showTime=true){
 if(!p)return '';
 const entry=p.entry_policy||p,exit=p.exit_policy||p;
 const title=e=>[e.label,sources[e.source]].filter(Boolean).join(' · ');
 const rule=(e,key)=>e.exceptions&&e[key]?`até ${e[key+'_minutes']} min${e.admin_required?' com autorização da gestão':''}${e[key+'_service']?' · serviço vinculado':''}`:'não permitida';
 return [showTime&&'Entrada '+p.checkin,title(entry),showTime&&'Saída '+p.checkout,title(entry)!==title(exit)&&title(exit),
 p.cleaning_minutes!=null&&'Preparo '+p.cleaning_minutes+' min','Antecipação '+rule(entry,'early'),'Prorrogação '+rule(exit,'late'),
 entry.instructions,entry.instructions!==exit.instructions&&exit.instructions].filter(Boolean).join(' · ');
}
export function conflict(a,b){
 const end=Date.parse(a?.planned_checkout_at),start=Date.parse(b?.planned_checkin_at);
 const prep=Number(a?.lodging_policy?.cleaning_minutes);
 return Number.isFinite(prep)&&start<end+prep*60000;
}
export function estimatedExpiry(now,config,entries){
 if(!config||!entries.length||!entries.every(Number.isFinite))return null;
 const duration=Number(config.duration)*(config.scale==='days'?24:1)*3600000;
 return duration>0?Math.min(now+duration,...entries):null;
}

export function guestPolicy(p,showTime=true){
 const a=p.entry_policy||p,b=p.exit_policy||p;
 function terms(x,k){
  const title=k==='early'?'Entrada antecipada':'Saída tardia';
  if(!x.exceptions||!x[k])return title+' não permitida';
  const money=Number(x[k+'_value']).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  const fee=x[k+'_service']?'consulte o estabelecimento':({fixed:money,hour:money+'/hora proporcional aos minutos',percent:x[k+'_value']+'% da '+(k==='early'?'primeira':'última')+' diária',free:'sem cobrança'})[x[k+'_mode']||'free'];
  return [title+' até '+x[k+'_minutes']+' min, sujeita a autorização',fee,x[k+'_terms']].filter(Boolean).join(' · ');
 }
 return [showTime&&'Entrada '+p.checkin,showTime&&'Saída '+p.checkout,terms(a,'early'),terms(b,'late'),a.instructions,a.instructions!==b.instructions&&b.instructions].filter(Boolean).join(' · ');
}
