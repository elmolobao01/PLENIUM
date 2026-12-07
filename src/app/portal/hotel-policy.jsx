"use client";
import {useEffect,useState} from 'react';

const clock=[['checkin','Entrada padrão'],['checkout','Limite de saída']];
const numeric=[['cleaning_minutes','Preparação (minutos)',0,1440],['notice_days','Antecedência dos alertas (dias)',1,60],
 ['early_minutes','Antecipação máxima (minutos)',0,1440],['late_minutes','Prorrogação máxima (minutos)',0,1440]];
const flags=[['early','Permitir check-in antecipado'],['late','Permitir check-out tardio'],
 ['admin_required','Exigir autorização de Administrador ou Gestor'],['exceptions','Permitir horários excepcionais por reserva']];
const minutes=value=>value?.split(':').reduce((a,b)=>a*60+Number(b),0);

export default function HotelPolicy({unit,onUnitChange,onSaved}){
 const [units,U]=useState([]),[config,C]=useState(null),[services,S]=useState([]);
 const [reason,R]=useState(''),[feedback,F]=useState(''),[busy,B]=useState(false);
 const url='/api/portal/hotelaria?kind=policy&unit='+encodeURIComponent(unit);
 useEffect(()=>{
  let live=true;C(null);F('');R('');
  fetch(url,{cache:'no-store'}).then(async r=>{
   const d=await r.json();if(!r.ok)throw Error(d.message);
   if(!live)return;U(d.units);S(d.services||[]);C(d.config||null);
   if(!unit&&d.units?.length===1)onUnitChange(d.units[0].id);
  }).catch(e=>{if(live)F(e.message)});
  return()=>{live=false};
 },[url]);
 const incompatible=config&&minutes(config.checkin)-minutes(config.checkout)<Number(config.cleaning_minutes);
 async function save(e){
  e.preventDefault();B(true);F('');
  try{
   const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({config,gap_reason:reason})});
   const d=await r.json();if(!r.ok)throw Error(d.message);
   C(d.config);F('Política salva.');onSaved();
  }catch(e){F(e.message)}finally{B(false)}
 }
 const set=(key,value)=>C({...config,[key]:value});
 return <section className="client-panel hotel-cadastro"><h2>Política de Hospedagem</h2>
  <label>Unidade <select value={unit} disabled={busy} onChange={e=>onUnitChange(e.target.value)}>
   <option value="">Selecione</option>{units.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}
  </select></label>
  {config&&<form onSubmit={save}>
   <div className="hotel-guest-fields">
    {clock.map(([key,label])=><label key={key}>{label}<input type="time" required value={config[key]} onChange={e=>set(key,e.target.value)}/></label>)}
    <label>Fuso horário IANA<input required value={config.timezone} onChange={e=>set('timezone',e.target.value)}/></label>
    {numeric.map(([key,label,min,max])=><label key={key}>{label}<input type="number" required min={min} max={max}
     value={config[key]} onChange={e=>set(key,e.target.value)}/></label>)}
    {[['early_service','Serviço para entrada antecipada'],['late_service','Serviço para saída tardia']].map(([key,label])=>
     <label key={key}>{label}<select value={config[key]||''} onChange={e=>set(key,e.target.value)}>
      <option value="">Sem cobrança vinculada</option>{services.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}
     </select></label>)}
   </div>
   <div className="hotel-compact-options">{flags.map(([key,label])=><label key={key} className="hotel-inline-check">
    <input type="checkbox" checked={config[key]} onChange={e=>set(key,e.target.checked)}/>{label}</label>)}</div>
   {incompatible&&<label>Justificativa para o intervalo insuficiente de preparação
    <input required maxLength={500} value={reason} onChange={e=>R(e.target.value)}/></label>}
   <div className="hotel-actions"><button className="primary-button" disabled={busy}>Salvar política</button></div>
  </form>}
  {feedback&&<p role="status">{feedback}</p>}
 </section>;
}
