import {choices,commands,freezeSource,sources} from '../../../portal/hotel-copy.mjs';

const collator=new Intl.Collator('pt-BR',{numeric:true,sensitivity:'base'});
export function naturalRooms(rows){
 return rows.slice().sort((a,b)=>collator.compare(a.name,b.name)||String(a.name).localeCompare(String(b.name),'pt-BR'));
}
function requireValue(valid,message='Confira os campos da duplicação.'){
 if(!valid)throw Error(message);
}
const normalized=s=>String(s||'').trim().toLowerCase();
function windowData(c){
 const data={};
 for(const k of ['recurrence','priority','start','end','weekdays','label','active'])if(c[k]!=null)data[k]=c[k];
 requireValue(!data.start||!data.end||data.start<=data.end,'A data final deve ser posterior ou igual à inicial.');
 if(data.recurrence==='weekly')requireValue(data.weekdays?.length,'Selecione dias da semana.');
 return data;
}
export function individual(kind,original,from,draft){
 const name=String(draft.name||draft.title||'').trim();
 requireValue(name&&name.length<=100&&normalized(name)!==normalized(original.config?.label||original.name||original.title),'Informe uma nova identificação de até 100 caracteres.');
 const cfg=draft.config||{};
 const x={...draft,id:original.id,name,kind:original.kind,area:original.area,config:cfg};
 const opts={names:[name]};
 if(kind==='rooms'){
  x.capacity=Number(x.capacity);
  requireValue(Number.isInteger(x.capacity)&&x.capacity>0&&x.capacity<=100);
  requireValue(Array.isArray(x.room_features)&&x.room_features.length<=30&&new Set(x.room_features.map(r=>r.id)).size===x.room_features.length&&x.room_features.every(r=>Number.isInteger(r.quantity)&&r.quantity>=1&&r.quantity<=100),'Confira os itens da acomodação.');
 }else if(kind==='plan'){
  requireValue(Array.isArray(draft.periods)&&draft.periods.length>0&&draft.periods.length<=50);
  const periods=draft.periods.map(windowData);
  requireValue(!from.plans.some(p=>normalized(p.name)===normalized(name)),'Tarifa já cadastrada.');
  return [{type:'plan',body:{name,description:draft.description||'',periods}}];
 }else if(kind==='modality'){
  requireValue(!from.settings.some(r=>r.kind===kind&&normalized(r.name)===normalized(name)),'Modalidade já cadastrada.');
  return [{type:kind,body:{name,description:draft.description||'',config:{}}}];
 }else if(kind==='period'){
  opts.plan=original.plan_id;x.plan_id=original.plan_id;x.config=windowData(cfg);
 }else if(['price','package','rule'].includes(kind)){
  opts.plan=draft.plan_id||'';
  if(kind==='price'){
   opts.category=[cfg.category];opts.occupancy=cfg.occupancy;opts.modality=cfg.modality_id;
  }
  if(cfg.period_id)requireValue(sources(from,'period').some(r=>r.id===cfg.period_id&&r.plan_id===opts.plan),'Período incompatível com a tarifa.');
 }else if(['product','service'].includes(kind)){
  requireValue((cfg.item_kind||'service')===kind,'Mantenha o tipo do cadastro de origem.');
 }else if(kind==='schedule'){
  opts.at=draft.planned_at;x.room_id=draft.room||null;
 }else if(kind==='maintenance_category'){
  requireValue(!from.catalog.some(r=>r.kind===kind&&normalized(r.name)===normalized(name)),'Categoria já cadastrada.');
  const {description,group,position}=cfg;
  return [{type:kind,body:{name,config:{description,group,position}}}];
 }
 // A projeção de 10.5.1 elimina IDs de escrita, históricos e campos operacionais.
 const snapshot=freezeSource(kind,x,from);
 const item=choices(snapshot,kind)[0];
 requireValue(item);
 return commands(kind,item,snapshot,from,opts);
}
