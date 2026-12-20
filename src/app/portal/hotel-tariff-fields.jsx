"use client";
export const hotelMoney=n=>n==null||!String(n).trim()||!Number.isFinite(+n)?"—":Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const days=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
const priorities=[
 ['standard','Padrão',0],['low','Baixa',10],['normal','Normal',20],
 ['high','Alta',100],['very_high','Muito alta',1000],['maximum','Máxima',10000]
];
const priorityNumber=value=>priorities.find(([id])=>id===value)?.[2]??(Number(value)||0);
export const priorityLabel=value=>priorities.find(([id,,amount])=>id===value||amount===priorityNumber(value))?.[1]||'Prioridade legada';
export function Priority({value,onChange}) {
 const current=String(value??'standard');
 const legacy=!priorities.some(([id])=>id===current);
 return <label>Prioridade<select value={current} onChange={e=>onChange(e.target.value)}>
  {legacy&&<option value={current}>{priorityLabel(value)} · manter configuração</option>}
  {priorities.map(([id,label])=><option key={id} value={id}>{label}</option>)}
 </select></label>;
}
export function WindowFields({value,onChange,rule=false}) {
 const recurrence=value.recurrence||(rule?'daily':'once');
 const permanent=!value.start&&!value.end&&['daily','weekly'].includes(recurrence);
 const dated=value.dated??!permanent;
 const weekdays=value.weekdays||[];
 function changeRecurrence(next) {
  const needsDates=['once','annual'].includes(next);
  onChange({...value,recurrence:next,dated:needsDates||dated,
   weekdays:weekdays.length?weekdays:undefined});
 }
 return <>
  {!rule&&<label>Recorrência<select value={recurrence} onChange={e=>changeRecurrence(e.target.value)}>
   <option value="daily">Diária</option><option value="weekly">Semanal</option>
   <option value="annual">Anual</option><option value="once">Específica</option>
  </select></label>}
  <label>Vigência<select disabled={['once','annual'].includes(recurrence)} value={dated?'dated':'permanent'} onChange={e=>{
   const next=e.target.value==='dated';
   onChange({...value,dated:next,start:next?value.start:undefined,end:next?value.end:undefined});
  }}><option value="permanent">Permanente</option><option value="dated">Determinada</option></select></label>
  {dated&&['start','end'].map((key,index)=><label key={key}>{index?'Fim':'Início'}
   <input required type="date" min={index?value.start:undefined} value={value[key]||''}
    onChange={e=>onChange({...value,[key]:e.target.value})}/>
  </label>)}
  <fieldset><legend>Dias da semana{recurrence!=='weekly'?' (todos se nenhum for marcado)':''}</legend>
   {days.map((name,index)=><label key={name} style={{display:'inline-flex',alignItems:'center',flexDirection:'row',marginRight:10}}>
    <input type="checkbox" style={{width:18,minHeight:0}} checked={weekdays.includes(index+1)} onChange={e=>{
     const next=e.target.checked?[...weekdays,index+1]:weekdays.filter(day=>day!==index+1);
     onChange({...value,weekdays:next.length?next:undefined});
    }}/>{name}
   </label>)}
  </fieldset>
 </>;
}
export function possibleConflict(left,right) {
 if(!left.active||!right.active||left.plan_id===right.plan_id) return false;
 const a=left.config||{}, b=right.config||{};
 if(priorityNumber(a.priority)!==priorityNumber(b.priority))return false;
 if(a.weekdays&&b.weekdays&&!a.weekdays.some(day=>b.weekdays.includes(day)))return false;
 const annual=cfg=>cfg.recurrence==='annual';
 const first=cfg=>annual(cfg)||!cfg.start?null:cfg.start;
 const last=cfg=>annual(cfg)||!cfg.end?null:cfg.end;
 const start=[first(a),first(b)].filter(Boolean).sort().at(-1);
 const end=[last(a),last(b)].filter(Boolean).sort()[0];
 if(start&&end&&start>end)return false;
 const dayMs=86400000, cycle=(annual(a)||annual(b)?146097:7)*dayMs;
 const finish=end?Date.parse(end):null;
 const begin=start?Date.parse(start):finish==null?Date.UTC(2000,0,1):finish-cycle+dayMs;
 const limit=Math.min(finish??Infinity,begin+cycle-dayMs);
 const matches=(cfg,date,weekday)=>{
  if(cfg.weekdays&&!cfg.weekdays.includes(weekday))return false;
  if(!annual(cfg))return true;
  const md=date.slice(5), from=cfg.start.slice(5), to=cfg.end.slice(5);
  return from<=to?md>=from&&md<=to:md>=from||md<=to;
 };
 for(let at=begin;at<=limit;at+=dayMs){
  const day=new Date(at), weekday=day.getUTCDay()||7;
  const ymd=day.toISOString().slice(0,10);
  if(matches(a,ymd,weekday)&&matches(b,ymd,weekday))return true;
 }
 return false;
}
export const serviceTemplates=[
 'Café da manhã','Almoço','Jantar','Café da noite','Lanches','Estacionamento','Internet Wi-Fi',
 'Limpeza da acomodação','Serviço de quarto','Lavanderia','Traslado','Decoração especial','Cama extra',
 'Berço','Piscina','Academia','Sauna','SPA','Check-in antecipado','Check-out tardio','Hospedagem de animais'
];
