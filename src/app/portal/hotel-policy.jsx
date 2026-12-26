"use client";
import {useEffect,useState} from 'react';

import Dialog from './hotel-action-dialog';
const clock=[['checkin','Entrada padrão'],['checkout','Limite de saída']];
const numeric=[['cleaning_minutes','Preparação (minutos)',0,1440],['notice_days','Antecedência dos alertas (dias)',1,60],
 ['early_minutes','Antecipação máxima (minutos)',0,1440],['late_minutes','Prorrogação máxima (minutos)',0,1440]];
const flags=[['early','Permitir check-in antecipado'],['late','Permitir check-out tardio'],
 ['admin_required','Exigir autorização de Administrador ou Gestor'],['exceptions','Permitir horários excepcionais por reserva']];
import './hotel-profile.css';
const normalized=x=>({...x,preparation_mode:x.preparation_mode||'A',checkin:x.checkin?.slice(0,5),checkout:x.checkout?.slice(0,5)});
import {preparation} from './hotel-profile.mjs';

const icons={
 Visualizar:'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12',
 Editar:'M4 16L16 4L20 8L8 20L3 21ZM13 7L17 11',
 Duplicar:'M9 9H21V21H9ZM5 15H3V3H15V5',
 'Definir como padrão':'M12 2L15 9L22 10L17 15L18 22L12 18L6 22L7 15L2 10L9 9Z',
 Ativar:'M4 12L10 18L21 5',Desativar:'M5 12H19M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12',
 Excluir:'M3 6H21M9 3H15M6 6L7 21H17L18 6M10 10V17M14 10V17'
};
function Action({label,...props}){
 return <button type="button" className="ghost-button" title={label} aria-label={label} {...props}>
 <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round"><path d={icons[label]}/></svg>
 {label==='Duplicar'&&label}</button>
}
export default function HotelPolicy({unit,onUnitChange,onSaved}){
 const [mode,open]=useState("");
 const [saved,P]=useState(false);
 const [units,U]=useState([]),[config,C]=useState(null);
 const [feedback,F]=useState(''),[busy,B]=useState(false);
 const [catalog,L]=useState(null),[item,A]=useState({});
 function choose(row,copy=false,view=false){open(view?'Visualizar':!row?'Nova':copy?'Duplicar':'Editar');
  A(copy?{name:'',description:row?.description||'',new:true}:row||{});
  C(normalized(row?{...row.config,timezone:catalog.config.timezone}:catalog.config));F('');
 }
 function load(d,id){
  L(d);U(d.units);P(d.persisted);
  const row=d.profiles?.find(x=>x.id===id)||d.profiles?.find(x=>x.standard);
  A(row||{});C(d.config?normalized(row?{...row.config,timezone:d.config.timezone}:d.config):null);
 }
 const url='/api/portal/hotelaria?kind=policy&unit='+encodeURIComponent(unit);
 useEffect(()=>{
  let live=true;C(null);L(null);F('');
  fetch(url,{cache:'no-store'}).then(async r=>{
   const d=await r.json();if(!r.ok)throw Error(d.message);
   if(!live)return;load(d);
   if(!unit&&d.units?.length===1)onUnitChange(d.units[0].id);
  }).catch(e=>{if(live)F(e.message)});
  return()=>{live=false};
 },[url]);
 async function save(e,op='save',record=item){
  e.preventDefault();if(busy||op!=='save'&&!window.confirm('Confirmar alteração de '+record.name+'?'))return;B(true);F('');
  try{
   const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,id:record.id,revision:record.revision,new:record.new,name:record.name,description:record.description,config})});
   const d=await r.json();if(!r.ok)throw Error(d.message);
   load(d);open('');F('Política salva.');onSaved?.();
  }catch(e){F(e.message)}finally{B(false)}
 }
 const set=(key,value)=>C({...config,[key]:value});
 return <section className="client-panel hotel-profile"><h2>Política de Hospedagem</h2>
  <label>Unidade <select value={unit} disabled={busy} onChange={e=>onUnitChange(e.target.value)}>
   <option value="">Selecione</option>{units.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}
  </select></label>
  {config&&catalog&&<>
 <p>Fuso da unidade · {catalog.config.timezone}</p>
 {(!catalog.profiles.length||catalog.multi)&&<button className="primary-button" disabled={busy} onClick={()=>choose(null,!!catalog.profiles.length)}>Nova política</button>}
 <div style={{overflowX:'auto'}}><table className="policy-list"><thead><tr>{['Política','Check-in','Check-out','Preparação','Situação','Ações'].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>
 {catalog.profiles.map(x=><tr key={x.id}><td><strong>{x.name}</strong>{x.standard&&' · Padrão'}{(x.config.early_service||x.config.late_service)&&<p>Revisar vínculo antigo</p>}</td><td data-label="Check-in">{x.config.checkin}</td><td data-label="Check-out">{x.config.checkout}</td><td data-label="Preparação">{x.config.cleaning_minutes} min</td><td data-label="Situação">{x.active?'Ativa':'Inativa'}</td><td><div className="hotel-actions" style={{flexWrap:'wrap'}}>
 <Action label="Visualizar" disabled={busy} onClick={()=>choose(x,false,true)}/>
 <Action label="Editar" disabled={busy} onClick={()=>choose(x)}/>
 {catalog.multi&&<><Action label="Duplicar" disabled={busy} onClick={()=>choose(x,true)}/>
 {!x.standard&&<>{x.active&&<Action label="Definir como padrão" disabled={busy} onClick={e=>save(e,'default',x)}/>}
 <Action label={x.active?'Desativar':'Ativar'} disabled={busy} onClick={e=>save(e,x.active?'disable':'enable',x)}/>
 <Action label="Excluir" disabled={busy} onClick={e=>save(e,'delete',x)}/></>}</>}
 </div></td></tr>)}</tbody></table></div>
 {mode&&<Dialog guard wide title={mode+' política'} onClose={()=>{open('');F('')}} busy={busy} error={feedback} footer={mode!=='Visualizar'&&<button form="policy-editor" className="primary-button" disabled={busy}>Salvar política</button>}>
 <form id="policy-editor" onSubmit={save}><fieldset style={{border:0,minWidth:0}} disabled={busy||mode==='Visualizar'}><fieldset><legend>Identificação</legend>
 <div className="profile-grid"><label>Nome<input required maxLength={100} value={item.name||''} onChange={e=>A({...item,name:e.target.value})}/></label>
 <label>Descrição comercial para o hóspede<input maxLength={500} value={item.description||''} onChange={e=>A({...item,description:e.target.value})}/></label></div></fieldset>
   <p role="status">{item.new?'Revise os dados antes de salvar a nova política.':saved?'Política registrada para a unidade.':'Valores padrão ainda não gravados. Confira os horários e salve a política antes de emitir propostas.'}</p>
   <fieldset><legend>Horários de entrada e saída</legend><div className="profile-grid">
   {clock.map(([k,l])=><label key={k}>{l}<input type="time" required value={config[k]||''} onChange={e=>set(k,e.target.value)}/></label>)}
   {item.new||item.id&&!item.standard?<p>Fuso herdado da unidade · {catalog.config.timezone}</p>:<label>Fuso horário da unidade<input required value={config.timezone} onChange={e=>set('timezone',e.target.value)}/></label>}</div></fieldset>
   {['Preparação da acomodação','Alertas operacionais','Check-in antecipado','Check-out tardio','Autorizações e exceções'].map((title,i)=><fieldset key={title}><legend>{title}</legend><div className="profile-grid">
    {flags.map(([k,l],j)=>[2,3,4,4][j]===i&&<label key={k}><span><input type="checkbox" checked={!!config[k]} onChange={e=>set(k,e.target.checked)}/> {l}</span></label>)}
    {numeric.map(([k,l,min,max],j)=>[0,1,2,3][j]===i&&(i<2||config[i===2?"early":"late"])&&<label key={k}>{l}<input type="number" required min={min} max={max} value={config[k]} onChange={e=>set(k,e.target.value)}/></label>)}
    {i===0&&<label style={{gridColumn:"1 / -1",minWidth:0}}>Comportamento quando o intervalo de preparação for insuficiente
     <select value={config.preparation_mode} onChange={e=>set('preparation_mode',e.target.value)}>
      <option value="A">A — Permitir sem confirmação adicional</option>
      <option value="B">B — Alertar e solicitar confirmação</option>
      <option value="C">C — Exigir autorização</option>
      <option value="D">D — Bloquear a reserva</option>
     </select></label>}
    {['early','late'].map((k,j)=>i===2+j&&config[k]&&<div key={k}>
    {config[k+'_service']&&<p role="alert">Vínculo antigo. Revise e selecione a cobrança antes de salvar.</p>}
    <label>Modalidade de cobrança<select required value={config[k+'_mode']||(config[k+'_service']?'':'free')} onChange={e=>C({...config,[k+'_service']:'',[k+'_mode']:e.target.value,[k+'_value']:''})}>
    <option value="">Selecione</option><option value="free">Sem cobrança</option><option value="fixed">Valor fixo</option><option value="percent">Percentual da {j?'última':'primeira'} diária</option><option value="hour">Valor por hora</option></select></label>
    {config[k+'_mode']&&config[k+'_mode']!=='free'&&<label>{config[k+'_mode']==='percent'?'Percentual (%)':'Valor (R$)'}<input type="number" required min=".01" step=".01" max={config[k+'_mode']==='percent'?100:99999999.99} value={config[k+'_value']??''} onChange={e=>set(k+'_value',e.target.value)}/></label>}
    <label>Condições comerciais<input maxLength={300} value={config[k+'_terms']||''} onChange={e=>set(k+'_terms',e.target.value)}/></label></div>)}
    {i===4&&<small>Justificativa obrigatória para cada ajuste. Dentro dos limites, basta habilitar a entrada ou saída. Fora deles, a gestão precisa autorizar a exceção.</small>}
   </div></fieldset>)}
   {['early','late'].map(k=>!config[k]&&config[k+'_service']&&<button key={k} type="button" className="ghost-button" onClick={()=>set(k+'_service','')}>Retirar vínculo antigo de {k==='early'?'entrada':'saída'} desabilitada</button>)}
   {Number.isFinite(preparation(config))&&<p>Intervalo padrão disponível · {preparation(config)} minutos</p>}

 </fieldset></form></Dialog>}</>}
 {!mode&&feedback&&<p role="status">{feedback}</p>}</section>;
}
