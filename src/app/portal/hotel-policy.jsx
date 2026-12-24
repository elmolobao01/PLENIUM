"use client";
import {useEffect,useState} from 'react';

const clock=[['checkin','Entrada padrão'],['checkout','Limite de saída']];
const numeric=[['cleaning_minutes','Preparação (minutos)',0,1440],['notice_days','Antecedência dos alertas (dias)',1,60],
 ['early_minutes','Antecipação máxima (minutos)',0,1440],['late_minutes','Prorrogação máxima (minutos)',0,1440]];
const flags=[['early','Permitir check-in antecipado'],['late','Permitir check-out tardio'],
 ['admin_required','Exigir autorização de Administrador ou Gestor'],['exceptions','Permitir horários excepcionais por reserva']];
import './hotel-profile.css';
const normalized=x=>({...x,checkin:x.checkin?.slice(0,5),checkout:x.checkout?.slice(0,5)});
import {preparation} from './hotel-profile.mjs';

export default function HotelPolicy({unit,onUnitChange,onSaved}){
 const [saved,P]=useState(false);
 const [units,U]=useState([]),[config,C]=useState(null),[services,S]=useState([]);
 const [reason,R]=useState(''),[feedback,F]=useState(''),[busy,B]=useState(false);
 const url='/api/portal/hotelaria?kind=policy&unit='+encodeURIComponent(unit);
 useEffect(()=>{
  let live=true;C(null);F('');R('');
  fetch(url,{cache:'no-store'}).then(async r=>{
   const d=await r.json();if(!r.ok)throw Error(d.message);
   if(!live)return;U(d.units);S(d.services||[]);C(d.config?normalized(d.config):null);P(d.persisted);
   if(!unit&&d.units?.length===1)onUnitChange(d.units[0].id);
  }).catch(e=>{if(live)F(e.message)});
  return()=>{live=false};
 },[url]);
 const incompatible=config&&preparation(config)<Number(config.cleaning_minutes);
 async function save(e){
  e.preventDefault();B(true);F('');
  try{
   const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({config,gap_reason:incompatible?reason:''})});
   const d=await r.json();if(!r.ok)throw Error(d.message);
   C(normalized(d.config));P(d.persisted);F('Política salva.');onSaved();
  }catch(e){F(e.message)}finally{B(false)}
 }
 const set=(key,value)=>C({...config,[key]:value});
 return <section className="client-panel hotel-profile"><h2>Política de Hospedagem</h2>
  <label>Unidade <select value={unit} disabled={busy} onChange={e=>onUnitChange(e.target.value)}>
   <option value="">Selecione</option>{units.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}
  </select></label>
  {config&&<form onSubmit={save}>
   <p role="status">{saved?'Política registrada para a unidade.':'Valores padrão ainda não gravados. Confira os horários e salve a política antes de emitir propostas.'}</p>
   <fieldset><legend>Horários de entrada e saída</legend><div className="profile-grid">
   {clock.map(([k,l])=><label key={k}>{l}<input type="time" required value={config[k]||''} onChange={e=>set(k,e.target.value)}/></label>)}
   <label>Fuso horário IANA<input required value={config.timezone} onChange={e=>set('timezone',e.target.value)}/></label></div></fieldset>
   {['Preparação e alertas','Check-in antecipado','Check-out tardio','Serviços e cobranças vinculados','Autorizações e exceções'].map((title,i)=><fieldset key={title}><legend>{title}</legend><div className="profile-grid">
    {flags.map(([k,l],j)=>[1,2,4,4][j]===i&&<label key={k}><span><input type="checkbox" checked={!!config[k]} onChange={e=>set(k,e.target.checked)}/> {l}</span></label>)}
    {numeric.map(([k,l,min,max],j)=>[0,0,1,2][j]===i&&<label key={k}>{l}<input type="number" required min={min} max={max} value={config[k]} onChange={e=>set(k,e.target.value)}/></label>)}
    {i===3&&[['early_service','Entrada antecipada'],['late_service','Saída tardia']].map(([k,l])=><label key={k}>{l}<select value={config[k]||''} onChange={e=>set(k,e.target.value)}><option value="">Sem cobrança vinculada</option>{services.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>)}
   </div></fieldset>)}
   {Number.isFinite(preparation(config))&&<p>Intervalo padrão disponível · {preparation(config)} minutos</p>}
   {incompatible&&<label>Justificativa para o intervalo insuficiente de preparação
    <input required maxLength={500} value={reason} onChange={e=>R(e.target.value)}/></label>}
   <div className="hotel-actions"><button className="primary-button" disabled={busy}>Salvar política</button></div>
  </form>}
  {feedback&&<p role="status">{feedback}</p>}
 </section>;
}
