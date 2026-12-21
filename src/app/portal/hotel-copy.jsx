"use client";
import {useState,useEffect,useRef} from 'react';
import {groups,sequence,types} from './hotel-copy.mjs';
import {WindowFields,Priority,priorityLabel} from './hotel-tariff-fields';

function Select({title,values=[],value,set,byName=false}){
 return <label>{title}<select required value={value||''} onChange={e=>set(e.target.value)}>
  <option value="">Selecione</option>{values.map(r=><option key={r.id} value={byName?r.name:r.id}>{r.name}</option>)}</select></label>;
}
export default function HotelCopy({area,unit,data,done,servicesOnly=false}){
 const [open,setOpen]=useState(false);
 const advanced=data.copyTier==='INTEGRA';
 const kinds=(servicesOnly?['service','product']:groups[area]).filter(k=>advanced||k!=='structure');
 const [kind,K]=useState(kinds[0]),[dest,D]=useState(unit),[source,S]=useState(''),[model,T]=useState(null);
 const [form,F]=useState({}),[options,L]=useState(null),[revision,R]=useState(0);
 const [note,N]=useState(''),[busy,B]=useState(false),[preview,P]=useState(null),[modelName,M]=useState('');
 const request=useRef(null);
 const endpoint='/api/portal/hotelaria?duplicate=1&kind='+(area==='cleaning'||area==='maintenance'?'work':area)+'&unit='+encodeURIComponent(unit);
 const title=uid=>data.units.find(u=>u.id===uid)?.name;
 const useModel=model?.active&&!source;
 const base={area,kind,dest,source,model:model?.id,version:model?.version};
 async function send(body,signal){
  const r=await fetch(endpoint,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal});
  const value=await r.json();if(!r.ok)throw Error(value.message||'Não foi possível concluir a operação.');
  return value;
 }
 useEffect(()=>{
  if(!open)return;
  const ctrl=new AbortController();
  L(null);P(null);
  send({...base,action:'options',model:useModel?model.id:undefined},ctrl.signal)
   .then(d=>{if(!ctrl.signal.aborted)L(d)}).catch(e=>{if(!ctrl.signal.aborted)N(e.message)});
  return ()=>ctrl.abort();
 },[open,kind,dest,source,model,revision,unit]);
 function reset(){F({});N('');P(null);request.current=null}
 function field(k,v){F(f=>({...f,[k]:v}));P(null);N('');request.current=null}
 const numbered=advanced&&kind==='rooms'&&form.auto;
 const seq={prefix:form.prefix||'',start:form.start??1,count:form.count??1,width:form.width??2};
 let names=(form.names||'').split('\n').map(s=>s.trim()).filter(Boolean);
 if(numbered)try{names=sequence(seq)}catch{names=[]}
 const selection=options?.children?.filter(x=>!form.skip?.includes(x.id)).map(x=>x.id);
 async function run(action){
  if(busy)return;
  B(true);N('');
  try{
   const body={...base,action,selection};
   if(action==='preview'||action==='copy'){
    Object.assign(body,{plan:form.plan,occupancy:form.occupancy,category:form.category?.slice(0,names.length),
     modality:form.modality,windows:form.windows,at:form.at,...(numbered?{sequence:seq}:{names})});
    if(action==='copy')body.proof=preview.proof;
   }else{
    body.dest=unit;body.name=modelName;
    if((action!=='save'||model)&&(!window.confirm('Confirmar alteração do modelo '+(model?.name||modelName)+'?')))return;
   }
   if(action!=='preview'){
    const fingerprint=JSON.stringify(body);
    if(request.current?.fingerprint!==fingerprint)request.current={fingerprint,id:crypto.randomUUID()};
    body.request=request.current.id;
   }
   const result=await send(body);
   if(action==='preview'){P(result);return}
   if(action==='copy'){done('Cópia concluída em '+title(dest)+' · '+result.count+' registro(s) principal(is) e vinculados.');return}
   reset();T(null);S('');M('');R(v=>v+1);N('Modelos atualizados.');
  }catch(e){N(e.message)}finally{B(false)}
 }
 const action=(text,fn,disabled=false)=><button type="button" className="ghost-button" disabled={disabled} onClick={fn}>{text}</button>;
 const ready=source||useModel;
 return <details className="client-panel" style={{marginBlock:14}} onToggle={e=>setOpen(e.currentTarget.open)}>
  <summary style={{cursor:'pointer',fontWeight:700}}>Duplicar cadastro{advanced?' · Lote e modelos':''}</summary>
  {open&&<form onSubmit={e=>{e.preventDefault();run(preview?'copy':'preview')}}>
   <fieldset disabled={busy} className="hotel-guest-fields" style={{border:0,padding:0}}>
    {kinds.length>1&&<Select title="Tipo" value={kind} values={kinds.map(id=>({id,name:types[id]}))}
     set={v=>{reset();K(v);T(null);M('');S('')}}/>}
    {advanced&&<Select title="Unidade de destino" values={data.units} value={dest} set={v=>{reset();D(v)}}/>}
    {advanced&&options&&<fieldset style={{gridColumn:'1 / -1'}}><legend>Modelos de {title(unit)}</legend>
     <label>Modelo salvo<select value={model?.id||''} onChange={e=>{
      const row=options.models.find(x=>x.id===e.target.value);reset();T(row);S('');M(row?.name||'');
     }}><option value="">Usar cadastro atual</option>{options.models.map(x=><option key={x.id} value={x.id}>{x.name}{x.active?'':' · Inativo'}</option>)}</select></label>
     <label>Nome do modelo<input maxLength={100} value={modelName} onChange={e=>M(e.target.value)}/></label>
     {model&&<>{action('Renomear',()=>run('rename'),!modelName.trim())}
      {action(model.active?'Desativar':'Ativar',()=>run(model.active?'deactivate':'activate'))}
      {action('Excluir modelo',()=>run('delete'))}</>}
     {source&&source!=='replace'&&action(model?'Substituir configuração salva':'Salvar como modelo',()=>run('save'),!modelName.trim())}
     {model&&<p>{source?'Salve a substituição ou limpe a origem para usar o modelo.':model.active?'Configuração salva selecionada.':'Ative o modelo para utilizá-lo.'}</p>}
    </fieldset>}
    {options&&!useModel&&<label>Origem<select value={source} onChange={e=>{reset();S(e.target.value)}}>
     <option value="">Selecione</option>{options.items.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
    {useModel&&action('Editar configuração com outro cadastro',()=>{reset();S('replace')})}
    {options&&ready&&(!model||useModel||kind==='structure'&&source!=='replace')&&<>
     {kind==='structure'&&<fieldset style={{gridColumn:'1 / -1'}}><legend>Composição tarifária</legend>
      <p>Selecione os itens e seus vínculos. Cada grupo recebe o nome da nova tarifa como prefixo.</p>
      {options.children?.map(x=><label key={x.id} className="hotel-inline-check"><input type="checkbox" checked={!form.skip?.includes(x.id)}
       onChange={e=>field('skip',e.target.checked?form.skip.filter(v=>v!==x.id):[...(form.skip||[]),x.id])}/>{types[x.kind]} · {x.name}</label>)}
     </fieldset>}
     {advanced&&kind==='rooms'&&<label className="hotel-inline-check"><input type="checkbox" checked={!!numbered} onChange={e=>field('auto',e.target.checked)}/>Numeração automática</label>}
     {(!model||useModel)&&<>{numbered?<><label>Prefixo opcional<input value={seq.prefix} onChange={e=>field('prefix',e.target.value)}/></label>
      {[['start','Número inicial',0,999999999],['count','Quantidade',1,100],['width','Dígitos com zeros à esquerda',1,12]].map(([k,label,min,max])=>
       <label key={k}>{label}<input type="number" required min={min} max={max} value={seq[k]} onChange={e=>field(k,e.target.value)}/></label>)}
      <p>{names.join(' · ')}</p></>:<label>{advanced?'Novos nomes, um por linha':'Novo nome'}
       {advanced?<textarea required rows={3} value={form.names||''} onChange={e=>field('names',e.target.value)}/>:
       <input required value={form.names||''} onChange={e=>field('names',e.target.value)}/>}</label>}
     {(options.linked||['period','price'].includes(kind))&&<Select title="Tarifa de destino" values={options.plans} value={form.plan} set={v=>field('plan',v)}/>}
     {kind==='price'&&<><Select title="Modalidade" values={options.modalities} value={form.modality} set={v=>field('modality',v)}/>
      <Select title="Ocupação" values={options.classes.filter(c=>c.kind==='occupancy')} byName value={form.occupancy} set={v=>field('occupancy',v)}/>
      {names.map((n,i)=><Select key={i} title={'Categoria de '+n} values={options.classes.filter(c=>c.kind==='category')} byName value={form.category?.[i]}
       set={v=>field('category',Object.assign([...(form.category||[])],{[i]:v}))}/>)}</>}
     {kind==='period'&&names.map((n,i)=>{
      const value=form.windows?.[i]||options.window||{};
      const change=v=>field('windows',Object.assign([...(form.windows||[])],{[i]:v}));
      return <fieldset key={i}><legend>{n}</legend><WindowFields value={value} onChange={change}/><Priority value={value.priority} onChange={v=>change({...value,priority:v})}/></fieldset>
     })}
     {kind==='schedule'&&<label>Próxima execução no destino<input required type="datetime-local" value={form.at||''} onChange={e=>field('at',e.target.value)}/></label>}
     {['schedule','cleaning','maintenance'].includes(kind)&&<p>As cópias ficam inativas para revisão antes de gerar ordens.</p>}
     {preview&&<div style={{gridColumn:'1 / -1',maxHeight:'40vh',overflow:'auto'}}><h4>Revisão · {title(dest)}</h4>
      {preview.rows.map((r,i)=><p key={i}><strong>{types[r.type]} · {r.name}</strong> {[r.description,r.detail,r.config?.category,r.config?.occupancy,r.config?.label,
       r.config?.start,r.config?.end,r.config?.priority!=null&&priorityLabel(r.config.priority),r.config?.value!=null&&'Valor '+r.config.value].filter(Boolean).join(' · ')}</p>)}</div>}
     <button className="primary-button">{preview?'Confirmar cópia':'Revisar cópia'}</button>
     {action('Cancelar',()=>{reset();T(null);M('');S('')})}</>}
    </>}
   </fieldset>
   {note&&<p role="alert">{note}</p>}
  </form>}
 </details>;
}
