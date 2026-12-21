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
  const added=list.map((label,i)=>({...config(options.windows?.[i]||c),label,active:true}));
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

export const groups={
 rooms:['rooms'],rates:['plan','structure','period','price','package','rule','service','product'],
 cleaning:['cleaning','procedure','inspection','material','linen'],
 maintenance:['maintenance','equipment','schedule']
};
Object.assign(types,{structure:'Estrutura tarifária',service:'Serviço',product:'Produto',cleaning:'Tipo de limpeza e checklist de inspeção',
 procedure:'Procedimento',inspection:'Critério de inspeção',material:'Material',linen:'Enxoval',
 maintenance:'Tipo de manutenção',equipment:'Equipamento',schedule:'Programação preventiva'});
export function sequence({prefix='',start,count,width}){
 if(!/^\d{1,9}$/.test(String(start))||!Number.isInteger(+count)||+count<1||+count>100||
 !Number.isInteger(+width)||+width<1||+width>12||typeof prefix!=='string')throw Error('Revise o número inicial, a quantidade e o formato.');
 return Array.from({length:+count},(_,i)=>prefix+String(+start+i).padStart(+width,'0'));
}
export function choices(d,k){
 if(k==='structure')return sources(d,'plan');
 if(['service','product'].includes(k))return d.services.filter(x=>usable(x)&&(x.config?.item_kind||'service')===k);
 if(k==='schedule')return d.schedules.map(x=>({...x,name:x.title}));
 if(['cleaning','maintenance'].includes(k))return d.types.filter(x=>x.area===k);
 if(d.catalog)return d.catalog.filter(x=>x.kind===k&&usable(x));
 return sources(d,k);
}
const pick=(row,fields)=>Object.fromEntries(fields.split(' ').filter(k=>row?.[k]!=null).map(k=>[k,row[k]]));
const ref=x=>pick(x,'id name active kind');
const tariff=x=>({...pick(x,'id name active kind description plan_id'),config:{
 ...config(x.config),...pick(x.config,'item_kind category occupancy category_id occupancy_id modality_id period_id service_ids package_ids managed')}});
const dep=(items,id)=>unique(items.filter(x=>x.id===id),'referência de origem');
const byName=(items,x)=>unique(items.filter(y=>usable(y)&&key(y.name)===key(x.name)),x.name);
const serviceIds=x=>x.config?.service_ids||[];
export function structureRows(d,id){
 const settings=d.settings.filter(x=>x.plan_id===id&&!x.config?.template_pending&&['period','rule','package','price'].includes(x.kind));
 const packages=settings.flatMap(x=>x.config?.package_ids||[]);
 const linked=[...settings,...d.settings.filter(x=>packages.includes(x.id)&&!settings.includes(x))];
 const ids=linked.flatMap(serviceIds);
 return [...linked,...d.services.filter(x=>ids.includes(x.id)).map(x=>({...x,kind:'service'}))];
}
// Apenas campos cadastrais. Referências são congeladas com o nome necessário ao remapeamento.
export function freezeSource(k,x,d,selection){
 if(k==='rooms'){
  const room=pick(x,'id name category floor capacity accommodation_type occupancy_type');
  room.room_features=(x.room_features||[]).map(f=>pick(f,'id quantity'));
  return {items:[room],featureItems:room.room_features.map(f=>ref(dep(d.featureItems,f.id)))};
 }
 if(d.catalog){
  const cfg=pick(x.config,'description group position required allow_na measure room_id inspection minutes automatic origin generation_enabled start_date interval_days location procedures criteria materials linen');
  cfg.checklist=(x.config?.checklist||[]).map(y=>pick(y,'catalog_id label required allow_na'));
  const row={...pick(x,'id kind name title area parent_id room_id location equipment procedure next_at frequency custom_days minutes lead_days blocking'),config:cfg};
  const ids=[x.parent_id,...cfg.checklist.map(y=>y.catalog_id),...['procedures','criteria','materials','linen'].flatMap(f=>cfg[f]||[])].filter(Boolean);
  const room=x.room_id||cfg.room_id;
  return {items:room?[ref(dep(d.items,room))]:[],catalog:[...(row.kind?[row]:[]),...d.catalog.filter(y=>ids.includes(y.id)).map(ref)],types:row.area?[row]:[],schedules:k==='schedule'?[row]:[]};
 }
 const result={plans:[],settings:[],services:[]};
 if(k==='structure'||k==='plan'){
  result.plans=[tariff(x)];
  const rows=k==='plan'?linked(d,x.id):structureRows(d,x.id).filter(y=>!selection||selection.includes(y.id));
  for(const y of rows)(y.kind==='service'?result.services:result.settings).push(tariff(y));
  for(const id of new Set(rows.map(y=>y.config?.modality_id).filter(Boolean)))result.settings.push(tariff(dep(d.settings,id)));
 }else if(['service','product'].includes(k))result.services=[tariff(x)];
 else{
  result.settings=[tariff(x),...[...(x.config?.package_ids||[]),x.config?.period_id].filter(Boolean).map(id=>tariff(dep(d.settings,id)))];
  result.services=serviceIds(x).map(id=>tariff(dep(d.services,id)));
 }
 return result;
}
function workCommand(k,x,from,to,name,options){
 const target=(id,kind)=>{
  const src=dep(from.catalog,id);
  if(src.kind!==kind)throw Error('Tipo de vínculo incorreto.');
  return byName(to.catalog.filter(i=>i.kind===kind),src).id;
 };
 const room=id=>id?byName(to.items,dep(from.items,id)).id:null;
 const cfg=structuredClone(x.config);
 const body={name,config:cfg};
 if(k==='schedule'){
  if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(options.at))throw Error('Informe a próxima execução.');
  Object.assign(body,pick(x,'location equipment procedure frequency custom_days minutes lead_days blocking'),
   {area:'maintenance',title:name,room:room(x.room_id),unit_local:true,planned_at:options.at});
 }else if(k==='cleaning'||k==='maintenance'){
  body.area=k;
  for(const [f,type] of Object.entries({procedures:'procedure',criteria:'inspection',materials:'material',linen:'linen'}))
   if(cfg[f])cfg[f]=cfg[f].map(id=>target(id,type));
  for(const row of cfg.checklist)if(row.catalog_id)row.catalog_id=target(row.catalog_id,'procedure');
 }else{
  delete cfg.checklist;
  if(k==='equipment')body.parent_id=target(x.parent_id,'maintenance_category');
 }
 if(cfg.room_id)cfg.room_id=room(cfg.room_id);
 return {type:k,body};
}
function graph(d,to,name,index){
 const rows=d.settings.filter(x=>x.kind!=='modality');
 if(!rows.some(x=>x.kind==='period'))throw Error('Selecione pelo menos um período.');
 const marker=id=>'@'+index+'-'+id;
 const plan=d.plans[0],id=marker(plan.id);
 const out=[{type:'plan',key:id,body:{name,description:plan.description||''}}];
 const dependency=(v,type)=>{
  const row=dep(type==='service'?d.services:rows.filter(x=>x.kind===type),v);
  if(!usable(row)&&type!=='period')throw Error('Dependência inativa — '+row.name);
  return marker(row.id);
 };
 for(const type of ['service','period','package','price','rule']){
  for(const r of type==='service'?d.services:rows.filter(x=>x.kind===type)){
   const cfg=structuredClone(r.config);
   if(type==='period')cfg.managed=true;
   else if(!usable(r))throw Error('Retire da seleção o cadastro inativo — '+r.name);
   if(cfg.period_id)cfg.period_id=dependency(cfg.period_id,'period');
   for(const kind of ['package','service'])if(cfg[kind+'_ids'])cfg[kind+'_ids']=cfg[kind+'_ids'].map(v=>dependency(v,kind));
   if(type==='price'){
    for(const f of ['category','occupancy']){
     const target=byName(to.classifications.filter(y=>y.kind===f),{name:cfg[f]});
     cfg[f+'_id']=target.id;cfg[f]=target.name;
    }
    if(cfg.modality_id)cfg.modality_id=byName(sources(to,'modality'),dep(d.settings,cfg.modality_id)).id;
   }
   const title=name+' · '+(type==='period'?'P'+out.length+' '+(cfg.label||'Vigência'):r.name);
   out.push({type,key:marker(r.id),enable:r.active!==false,body:{name:title,description:r.description||'',config:cfg,...(type==='service'?{}:{plan_id:id})}});
  }
 }
 return out;
}
export function commands(k,x,from,to,opt){
 const names=opt.names.map(n=>n.trim()).filter(Boolean);
 if(!names.length||names.length>100||new Set(names.map(key)).size!==names.length)throw Error('Informe nomes distintos.');
 let rows;
 if(k==='structure')rows=names.flatMap((n,i)=>graph(from,to,n,i));
 else if(from.catalog)rows=names.map(n=>workCommand(k,x,from,to,n,opt));
 else if(['service','product'].includes(k))rows=names.map(name=>({type:'service',body:{name,description:x.description||'',config:x.config}}));
 else{
  const data=prepare(k,x,from,to,{...opt,names});
  if(k==='period')rows=data[0].periods.slice(-names.length).map(({active,...cfg})=>({type:'period',body:{name:cfg.label,config:{...cfg,managed:true},plan_id:opt.plan}}));
  else rows=data.map(body=>({type:k,body}));
 }
 if(k==='structure'&&rows.filter(x=>x.type==='period').length>50*names.length)throw Error('Limite de 50 períodos por tarifa.');
 const used=new Set();
 for(const {type,body} of rows){
  const sig=type+'|'+key(body.name);
  const existing=type==='rooms'?to.items:type==='plan'?to.plans:type==='service'?to.services:
   type==='schedule'?to.schedules:to.types?to.types.filter(y=>y.area===type).concat(to.catalog.filter(y=>y.kind===type)):to.settings.filter(y=>y.kind===type);
  if(!body.name.trim()||body.name.length>100||used.has(sig)||existing.some(y=>key(y.name||y.title)===key(body.name)))
   throw Error('Nome repetido ou maior que 100 caracteres — '+body.name);
  used.add(sig);
 }
 return rows;
}
