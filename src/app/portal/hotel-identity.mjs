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
