"use client";
import {useEffect,useState} from 'react';

const icons={
 fan:['🌀','Ventilador'],fridge:['🧊','Frigobar'],ac:['❄️','Ar-condicionado'],
 tv:['📺','TV'],bed:['🛏️','Cama'],wifi:['📶','Wi-Fi'],safe:['🔒','Cofre'],
 bath:['🛁','Banheira'],desk:['🪑','Mesa de trabalho'],other:['●','Outro'],
};
const examples=['Ventilador','Frigobar','Ar-condicionado','TV','Cama de solteiro','Cama de casal','Cama queen','Cama king'];
const blank={name:'',icon:'other'};

export function RoomFeatureIcons({items,details=false}){
 if(!items?.length)return null;
 return <span className={details?'hotel-room-features hotel-room-feature-details':'hotel-room-features'}>
  {items.map(({id,name,icon,quantity})=><span key={id} title={quantity>1?`${quantity} × ${name}`:name}>
   <span aria-hidden="true">{(icons[icon]||icons.other)[0]}</span>
   {details?<span>{quantity>1&&`${quantity} × `}{name}</span>:<>
    {quantity>1&&<small aria-hidden="true">{quantity}</small>}
    <span className="hotel-room-feature-label">{quantity>1&&`${quantity} × `}{name}</span>
   </>}
  </span>)}
 </span>;
}

export function RoomFeatureFields({catalog,items=[],onChange}){
 const selected=new Map(items.map(item=>[item.id,item]));
 return <details className="hotel-room-feature-editor">
  <summary>Itens do quarto{items.length>0&&` (${items.length})`}</summary>
  {catalog.length?<div className="hotel-room-feature-options">
   {catalog.map(item=>{
    const entry=selected.get(item.id);
    return <div key={item.id}>
     <label className="hotel-inline-check">
      <input type="checkbox" checked={!!entry} disabled={!entry&&items.length>=30}
       onChange={e=>onChange(e.target.checked?[...items,{...item,quantity:1}]:items.filter(x=>x.id!==item.id))}/>
      <span aria-hidden="true">{(icons[item.icon]||icons.other)[0]}</span> {item.name}
     </label>
     {entry&&<input type="number" aria-label={`Quantidade de ${item.name}`} required min="1" max="100"
      value={entry.quantity} onChange={e=>onChange(items.map(x=>x.id===item.id?{...x,quantity:e.target.valueAsNumber||''}:x))}/>}
    </div>;
   })}
  </div>:<p>Cadastre os itens na aba Itens do quarto.</p>}
 </details>;
}

import Dialog from './hotel-action-dialog';
export default function RoomFeatureCatalog({readCache,onSaved}){ const [editing,O]=useState(false);
 const [unit,setUnit]=useState(''),[data,setData]=useState({units:[],items:[]});
 const [form,setForm]=useState(blank),[revision,refresh]=useState(0);
 const [busy,setBusy]=useState(true),[message,setMessage]=useState('');
 const scope=unit||((data.units?.length===1&&data.units[0].id)||'');
 const url=`/api/portal/hotelaria?kind=catalog&featureItems=1&unit=${encodeURIComponent(unit)}`;
 const editUrl=`/api/portal/hotelaria?kind=catalog&featureItems=1&unit=${encodeURIComponent(scope)}`;

 useEffect(()=>{
  let current=true;
  setBusy(true);
  const read=readCache?readCache.read(url):fetch(url,{cache:'no-store'}).then(async response=>{
   const result=await response.json();
   if(!response.ok)throw Error(result.message);
   return result;
  });
  read.then(result=>{if(current)setData(result);})
   .catch(error=>{if(current)setMessage(error.message);})
   .finally(()=>{if(current)setBusy(false);});
  return()=>{current=false;};
 },[url,revision,readCache]);

 async function save(event){
  event.preventDefault();
  if(!scope||!data.writable||busy)return;
  setBusy(true);
  setMessage('');
  try{
   const response=await fetch(editUrl,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...form,kind:'room_feature',action:form.id?'edit':'create'})});
   const result=await response.json();
   if(!response.ok)throw Error(result.message);
   setForm(blank);
   O(false);setMessage('Item salvo.');
   onSaved?.('catalog');
   refresh(value=>value+1);
  }catch(error){setMessage(error.message);setBusy(false);}
 }

 return <section className="client-panel hotel-cadastro">
  <h2>Itens do quarto</h2>
  <p>Os itens deste catálogo podem ser selecionados nas acomodações da organização.</p>
  <label>Unidade <select value={scope} disabled={busy} onChange={e=>{
   setUnit(e.target.value);setForm(blank);setMessage('');
   }}>
   <option value="">Selecione</option>
   {data.units?.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
  </select></label>
  {busy&&<p role="status">Carregando…</p>}
  {message&&<p role="status">{message}</p>}
  {scope&&data.writable&&<button className="primary-button" onClick={()=>{setForm(blank);setMessage('');O(true)}}>Novo item</button>}
 {editing&&<Dialog guard busy={busy} error={message} title={form.id?'Editar item':'Novo item'} onClose={()=>O(false)} footer={<button className="primary-button" form="feature-editor" disabled={busy}>Salvar item</button>}><form id="feature-editor" onSubmit={save} className="hotel-guest-toolbar">
   {!form.id&&<label>Sugestão<select value="" onChange={e=>{
    const name=e.target.value;if(name)setForm({name,icon:Object.keys(icons).find(k=>icons[k][1]===name)||'bed'});
   }}><option value="">Selecione</option>{examples.map(name=><option key={name}>{name}</option>)}</select></label>}
   <label>Nome<input value={form.name} required maxLength={80} onChange={e=>setForm({...form,name:e.target.value})}/></label>
   <label>Ícone<select value={form.icon} onChange={e=>setForm({...form,icon:e.target.value})}>
    {Object.entries(icons).map(([key,[glyph,label]])=><option key={key} value={key}>{glyph} {label}</option>)}
   </select></label>
   
  </form></Dialog>}
  {scope&&<div className="activity-list hotel-records">
   {data.items?.map(item=><div key={item.id}>
    <RoomFeatureIcons items={[item]} details/>
    {data.writable&&<button className="ghost-button" disabled={busy} onClick={()=>{setForm(item);setMessage('');O(true)}}>Editar</button>}
   </div>)}
  </div>}
 </section>;
}
