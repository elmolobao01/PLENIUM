"use client";
import {useState,useEffect} from 'react';
import {prepare,sources,types} from './hotel-copy.mjs';
import {WindowFields,Priority,priorityLabel} from './hotel-tariff-fields';

const url=(kind,unit)=>'/api/portal/hotelaria?kind='+kind+'&unit='+encodeURIComponent(unit);
async function read(kind,unit){
 const res=await fetch(url(kind,unit),{cache:'no-store'});
 const data=await res.json();
 if(!res.ok)throw Error(data.message);
 if(kind==='rooms'){
  for(let page=1;data.more;page++){
   const next=await fetch(url(kind,unit)+'&page='+page,{cache:'no-store'});
   const d=await next.json();
   if(!next.ok||!d.items?.length||d.items.some(x=>data.items.some(y=>y.id===x.id)))throw Error('Atualize a lista de acomodações.');
   data.items.push(...d.items);data.more=d.more;
  }
 }
 return data;
}
const label=x=>x.config?.label||x.name;
const active=(data,k)=>data.classifications.filter(x=>x.active&&x.kind===k);
export default function HotelCopy({area,unit,data,done}){
 const [kind,K]=useState(area==='rooms'?'rooms':'plan'),[id,I]=useState(''),[dest,D]=useState(unit);
 const [target,T]=useState(null),[note,N]=useState(''),[busy,B]=useState(false),[preview,P]=useState(null);
 const [modelList,L]=useState([]),[plan,H]=useState(''),[names,F]=useState(''),[windows,W]=useState([]);
 const [modality,M]=useState(''),[occupancy,O]=useState(''),[category,C]=useState([]);
 const advanced=data.copyTier==='INTEGRA';
 const storage='plenium.models.'+data.copyScope+'.'+unit+'.'+area;
 const rows=sources(data,kind),item=rows.find(x=>x.id===id);
 const list=names.split('\n').map(n=>n.trim()).filter(Boolean);
 const to=dest===unit?data:target;
 useEffect(()=>{if(advanced)try{const v=JSON.parse(localStorage.getItem(storage)||'[]');if(Array.isArray(v))L(v.filter(x=>x?.id&&Object.hasOwn(types,x.kind)&&(area==='rooms')===(x.kind==='rooms')))}catch{}},[storage,advanced]);
 useEffect(()=>{
  let live=true;T(null);
  if(dest!==unit)read(area,dest).then(d=>{if(live)T(d)}).catch(e=>{if(live)N(e.message)});
  return ()=>{live=false};
 },[dest,unit,area]);
 function reset(k,i=''){K(k);I(i);H('');M('');O('');C([]);W([]);F('');P(null);N('')}
 function models(v){try{localStorage.setItem(storage,JSON.stringify(v));L(v)}catch{N('Armazenamento local indisponível.')}}
 const options={names:list,plan,category:category.slice(0,list.length),modality,occupancy,windows};
 async function submit(e){
  e.preventDefault();if(!item||!to||busy)return;
  B(true);N('');let saved=0;
  try{
   const body=prepare(kind,item,data,to,options);
   if(!preview){P(body);return}
   const fresh=await read(area,dest);
   const origin=dest===unit?fresh:await read(area,unit);
   const current=sources(origin,kind).find(x=>x.id===id);
   if(!current||origin.copyScope!==data.copyScope||fresh.copyTier!==data.copyTier||
     JSON.stringify(prepare(kind,current,origin,fresh,options))!==JSON.stringify(preview))
    throw Error('Origem ou destino alterado. Atualize a página antes de revisar.');
   for(const row of body){
    const result=await fetch(url(area,dest)+'&copy='+encodeURIComponent(unit)+'&mode='+(list.length>1?'batch':'single'),{
     method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(row)});
    if(!result.ok)throw Error((await result.json()).message||'Gravação recusada.');
    saved++;
   }
   done('Cópia concluída em '+data.units.find(x=>x.id===dest).name+' — '+list.join(', '));
  }catch(error){
   P(null);
   const msg=(saved?'Gravados — '+list.slice(0,saved).join(', ')+'. Lote interrompido. ':'')+error.message;
   if(saved)done(msg);else N(msg);
  }finally{B(false)}
 }
 const select=(title,values,value,set,byName=false)=><label>{title}<select required value={value||''} onChange={e=>set(e.target.value)}>
  <option value="">Selecione</option>{values.map(r=><option key={r.id} value={byName?r.name:r.id}>{label(r)}</option>)}</select></label>;
 return <details className="client-panel" style={{marginBlock:14}}>
  <summary style={{cursor:'pointer',fontWeight:700}}>Duplicar cadastro{advanced?' · Lote e modelos':''}</summary>
  <form onSubmit={submit} onChange={()=>{P(null);N('')}}>
   <fieldset disabled={busy} className="hotel-guest-fields" style={{border:0,padding:0}}>
    {advanced&&<div style={{gridColumn:'1 / -1'}}><p>Modelos deste navegador usam a versão atual do cadastro de origem.</p>
     {modelList.map(m=><span key={m.id}><button type="button" className="ghost-button" onClick={()=>reset(m.kind,m.id)}>{types[m.kind]} · {label(sources(data,m.kind).find(x=>x.id===m.id)||{})||'Indisponível nesta página'}</button>
     <button type="button" aria-label="Remover modelo" onClick={()=>models(modelList.filter(x=>x.id!==m.id))}>×</button></span>)}</div>}
    {area==='rates'&&<label>Tipo<select value={kind} onChange={e=>reset(e.target.value)}>{Object.keys(types).slice(1).map(k=><option key={k} value={k}>{types[k]}</option>)}</select></label>}
    <label>Origem<select required value={id} onChange={e=>reset(kind,e.target.value)}><option value="">Selecione</option>
     {rows.map(x=><option key={x.id} value={x.id}>{[label(x),data.plans?.find(p=>p.id===x.plan_id)?.name,x.config?.category,x.config?.occupancy].filter(Boolean).join(' · ')}</option>)}</select></label>
    {advanced&&item&&!modelList.some(m=>m.id===id)&&<button type="button" className="ghost-button" onClick={()=>models([...modelList,{id,kind}])}>Salvar como modelo</button>}
    {advanced&&select('Unidade de destino',data.units,dest,v=>{T(null);D(v);reset(kind,id)})}
    {item&&to&&<>
     <label>{advanced?'Novos nomes, um por linha':'Novo nome'}{advanced?<textarea required rows={3} value={names} onChange={e=>F(e.target.value)}/>:<input required value={names} onChange={e=>F(e.target.value)}/>}</label>
     {kind!=='rooms'&&kind!=='plan'&&(item.plan_id||['period','price'].includes(kind))&&select('Tarifa de destino',sources(to,'plan'),plan,H)}
     {kind==='price'&&<>{select('Modalidade',sources(to,'modality'),modality,M)}{select('Ocupação',active(to,'occupancy'),occupancy,O,true)}
      {list.map((n,i)=><div key={i}>{select('Categoria de '+n,active(to,'category'),category[i],v=>C(a=>Object.assign([...a],{[i]:v})),true)}</div>)}</>}
     {kind==='period'&&list.map((n,i)=>{
      const value={...item.config,...windows[i]};
      const change=v=>W(a=>Object.assign([...a],{[i]:v}));
      return <fieldset key={i}><legend>{n}</legend><WindowFields value={value} onChange={change}/><Priority value={value.priority} onChange={v=>change({...value,priority:v})}/></fieldset>
     })}
     {preview&&<div style={{gridColumn:'1 / -1'}}><h4>Revisão · {data.units.find(x=>x.id===dest)?.name}</h4>
      {preview.map(r=><div key={r.name}><strong>{r.name}</strong> · {[r.category,r.accommodation_type,r.floor,r.occupancy_type,r.capacity&&r.capacity+' pessoas',to.plans?.find(x=>x.id===r.plan_id)?.name,r.config?.category,r.config?.occupancy,r.config?.mode,r.config?.type,r.config?.value!=null?'Valor '+r.config.value:null,r.config?.nights&&r.config.nights+' noites',
       ...r.room_features?.map(f=>f.quantity+' × '+to.featureItems.find(x=>x.id===f.id)?.name)||[],
       ...r.config?.service_ids?.map(id=>to.services.find(x=>x.id===id)?.name)||[],
       ...r.config?.package_ids?.map(id=>to.settings.find(x=>x.id===id)?.name)||[]].filter(Boolean).join(' · ')}
       {(r.periods||[r.config]).filter(Boolean).map((p,i)=><small key={i} style={{display:'block'}}>{[p.label,p.recurrence,p.start,p.end,p.priority!=null&&priorityLabel(p.priority),p.active===false&&'Inativo'].filter(Boolean).join(' · ')}</small>)}</div>)}
      <p>Confira os vínculos e a vigência. A tarifa inclui seus períodos. Diárias, pacotes e regras são copiados separadamente. Cada gravação concluída será mantida se o lote parar.</p></div>}
     <button className="primary-button">{preview?'Confirmar cópia':'Revisar cópia'}</button>
     <button type="button" className="ghost-button" onClick={()=>reset(kind)}>Cancelar</button>
    </>}
   </fieldset>
   {note&&<p role="alert">{note}</p>}
  </form>
 </details>;
}
