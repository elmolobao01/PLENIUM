import {individual} from './individual.mjs';
import {createHash} from 'node:crypto';
import {choices,commands,freezeSource,groups,sequence,structureRows} from '../../../portal/hotel-copy.mjs';

const id=v=>typeof v==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v);
const check=(ok,msg='Operação de cópia inválida.')=>{if(!ok)throw Error(msg)};
const label=x=>x.config?.label||x.name||x.title;
const brief=x=>({id:x.id,name:label(x),kind:x.kind});
const options=(d,k)=>choices(d,k).map(brief);
export async function copyOperation(input,tier,limit,rpc){
 const {area,kind,action,model,version,request,source}=input;
 check(['ECO','INTEGRA'].includes(tier),'Licença insuficiente.');
 const plus=tier==='INTEGRA';
 check(Object.hasOwn(groups,area)&&(groups[area].includes(kind)||input.draft&&((area==='rates'&&kind==='modality')||(area==='maintenance'&&kind==='maintenance_category'))));
 check(['options','preview','copy','save','rename','activate','deactivate','delete'].includes(action));
 check(plus||(!model&&kind!=='structure'&&!input.sequence&&['options','preview','copy'].includes(action)),'Recurso exclusivo do INTEGRA.');
 if(model)check(id(model)&&Number.isInteger(version));
 if(['rename','activate','deactivate','delete'].includes(action))check(model);
 const section=['cleaning','maintenance'].includes(area)?'work':area;
 const base={section,kind,action:action==='preview'?'copy':action,model:model||null,version:version||null};
 const write=!['options','preview'].includes(action);
 if(write){
  check(id(request));
  const {proof,...intent}=input;
  check(JSON.stringify(intent).length<=64000);
  Object.assign(base,{request,intent});
  const saved=await rpc({...base,op:'status'});
  if(saved.ok)return saved;
 }
 if(['save','rename'].includes(action)){
  check(typeof input.name==='string'&&input.name.trim().length>0&&input.name.length<=100,'Informe o nome do modelo.');
  base.name=input.name.trim();
 }
 if(['rename','activate','deactivate','delete'].includes(action))return rpc({...base,op:'commit'});
 const view=await rpc({...base,op:'read',action:action==='options'?'copy':base.action});
 const from=view.source,to=view.dest;
 const item=choices(from,kind).find(x=>model&&action!=='save'||x.id===source);
 if(action==='options'){
  const models=plus?await rpc({...base,op:'models'}):[];
  const out={models,items:options(from,kind),linked:!!item?.plan_id};
  if(kind==='structure'&&item)out.children=structureRows(from,item.id).map(brief);
  if(kind==='period'&&item)out.window=Object.fromEntries(Object.entries(item.config).filter(([k])=>['start','end','weekdays','recurrence','priority','label'].includes(k)));
  if(section==='rates'){
   out.plans=options(to,'plan');
   out.modalities=to.settings.filter(x=>x.kind==='modality'&&x.active).map(brief);
   out.classes=to.classifications.filter(x=>x.active).map(brief);
  }
  return out;
 }
 check(item,'Escolha uma origem disponível.');
 if(kind==='structure'&&input.selection!==undefined)check(Array.isArray(input.selection)&&input.selection.every(id),'Seleção inválida.');
 if(input.draft){
  check(!model&&!input.sequence&&!input.names&&!input.selection&&kind!=='structure'&&['preview','copy'].includes(action));
  const commands=individual(kind,item,from,input.draft);
  check(commands.length===1);
  const proof=createHash('sha256').update(JSON.stringify([item,input.dest,commands])).digest('hex');
  if(!write)return {proof};
  check(proof===input.proof,'A origem mudou. Confira a duplicação.');
  if(kind==='rooms')check(to.items.filter(x=>x.active).length<limit,'Limite contratual de acomodações excedido.');
  return rpc({...base,...view,commands,count:1,op:'commit'});
 }
 const snap=model&&action!=='save'&&kind!=='structure'?from:freezeSource(kind,item,from,input.selection);
 if(kind==='period'&&input.windows){
  check(Array.isArray(input.windows));
  for(const r of input.windows.filter(Boolean))check(typeof r==='object'&&Object.keys(r).every(k=>['start','end','weekdays','dated','recurrence','priority','label','managed'].includes(k)),'Janela de período inválida.');
 }
 if(action==='save'){
  if(kind==='structure')commands(kind,item,snap,{...to,plans:[],services:[],settings:to.settings.filter(x=>x.kind==='modality')},{names:['Modelo']});
  return rpc({...base,source:from,snapshot:snap,op:'commit'});
 }
 const names=input.sequence?sequence(input.sequence):input.names;
 check(Array.isArray(names)&&names.every(v=>typeof v==='string'&&v.trim().length>0)&&names.length>0&&(plus||names.length===1));
 if(kind==='rooms')check(to.items.filter(x=>x.active).length+names.length<=limit,'Limite contratual de acomodações excedido.');
 const row=choices(snap,kind)[0];
 const opts={names,plan:input.plan||'',category:input.category||[],occupancy:input.occupancy,modality:input.modality,at:input.at,windows:input.windows};
 const batch=commands(kind,row,snap,to,opts);
 const proof=createHash('sha256').update(JSON.stringify([input.dest,batch])).digest('hex');
 if(!write)return {proof,rows:batch.map(({type,body:b})=>({type,name:b.name,description:b.description,config:b.config,
  detail:[b.category,b.floor,b.capacity&&b.capacity+' pessoas',b.occupancy_type,b.accommodation_type,b.planned_at,
   ...(b.room_features||[]).map(f=>f.quantity+' × '+to.featureItems.find(x=>x.id===f.id)?.name),
   ...(b.periods||[]).map(p=>[p.label,p.start,p.end,p.priority].filter(Boolean).join(' '))].filter(Boolean).join(' · ')}))};
 check(proof===input.proof,'A prévia mudou. Revise novamente.');
 return rpc({...base,...view,commands:batch,count:names.length,op:'commit'});
}
