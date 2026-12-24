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
 const [catalog,L]=useState(null),[item,A]=useState({});
 function choose(row,copy=false){
  A(copy?{name:'',description:row?.description||'',new:true}:row||{});
  C(normalized(row?{...row.config,timezone:catalog.config.timezone}:catalog.config));R('');F('');
 }
 function load(d,id){
  L(d);U(d.units);S(d.services||[]);P(d.persisted);
  const row=d.profiles?.find(x=>x.id===id)||d.profiles?.find(x=>x.standard);
  A(row||{});C(d.config?normalized(row?{...row.config,timezone:d.config.timezone}:d.config):null);R('');
 }
 const url='/api/portal/hotelaria?kind=policy&unit='+encodeURIComponent(unit);
 useEffect(()=>{
  let live=true;C(null);L(null);F('');R('');
  fetch(url,{cache:'no-store'}).then(async r=>{
   const d=await r.json();if(!r.ok)throw Error(d.message);
   if(!live)return;load(d);
   if(!unit&&d.units?.length===1)onUnitChange(d.units[0].id);
  }).catch(e=>{if(live)F(e.message)});
  return()=>{live=false};
 },[url]);
 const incompatible=config&&preparation(config)<Number(config.cleaning_minutes);
 async function save(e,op='save'){
  e.preventDefault();if(busy||op!=='save'&&!window.confirm('Confirmar alteração de '+item.name+'?'))return;B(true);F('');
  try{
   const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,id:item.id,revision:item.revision,new:item.new,name:item.name,description:item.description,config,gap_reason:incompatible?reason:''})});
   const d=await r.json();if(!r.ok)throw Error(d.message);
   load(d,d.profiles.find(x=>x.name===item.name.trim())?.id);F('Política salva.');onSaved?.();
  }catch(e){F(e.message)}finally{B(false)}
 }
 const set=(key,value)=>C({...config,[key]:value});
 return <section className="client-panel hotel-profile"><h2>Política de Hospedagem</h2>
  <label>Unidade <select value={unit} disabled={busy} onChange={e=>onUnitChange(e.target.value)}>
   <option value="">Selecione</option>{units.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}
  </select></label>
  {config&&catalog&&<>
 <fieldset disabled={busy}><legend>Políticas da unidade</legend><div className="profile-grid">
 <label>Política<select value={item.id||''} onChange={e=>choose(catalog.profiles.find(x=>x.id===e.target.value))}>
 {!item.id&&<option value="">Novo cadastro</option>}
 {catalog.profiles.map(x=><option key={x.id} value={x.id}>{x.name}{x.standard?' · Padrão':!x.active?' · Inativa':''}</option>)}</select></label>
 {catalog.multi&&catalog.profiles.length>0&&<div className="hotel-actions">
 <button className="ghost-button" onClick={()=>choose(null,true)}>Nova política</button>
 {item.id&&<button className="ghost-button" onClick={()=>choose(item,true)}>Duplicar e editar</button>}
 {item.id&&!item.standard&&<>
 {item.active&&<button className="ghost-button" onClick={e=>save(e,'default')}>Definir como padrão</button>}
 <button className="ghost-button" onClick={e=>save(e,item.active?'disable':'enable')}>{item.active?'Desativar':'Ativar'}</button>
 <button className="ghost-button" onClick={e=>save(e,'delete')}>Excluir</button></>}</div>}</div>
 <small>As ações de situação utilizam a última versão salva. O fuso é definido na política padrão para toda a unidade.</small></fieldset>
 <form onSubmit={save}><fieldset disabled={busy}><legend>{item.id?'Editar política':'Cadastrar política'}</legend>
 <div className="profile-grid"><label>Nome<input required maxLength={100} value={item.name||''} onChange={e=>A({...item,name:e.target.value})}/></label>
 <label>Descrição e orientações ao hóspede<input maxLength={500} value={item.description||''} onChange={e=>A({...item,description:e.target.value})}/></label></div></fieldset>
   <p role="status">{item.new?'Revise os dados antes de salvar a nova política.':saved?'Política registrada para a unidade.':'Valores padrão ainda não gravados. Confira os horários e salve a política antes de emitir propostas.'}</p>
   <fieldset><legend>Horários de entrada e saída</legend><div className="profile-grid">
   {clock.map(([k,l])=><label key={k}>{l}<input type="time" required value={config[k]||''} onChange={e=>set(k,e.target.value)}/></label>)}
   <label>Fuso horário IANA<input disabled={!!item.new||!!item.id&&!item.standard} required value={config.timezone} onChange={e=>set('timezone',e.target.value)}/></label></div></fieldset>
   {['Preparação e alertas','Check-in antecipado','Check-out tardio','Serviços e cobranças vinculados','Autorizações e exceções'].map((title,i)=><fieldset key={title}><legend>{title}</legend><div className="profile-grid">
    {flags.map(([k,l],j)=>[1,2,4,4][j]===i&&<label key={k}><span><input type="checkbox" checked={!!config[k]} onChange={e=>set(k,e.target.checked)}/> {l}</span></label>)}
    {numeric.map(([k,l,min,max],j)=>[0,0,1,2][j]===i&&<label key={k}>{l}<input type="number" required min={min} max={max} value={config[k]} onChange={e=>set(k,e.target.value)}/></label>)}
    {i===3&&[['early_service','Entrada antecipada'],['late_service','Saída tardia']].map(([k,l])=><label key={k}>{l}<select value={config[k]||''} onChange={e=>set(k,e.target.value)}><option value="">Sem cobrança vinculada</option>{services.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>)}
   </div></fieldset>)}
   {Number.isFinite(preparation(config))&&<p>Intervalo padrão disponível · {preparation(config)} minutos</p>}
   {incompatible&&<label>Justificativa para o intervalo insuficiente de preparação
    <input required maxLength={500} value={reason} onChange={e=>R(e.target.value)}/></label>}
   <div className="hotel-actions"><button className="primary-button" disabled={busy}>Salvar política</button></div>
  </form></>}
  {feedback&&<p role="status">{feedback}</p>}
 </section>;
}
