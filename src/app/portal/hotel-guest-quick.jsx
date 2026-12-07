"use client";
import {useEffect,useRef,useState} from 'react';

export function GuestPicker({guests,value,onChange,label='Hóspede titular'}) {
 const [term,setTerm]=useState('');
 const filtered=guests.filter(g=>g.id===value||g.name.toLocaleLowerCase('pt-BR').includes(term.trim().toLocaleLowerCase('pt-BR')));
 return <div className="hotel-guest-picker">
  <label>Pesquisar {label.toLowerCase()}<input type="search" value={term} onChange={e=>setTerm(e.target.value)}/></label>
  <label>{label}<select value={value||''} onChange={e=>onChange(e.target.value)}>
   <option value="">Selecione</option>{filtered.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
  </select></label>
 </div>;
}

export function QuickGuest({unit,guest,onClose,onSaved}) {
 const dialog=useRef(null);
 const [form,setForm]=useState({name:guest?.name||''});
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{dialog.current?.showModal()},[]);
 async function save(e){
  e.preventDefault();e.stopPropagation();if(busy)return;
  setBusy(true);setError('');
  try{
   const r=await fetch(`/api/portal/hotelaria?kind=guests&unit=${encodeURIComponent(unit)}`,{
    method:guest?'PATCH':'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...form,id:guest?.id})
   });
   const d=await r.json();if(!r.ok||!d.guest?.id)throw Error(d.message||'Não foi possível salvar o hóspede.');
   onSaved(d.guest);
  }catch(e){setError(e.message)}finally{setBusy(false)}
 }
 return <dialog className="hotel-guest-modal" ref={dialog} onCancel={e=>{e.preventDefault();if(!busy)onClose()}}>
  <div className="hotel-modal-heading"><h3>{guest?'Atualizar hóspede':'Cadastrar hóspede'}</h3>
   <button type="button" disabled={busy} onClick={onClose} aria-label="Fechar cadastro">×</button></div>
  <form onSubmit={save}><div className="hotel-guest-fields">
   <label>Nome<input required maxLength={160} autoFocus value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
   {[['cpf','CPF'],['phone','WhatsApp'],['email','E-mail']].map(([key,label])=>
    <label key={key}>{label}<input value={form[key]||''} onChange={e=>setForm({...form,[key]:e.target.value})}/></label>)}
  </div>{error&&<p role="alert">{error}</p>}<button className="primary-button" disabled={busy}>Salvar hóspede</button></form>
 </dialog>;
}

export function Companions({guests,value,onChange,onNew,max}) {
 return <div className="hotel-companions">
  {value.map((entry,index)=><div className="hotel-guest-fields" key={index}>
   <GuestPicker guests={guests.filter(g=>g.id===entry.id||!value.some(v=>v.id===g.id))} label={`Acompanhante ${index+1}`}
    value={entry.id} onChange={id=>change(index,{id})}/>
   <label>Faixa<select value={entry.type} onChange={e=>change(index,{type:e.target.value})}>
    <option value="adult">Adulto</option><option value="child">Criança</option></select></label>
   {onNew&&<button type="button" className="ghost-button" onClick={()=>onNew(guest=>change(index,{id:guest.id}))}>Cadastrar acompanhante</button>}
   <button type="button" className="ghost-button" onClick={()=>onChange(value.filter((_,i)=>i!==index))}>Remover</button>
  </div>)}
  <button type="button" className="ghost-button" disabled={value.length>=max}
   onClick={()=>onChange([...value,{id:'',type:'adult'}])}>Vincular acompanhante</button>
 </div>;
 function change(index,values){onChange(value.map((entry,i)=>i===index?{...entry,...values}:entry))}
}
