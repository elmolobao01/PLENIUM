export function profileNames(users){
 const names=new Map();
 for(const {user_id:id,full_name} of users){
  const name=full_name?.trim();
  if(name&&id)names.set(id,names.has(id)&&names.get(id)!==name?null:name);
 }
 return names;
}
export function operatorLabel(id,snapshot,names,assignment=false){
 if(snapshot?.trim())return snapshot.trim();
 if(!id&&assignment)return 'Não atribuído';
 return names.get(id)?names.get(id)+' (cadastro)':'Operador histórico não identificado';
}

// Aplica a mesma resolução à lista, aos detalhes e ao retorno de operações.
// Os nomes obtidos no diretório não se tornam autoria histórica.
export async function resolveScheduleOperators(reservations,directory){
 const events=(reservations||[]).flatMap(b=>b.schedule_authorizations||[]);
 const snapshot=h=>h.operator?.trim()||h.operator_snapshot?.trim();
 const ids=[...new Set(events.filter(h=>!snapshot(h)&&h.actor).map(h=>h.actor))];
 const names=ids.length?await directory(ids):new Map();
 for(const h of events)h.actor_name=operatorLabel(h.actor,snapshot(h),names);
}
