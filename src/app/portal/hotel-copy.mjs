const key=s=>String(s??'').trim().toLocaleLowerCase('pt-BR');
const usable=x=>x.active!==false&&!x.template_pending&&!x.config?.template_pending;
export const types={rooms:'Acomodação',plan:'Tarifa',period:'Período',price:'Diária',package:'Pacote',rule:'Regra'};
export function sources(data,kind){
 const rows=kind==='rooms'?data.items:kind==='plan'?data.plans:data.settings?.filter(x=>x.kind===kind);
 return (rows||[]).filter(x=>usable(x)&&x.id&&(kind!=='period'||x.plan_id));
}
function unique(rows,what){
 if(rows.length!==1)throw Error('Confira o vínculo no destino. Ausente ou ambíguo — '+what);
 return rows[0];
}
const fields='label recurrence priority weekdays start end mode nights value services type basis target scope charge_scope cumulative min_nights max_nights restriction_scope'.split(' ');
const config=c=>Object.fromEntries(fields.filter(k=>c?.[k]!=null).map(k=>[k,c[k]]));
const linked=(d,id)=>d.settings.filter(x=>x.kind==='period'&&x.plan_id===id&&!x.config?.template_pending);
export function prepare(kind,item,from,to,options){
 const {names,plan,category,occupancy,modality}=options;
 const list=names.map(x=>x.trim()).filter(Boolean);
 if(!list.length||new Set(list.map(key)).size!==list.length||list.some(n=>n.length>100))throw Error('Informe nomes distintos de até 100 caracteres.');
 const existing=kind==='rooms'?to.items:kind==='plan'?to.plans:to.settings.filter(x=>x.kind===kind);
 if(kind!=='period'&&list.some(n=>existing.some(x=>key(x.name)===key(n))))throw Error('Já existe um registro com esse nome no destino.');
 const match=(a,b,id)=>{const src=unique(a.filter(x=>x.id===id),'origem');
 return unique(b.filter(x=>usable(x)&&key(x.name)===key(src.name)),src.name)};
 const cls=(k,v)=>unique(to.classifications.filter(x=>usable(x)&&x.kind===k&&key(x.name)===key(v)),v);
 if(kind==='rooms'){
  const room={capacity:item.capacity};
  for(const [f,k] of Object.entries({category:'category',floor:'floor',occupancy_type:'occupancy',accommodation_type:'type'})){
   const row=cls(k,item[f]);room[f]=row.name;
   if(k==='occupancy'&&row.fixed_capacity!=null&&+row.fixed_capacity!==+room.capacity)throw Error('Capacidade incompatível no destino.');
  }
  room.room_features=(item.room_features||[]).map(x=>({id:match(from.featureItems,to.featureItems,x.id).id,quantity:x.quantity}));
  return list.map(name=>({name,...room}));
 }
 const create={tariffAction:'create',description:item.description||''};
 if(kind==='plan'){
  const periods=linked(from,item.id).map(x=>({...config(x.config),active:x.active}));
  if(!periods.length)throw Error('Configure os períodos da tarifa de origem.');
  return list.map(name=>({...create,name,periods}));
 }
 const target=plan?unique(sources(to,'plan').filter(x=>x.id===plan),'tarifa'):null;
 if(!target&&(item.plan_id||['price','period'].includes(kind)))throw Error('Selecione a tarifa de destino.');
 const original=item.config||{},c=config(original);
 if(kind==='period'){
  const current=linked(to,plan).map(x=>({...x.config,id:x.id,active:x.active}));
  const added=list.map((label,i)=>({...config({...c,...options.windows?.[i]}),label,active:true}));
  const seen=new Set();
  for(const row of [...current,...added]){
   const sig=JSON.stringify([row.recurrence,row.start,row.end,row.weekdays,row.priority]);
   if(added.includes(row)&&(seen.has(sig)||current.some(x=>key(x.label)===key(row.label))))throw Error('Altere o nome e diferencie vigência, recorrência ou prioridade.');
   seen.add(sig);
  }
  if(current.length+added.length>50)throw Error('Limite de 50 períodos por tarifa.');
  return [{tariffAction:'edit',id:plan,name:target.name,description:target.description||'',periods:[...current,...added]}];
 }
 for(const k of ['service','package']){
  const ids=original[k+'_ids'];
  if(ids?.length)c[k+'_ids']=ids.map(id=>match(k==='service'?from.services:sources(from,k),k==='service'?to.services:sources(to,k),id).id);
 }
 if(original.period_id){
  const src=unique(linked(from,item.plan_id).filter(x=>x.id===original.period_id),'período');
  c.period_id=unique(linked(to,plan).filter(x=>usable(x)&&JSON.stringify(config(x.config))===JSON.stringify(config(src.config))),'período equivalente').id;
 }
 if(kind==='price'){
  const m=unique(sources(to,'modality').filter(x=>x.id===modality),'modalidade');
  c.modality_id=m.id;
  c.occupancy=cls('occupancy',occupancy).name;c.occupancy_id=cls('occupancy',occupancy).id;
  if(category.length!==list.length||new Set(category).size!==list.length)throw Error('Selecione uma categoria diferente por diária.');
 }
 return list.map((name,i)=>{
  const cfg={...c};
  if(kind==='price'){
   const cat=cls('category',category[i]);cfg.category=cat.name;cfg.category_id=cat.id;
   if(existing.some(x=>x.plan_id===plan&&x.config?.modality_id===modality&&
     (x.config.category_id===cat.id||key(x.config.category)===key(cat.name))&&
     (x.config.occupancy_id===cfg.occupancy_id||key(x.config.occupancy)===key(occupancy))))throw Error('Célula já cadastrada. Escolha outro destino.');
  }
  return {...create,name,settingKind:kind,plan_id:plan||'',config:cfg};
 });
}
