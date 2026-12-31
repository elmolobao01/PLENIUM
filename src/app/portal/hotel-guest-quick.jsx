"use client";
import {documentKey} from '../../lib/hotel-document.mjs';
import {useEffect,useId,useRef,useState} from 'react';

const keyOf=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR').trim().replace(/\s+/g,' ');

export function GuestPicker({unit,guests=[],value,onChange,onSelect,label='Hóspede titular',restricted=false,excluded=[]}) {
 const list=useId();
 const [term,setTerm]=useState('');
 const [open,setOpen]=useState(false);
 const [cursor,setCursor]=useState(-1);
 const [lookup,setLookup]=useState(null);
 const [picked,setPicked]=useState(null);
 const cache=useRef(new Map());
 const selected=guests.find(g=>g.id===value)||(picked?.id===value?picked:null);
 const key=keyOf(term);
 const validResult=lookup?.key===key&&lookup.unit===unit?lookup:null;
 const local=guests.filter(g=>key.split(' ').every(word=>keyOf(g.name).includes(word)));
 const allowed=restricted?new Set(guests.map(g=>g.id)):null;
 const options=[...new Map([...(validResult?.items||[]),...local].map(g=>[g.id,g])).values()]
  .filter(g=>(!allowed||allowed.has(g.id))&&!excluded.includes(g.id)).slice(0,12);
 useEffect(()=>{
  if(!open||!unit||key.length<2)return;
  const cacheKey=JSON.stringify([unit,key]);
  const entry=cache.current.get(cacheKey);
  if(entry&&Date.now()-entry.at<30000){setLookup(entry.result);return;}
  const controller=new AbortController();
  const timer=setTimeout(async()=>{
   try{
    const cpf=documentKey({cpf:term});
    const r=cpf?await fetch('/api/portal/hotelaria?kind=guests&identify=1&unit='+encodeURIComponent(unit),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({cpf:term}),cache:'no-store',signal:controller.signal}):await fetch(`/api/portal/hotelaria?kind=guests&unit=${encodeURIComponent(unit)}&lookup=${encodeURIComponent(term.trim())}`,
     {cache:'no-store',signal:controller.signal});
    const d=await r.json();
    if(!r.ok||!Array.isArray(d.items))throw Error(d.message||'Não foi possível pesquisar hóspedes.');
    if(controller.signal.aborted)return;
    if(cpf&&d.items.length===1&&!excluded.includes(d.items[0].id)&&(!restricted||allowed.has(d.items[0].id))){choose(d.items[0]);return}
    const result={key,unit,items:d.items};
    if(cache.current.size>=20)cache.current.delete(cache.current.keys().next().value);
    cache.current.set(cacheKey,{at:Date.now(),result});
    setLookup(result);
   }catch(e){if(!controller.signal.aborted)setLookup({key,unit,error:e.message||'Pesquisa indisponível.'});}
  },250);
  return()=>{clearTimeout(timer);controller.abort();};
 },[unit,key,open]);
 function choose(g){
  setPicked(g);setTerm('');setOpen(false);setCursor(-1);onSelect?.(g);onChange(g.id);
 }
 return <div className="hotel-guest-picker" onBlur={e=>{
  if(!e.currentTarget.contains(e.relatedTarget)){setOpen(false);setCursor(-1);}
 }}>
  <label>{label}<input role="combobox" aria-autocomplete="list" aria-expanded={open}
   aria-controls={open?list:undefined} aria-activedescendant={open&&options[cursor]?`${list}-${cursor}`:undefined}
   type="text" autoComplete="off" maxLength={120} placeholder="Nome, CPF ou RG"
   value={selected&&!open?selected.name:term}
   onFocus={()=>{setTerm(selected?.name||term);setOpen(true);}}
   onChange={e=>{setTerm(e.target.value);setOpen(true);setCursor(-1);if(value)onChange('');}}
   onKeyDown={e=>{
    if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();setOpen(false);}
    else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
     e.preventDefault();setOpen(true);
     setCursor(i=>Math.min(options.length-1,Math.max(0,i+(e.key==='ArrowDown'?1:-1))));
    }else if(e.key==='Enter'&&open){e.preventDefault();if(options[cursor])choose(options[cursor]);}
   }}/></label>
  {open&&<div className="hotel-guest-results">
   <div role="listbox" id={list} aria-label={label}>{options.map((g,i)=><button key={g.id} id={`${list}-${i}`}
    type="button" role="option" aria-selected={i===cursor||g.id===value}
    onMouseDown={e=>e.preventDefault()} onClick={()=>choose(g)}>{g.name}</button>)}</div>
   {validResult?.error?<p role="alert">{validResult.error}</p>:
    unit&&key.length>=2&&!validResult?<p role="status">Pesquisando…</p>:
    !options.length&&<p role="status">{key.length<2?'Digite pelo menos dois caracteres.':'Nenhum hóspede encontrado.'}</p>}
  </div>}
 </div>;
}

export function QuickGuest({unit,guest,onClose,onSaved,prefill,stay,complete=false}) {
 const dialog=useRef(null);
 const regular=!!stay||complete;
 const [form,setForm]=useState({name:guest?.name||'',...prefill});
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const [loading,setLoading]=useState(!!guest);
 const initial=useRef(null);
 useEffect(()=>{dialog.current?.showModal()},[]);
 useEffect(()=>{
  if(!guest)return;
  const controller=new AbortController();
  fetch(`/api/portal/hotelaria?kind=guests&unit=${encodeURIComponent(unit)}&guestId=${encodeURIComponent(guest.id)}${stay?"&stay="+encodeURIComponent(stay):""}`,
   {cache:'no-store',signal:controller.signal}).then(async r=>{
    const d=await r.json();if(!r.ok||!d.guest)throw Error(d.message||'Cadastro indisponível.');
    if(controller.signal.aborted)return;
    const fields=Object.fromEntries(['name','cpf','rg','phone','email','birth_date','nationality','country','city','street','address_number','uf','passport','issuer','doc_kind'].map(k=>[k,d.guest[k]||'']));
    initial.current=fields;setForm({...fields,...(d.guest.suggested||{})});setLoading(false);
   }).catch(e=>{if(!controller.signal.aborted)setError(e.message)});
  return()=>controller.abort();
 },[unit,guest?.id]);
 async function save(e){
  e.preventDefault();e.stopPropagation();if(busy||loading)return;
  setBusy(true);setError('');
  try{
   if((!guest||regular)&&!/^\d{10,15}$/.test((form.phone||'').replace(/\D/g,'')))throw Error('Informe o telefone com DDD.');
   if((!guest||form.cpf||form.passport)&&!documentKey(form))throw Error('Confira o CPF ou o documento estrangeiro e o emissor.');
   const r=await fetch(`/api/portal/hotelaria?kind=guests&unit=${encodeURIComponent(unit)}`,{
    method:guest?'PATCH':'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...Object.fromEntries(Object.entries(form).filter(([k,v])=>k==='name'||!initial.current||v!==initial.current[k])),id:guest?.id,stay,complete_registration:regular})
   });
   const d=await r.json();if(!r.ok||!d.guest?.id)throw Error(d.message||'Não foi possível salvar o hóspede.');
   onSaved(d.guest);
  }catch(e){setError(e.message)}finally{setBusy(false)}
 }
 return <dialog className="hotel-guest-modal" ref={dialog} onCancel={e=>{e.preventDefault();if(!busy)onClose()}}>
  <div className="hotel-modal-heading"><h3>{regular?'Completar cadastro antes do check-in':guest?'Atualizar hóspede':'Cadastrar hóspede'}</h3>
   <button type="button" disabled={busy} onClick={onClose} aria-label="Fechar cadastro">×</button></div>
  <form onSubmit={save}><fieldset disabled={loading||busy} className="hotel-guest-fields">
   <label>Nome<input required maxLength={160} autoFocus value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
   <label>Documento estrangeiro<select value={form.doc_kind||'passport'} onChange={e=>setForm({...form,doc_kind:e.target.value})}><option value="passport">Passaporte</option><option value="foreign">Identidade estrangeira</option></select></label>
   {[['passport','Número estrangeiro'],['issuer','País emissor (2 letras)'],...(regular?[['birth_date','Nascimento'],['nationality','Nacionalidade'],['country','País'],['street','Logradouro'],['address_number','Número'],['city','Cidade'],['uf','UF']]:[]),['cpf','CPF'],['rg','RG'],['phone','WhatsApp'],['email','E-mail']].map(([key,label])=>
    <label key={key}>{label}<input type={key==='birth_date'?'date':'text'} required={regular&&['phone','birth_date','street','nationality','country','city'].includes(key)} value={form[key]||''} onChange={e=>setForm({...form,[key]:e.target.value})}/></label>)}
  </fieldset>{error&&<p role="alert">{error}</p>}{loading&&!error&&<p role="status">Carregando cadastro…</p>}
   <button className="primary-button" disabled={busy||loading}>{regular?'Salvar e voltar à reserva':'Salvar hóspede'}</button></form>
 </dialog>;
}

export function Companions({unit,guests,value,onChange,onNew,max,excluded=[]}) {
 return <div className="hotel-companions">
  {value.map((entry,index)=><div className="hotel-guest-fields" key={index}>
   <GuestPicker unit={unit} excluded={[...excluded,...value.filter((_,i)=>i!==index).map(g=>g.id)]} guests={guests.filter(g=>g.id===entry.id||!value.some(v=>v.id===g.id))} label={`Acompanhante ${index+1}`}
    value={entry.id} onSelect={g=>change(index,{id:g.id,name:g.name})} onChange={id=>{if(!id)change(index,{id:'',name:''});}}/>
   <label>Faixa<select value={entry.type} onChange={e=>change(index,{type:e.target.value})}>
    <option value="adult">Adulto</option><option value="child">Criança</option></select></label>
   {onNew&&<button type="button" className="ghost-button" onClick={()=>onNew(guest=>change(index,{id:guest.id,name:guest.name}))}>Cadastrar acompanhante</button>}
   <button type="button" className="ghost-button" onClick={()=>onChange(value.filter((_,i)=>i!==index))}>Remover</button>
  </div>)}
  <button type="button" className="ghost-button" disabled={value.length>=max}
   onClick={()=>onChange([...value,{id:'',type:'adult'}])}>Vincular acompanhante</button>
 </div>;
 function change(index,values){onChange(value.map((entry,i)=>i===index?{...entry,...values}:entry))}
}
