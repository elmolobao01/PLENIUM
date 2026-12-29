"use client";
import {Duplicate,Origin,useDuplicate,confirmLabel} from './hotel-duplicate';

import HotelCopy from './hotel-copy.jsx';
import {useEffect,useState} from 'react';
import {CatalogList,workRequest} from './hotel-work-catalog';
import HotelActionDialog from './hotel-action-dialog';

import {durationLabel} from './hotel-report-presentation.mjs';
import {elapsed} from './hotel-audit.mjs';

function ChecklistProgress({checks}){
 const applicable=checks.filter(x=>x!=='na');
 if(!applicable.length)return <p>Checklist · Não se aplica</p>;
 const progress=Math.round(applicable.filter(x=>x==='done').length*100/applicable.length);
 return <><h4>Checklist · {progress}%</h4><progress aria-label="Checklist" max="100" value={progress}/></>;
}
function MaintenanceState({order}){
 if(!order.block_from||order.area==='cleaning'||['done','cancelled'].includes(order.status))return null;
 const now=Date.now(),late=Date.parse(order.block_until)<=now;
 return <small className="hotel-order-window" data-late={late}>{late?'Prazo vencido · bloqueio mantido':Date.parse(order.block_from)>now?'Bloqueio programado':'Bloqueio comercial vigente'}</small>;
}
const labels={scheduled:'Programada',waiting:'Aguardando atendimento',running:'Em execução',
 paused:'Suspensa',inspection:'Aguardando inspeção',rework:'Retrabalho solicitado',
 done:'Concluída',cancelled:'Cancelada',materials:'Aguardando material',provider:'Aguardando prestador'};
const actions={create:'Cadastrar',start:'Iniciar ou retomar',pause:'Suspender',finish:'Concluir',
 progress:'Registrar andamento',approve:'Aprovar inspeção',reject:'Solicitar retrabalho',
 cancel:'Cancelar atividade',assign:'Distribuir ou programar',release:'Liberar acomodação',
 reopen:'Reabrir',materials:'Aguardar material',provider:'Aguardar prestador'};
const frequencies={daily:'Diária',weekly:'Semanal',fortnightly:'Quinzenal',monthly:'Mensal',bimonthly:'Bimestral',quarterly:'Trimestral',semiannual:'Semestral',yearly:'Anual',custom:'Personalizada'};
const priorities=['Baixa','Normal','Alta','Urgente'];
const defaultZone='America/Bahia';
const formatDate=(value,zone=defaultZone)=>value==='infinity'?'Sem previsão':value&&Number.isFinite(Date.parse(value))?new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:zone}).format(new Date(value)):'—';
function localInput(value,zone=defaultZone){
 if(!value)return '';
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',
  hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(value)).map(({type,value})=>[type,value]));
 return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

function allowed(order,supervisor){
 const {status}=order;
 const buttons=[];
 if(['waiting','scheduled','paused','rework','materials','provider'].includes(status))buttons.push('start');
 if(status==='running'){
  buttons.push('progress','finish','pause');
  if(order.area==='maintenance')buttons.push('materials','provider');
 }
 if(supervisor){
  if(status==='inspection')buttons.push('approve','reject');
  if(!['done','cancelled'].includes(status))buttons.push('assign','cancel');
  if(status==='done'&&!order.block_from)buttons.push('reopen');
  if(status==='done'&&['cleaning','maintenance'].includes(order.room_state))buttons.push('release');
 }
 return buttons;
}

function printCleaning(order,data){
 const win=window.open('','_blank','width=460,height=760');
 if(!win){window.alert('Permita a abertura de janelas para imprimir a comanda.');return;}
 win.opener=null;
 const doc=win.document;
 doc.documentElement.lang='pt-BR';
 doc.title='Comanda de limpeza '+(order.room_name||'');
 function add(tag,text){
  const el=doc.createElement(tag);el.textContent=text;doc.body.appendChild(el);return el;
 }
 add('style',`
 @page{margin:4mm}
 body{max-width:70mm;margin:0 auto;color:#111;font:10pt/1.35 Arial,sans-serif;overflow-wrap:anywhere}
 header{font-weight:bold;letter-spacing:.5px;border-bottom:2px solid;padding:3mm 0}
 h1{font-size:17pt;margin:2mm 0}p{margin:1mm 0}section,footer{border-top:1px dashed;padding:2mm 0;break-inside:avoid}
 section{padding-left:6mm;position:relative}section:before{content:"";position:absolute;left:0;top:2.2mm;border:1px solid;width:3.5mm;height:3.5mm}
 footer{white-space:pre-line;line-height:2}button{padding:10px;margin:12px 0}@media print{button{display:none}}`);
 add('button','Imprimir comanda').onclick=()=>win.print();
 add('header','COMANDA DE LIMPEZA');
 add('p',data.units?.find(u=>u.id===data.unit)?.name||'');
 add('h1',order.room_name?'Acomodação '+order.room_name:order.location||'Limpeza');
 add('strong',order.title);
 add('p','Ordem '+(order.order_number||String(order.id).slice(0,8))+' · '+priorities[(order.effective_priority||order.priority||2)-1]);
 add('p','Previsão: '+formatDate(order.planned_at,data.timezone));
 add('p','Próxima entrada: '+formatDate(order.next_entry,data.timezone));
 add('p','Responsável: '+(order.responsible||'________________'));
 add('p','Emissão: '+formatDate(new Date().toISOString(),data.timezone));
 for(const item of order.checklist||[]){
  if(item.result==='na')add('p','N/A · '+item.label);
  else add('section',item.label+(item.result==='done'?' (já registrado)':''));
 }
 add('footer','Observações: ____________________\n_______________________________\nInício: ____:____    Fim: ____:____\nAssinatura: _____________________');
 win.focus();win.print();
}

function paperResults(checks){
 return checks.map(value=>value==='na'?'na':'done');
}

function CleaningDialog({data,roomId='',busy,error,onSave,onClose}){
 const [selected,select]=useState(roomId);
 const types=data.types.filter(t=>t.active&&(!t.config?.room_id||t.config.room_id===selected));
 return <HotelActionDialog title="Abrir limpeza" busy={busy} onClose={onClose}>
  <form className="hotel-guest-fields" onSubmit={e=>{
   e.preventDefault();if(!busy)onSave('open_cleaning',Object.fromEntries(new FormData(e.currentTarget)));
  }}>
   <label>Acomodação<select name="room" required value={selected} onChange={e=>select(e.target.value)}>
    <option value="">Selecione</option>{data.rooms.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}
   </select></label>
   <label>Tipo de limpeza<select name="type" key={selected} required defaultValue="">
    <option value="">Selecione</option>{types.map(t=><option key={t.id} value={t.id}>{t.name}{t.config?.inspection?' · Com inspeção':''}</option>)}
   </select></label>
   {selected&&!types.length&&<p role="alert">Cadastre ou ative um tipo de limpeza para esta acomodação.</p>}
   <label>Prioridade<select name="priority" defaultValue="2">{priorities.map((p,i)=><option key={p} value={i+1}>{p}</option>)}</select></label>
   <label>Responsável<select name="assignee"><option value="">Sem responsável</option>{data.people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
   <label>Observações<textarea name="description" maxLength={500}/></label>
   <p>A atividade entra na fila de Limpeza e Governança. A disponibilidade do quarto permanece igual.</p>
   {error&&<p role="alert">{error}</p>}
   <div className="hotel-action-footer"><button type="button" disabled={busy} onClick={onClose}>Cancelar</button>
    <button className="primary-button" disabled={busy||!selected||!types.length}>{busy?'Abrindo…':'Abrir limpeza'}</button></div>
  </form>
 </HotelActionDialog>
}

export function RoomWork({area,unit,roomId,onClose,onSaved}){
 const [data,setData]=useState(null),[error,fail]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{
  const c=new AbortController();
  (async()=>{
   const result=await request(new URLSearchParams({area,unit,status:'',page:0}),null,c.signal);
   if(result.unit!==unit||!result.supervisor||!result.writable)throw Error('Verifique a unidade e a permissão para abrir atividades.');
   if(!result.rooms.some(r=>r.id===roomId))throw Error('Acomodação indisponível nesta unidade.');
   const list=area==='maintenance'?await workRequest(unit,{catalog:true,signal:c.signal}):null;
   if(!c.signal.aborted)setData({...result,catalogItems:list?.items});
  })().catch(e=>{if(!c.signal.aborted)fail(e.message)});
  return()=>c.abort();
 },[area,unit,roomId]);
 async function save(action,payload){
  if(busy)return;
  setBusy(true);fail('');
  try{await request(new URLSearchParams({unit}),{...payload,action,area});onSaved();}
  catch(e){fail(e.message);setBusy(false);}
 }
 if(!data)return <HotelActionDialog title={area==='cleaning'?'Limpeza':'Manutenção'} onClose={onClose}><p role="status">{error||'Carregando…'}</p></HotelActionDialog>;
 return <WorkForm dialog={{action:area==='cleaning'?'open_cleaning':'create',roomId}} area={area} data={data} busy={busy} error={error} onSave={save} onClose={onClose}/>;
}

function WorkForm(props){
 if(props.dialog.action==='open_cleaning')return <CleaningDialog {...props} roomId={props.dialog.roomId}/>;
 return <OrderForm {...props}/>;
}
function OrderForm({dialog,data,area,busy,error,onClose,onSave}){
 const {action:initialAction,order,type,copy}=dialog;
 const unified=initialAction==='detail';
 const [history,setHistory]=useState({entries:[],page:0,more:false});
 const [historyError,setHistoryError]=useState('');
 const [loadingHistory,setLoadingHistory]=useState(false);
 const [tab,setTab]=useState(dialog.readOnly?'details':'execution');
 const [operation,setOperation]=useState('');
 const [roomId,setRoomId]=useState(dialog.roomId||'');
 const [category,setCategory]=useState('');
 const [manage,setManage]=useState('');
 const [catalog,setCatalog]=useState(data.catalogItems||[]);
 const [preview,setPreview]=useState(null);
 const [checking,setChecking]=useState(false);
 const [external,setExternal]=useState(false);
 const [origin,setOrigin]=useState(type?.config?.origin||(type?.config?.automatic==='checkout'?'checkout':''));
 const [generation,setGeneration]=useState(!!(type?.config?.generation_enabled||type?.config?.automatic==='checkout'));
 const [inspectionResults,setInspectionResults]=useState([]);
 async function reloadCatalog(){
  const result=await workRequest(data.unit,{catalog:true});setCatalog(result.items);
 }
 useEffect(()=>{setCatalog(data.catalogItems||[]);},[data.catalogItems]);
 const [typeTab,setTypeTab]=useState('general');
 const [links,setLinks]=useState(()=>Object.fromEntries(['criteria','materials','linen'].map(k=>[k,type?.config?.[k]||[]])));
 const [procedures,setProcedures]=useState(()=>{
  const old=type?.config?.checklist||[];
  const rows=old.map(row=>({...row,catalog_id:row.catalog_id||catalog.find(i=>i.kind==='procedure'&&i.name===row.label)?.id}));
  for(const id of type?.config?.procedures||[]){const item=catalog.find(i=>i.id===id);if(item&&!rows.some(r=>r.catalog_id===id))rows.push({catalog_id:id,label:item.name,required:item.config?.required??true,allow_na:item.config?.allow_na??false});}
  return rows;
 });
 function toggleProcedure(item,checked){setProcedures(rows=>checked?[...rows,{catalog_id:item.id,label:item.name,required:item.config?.required??true,allow_na:item.config?.allow_na??false}]:rows.filter(r=>r.catalog_id!==item.id));}
 function changeProcedure(index,patch){setProcedures(rows=>rows.map((r,i)=>i===index?{...r,...patch}:r));}
 function moveProcedure(index,delta){setProcedures(rows=>{const next=[...rows];[next[index],next[index+delta]]=[next[index+delta],next[index]];return next;});}
 const [checks,setChecks]=useState((order?.checklist||[]).map(item=>item.result||'pending'));
 const incomplete=(order?.checklist||[]).some((item,i)=>item.required&&checks[i]!=='done'&&!(item.allow_na&&checks[i]==='na'));

 const action=unified?(operation||'detail'):initialAction;
 const paper=area==='cleaning'&&action==='finish';
 const schedule=action==='save_schedule';
 const maintenance=area==='maintenance';
 const creating=action==='create';
 const assigning=action==='assign';
 async function loadHistory(page){
  setLoadingHistory(true);setHistoryError('');
  try{
   const result=await request(new URLSearchParams({unit:data.unit,area,id:order.id,page}));
   setHistory(previous=>({entries:[...previous.entries,...result.history],page,more:result.history.length===30}));
  }catch(e){setHistoryError(e.message);}
  finally{setLoadingHistory(false);}
 }
 async function submit(event){
  event.preventDefault();
  const payload=Object.fromEntries(new FormData(event.currentTarget));
  payload.id=type?.id||order?.id;
  if(payload.planned_at||creating)payload.unit_local=true;
  if(action==='save_type'){
   payload.active=payload.active==='on';
   payload.config={...type?.config,inspection:payload.inspection==='on',minutes:Number(payload.minutes),
    automatic:!maintenance&&generation&&origin==='checkout'?'checkout':null,checklist:procedures,origin:payload.origin||null,generation_enabled:!maintenance&&generation};
   if(!maintenance&&generation&&!origin){setTypeTab('general');return;}
   if(origin==='scheduled'){
    Object.assign(payload.config,{start_date:payload.start_date,interval_days:Number(payload.interval_days),
     room_id:payload.schedule_room,location:payload.schedule_location});
   }
   for(const key of ['procedures','criteria','materials','linen']){
    if(area==='cleaning')payload.config[key]=key==='procedures'?procedures.map(r=>r.catalog_id).filter(Boolean):links[key];
   }
  }
  if(schedule){
   payload.blocking=!!payload.room;
   payload.active=payload.active==='on';
  }
  if(creating){
   payload.unit_local=true;
   if(roomId&&(!payload.block_from||!payload.block_until||payload.block_until<=payload.block_from)){event.currentTarget.elements.block_until.setCustomValidity('O fim deve ser posterior ao início.');event.currentTarget.elements.block_until.reportValidity();return;}
   payload.inspection=payload.inspection==='on';
   payload.post_cleaning=payload.post_cleaning==='on';
   if(!payload.minutes)delete payload.minutes;
   if(roomId){
    const key=JSON.stringify([roomId,payload.block_from,payload.block_until]);
    if(preview?.key!==key){
     setChecking(true);
     try{const result=await workRequest(data.unit,{area,body:{...payload,area,action:'preview'}});setPreview({...result,key});}
     catch(e){setPreview({key,conflict:true,message:e.message});}
     finally{setChecking(false);}
     return;
    }
    if(preview.conflict)return;
   }
  }
  if(['finish','progress'].includes(action))payload.checks=paper?paperResults(checks):checks;
  if(paper){
   if(!event.currentTarget.elements.paperCheck.checked)return;
   delete payload.paperCheck;
   payload.reason=['Comanda de limpeza conferida.',payload.reason].filter(Boolean).join(' ');
  }
  if(['approve','reject'].includes(action))payload.inspection_results=inspectionResults;
  onSave(action,payload);
 }
 return <HotelActionDialog guard={action==='save_type'||!!copy} title={copy?'Duplicar '+(schedule?'programação preventiva':maintenance?'tipo de manutenção':'tipo de limpeza'):unified?order.title:action==='save_type'?(maintenance?'Tipo de manutenção':'Tipo de limpeza'):
  action==='delete_type'?'Excluir tipo':schedule?'Programação preventiva':creating?'Nova ordem de manutenção':actions[action]} busy={busy} onClose={onClose} wide={creating||action==='save_type'}>
  <div className={"hotel-work-dialog"+(action==='save_type'?" hotel-type-editor":"")}>
  {copy&&<Origin row={copy} inactive/>}
  {unified&&<><div className="hotel-work-summary"><strong>{order.room_name?`Acomodação ${order.room_name}`:order.location}</strong><span>{labels[order.status]} · {priorities[(order.effective_priority||order.priority||2)-1]}</span><span>Próxima entrada: {formatDate(order.next_entry,data.timezone)}</span><span>Previsão: {formatDate(order.planned_at,data.timezone)}</span><span>Responsável: {order.responsible||(order.assignee?'Operador histórico não identificado':'Não atribuído')}</span></div>
  <nav className="hotel-inner-tabs">{[['details','Detalhes'],['execution','Execução'],['history','Histórico']].map(([key,label])=><button key={key} disabled={busy} aria-pressed={tab===key} onClick={()=>{setTab(key);setOperation('');if(key==='history'&&!history.entries.length&&!loadingHistory)loadHistory(0)}}>{label}</button>)}</nav></>}
  {unified&&action==='detail'?<>
   {tab==='details'&&<>{order.order_number&&<p>Ordem nº {order.order_number}</p>}{order.block_from&&<p><MaintenanceState order={order}/>Bloqueio previsto · {formatDate(order.block_from,data.timezone)} a {formatDate(order.block_until,data.timezone)}</p>}<p>{order.details?.description||'Sem descrição'}</p>{order.details?.executed_by&&<p>Executado por {order.executor||'Operador histórico não identificado'}</p>}{order.details?.inspected_by&&<p>Inspecionado por {order.inspector||'Operador histórico não identificado'}</p>}<p>Início efetivo: {formatDate(order.started_at,data.timezone)} · Conclusão: {formatDate(order.finished_at,data.timezone)} · Tempo decorrido: {durationLabel(elapsed(order.started_at,order.finished_at))}</p></>}
   {tab==='execution'&&<>{area==='cleaning'&&<div>
    <button type="button" disabled={busy} onClick={()=>printCleaning(order,data)}>Imprimir comanda</button>
    {order.status==='running'&&data.writable&&<p>Marque os itens no papel. Ao receber a comanda, clique em Concluído. Para registrar exceções, use Registrar andamento.</p>}
   </div>}<ChecklistProgress checks={checks}/>{(order.checklist||[]).map((item,i)=><p key={i}>{item.label} · {checks[i]==='done'?'Concluído':checks[i]==='na'?'Não aplicável':'Pendente'}</p>)}</>}
   {tab==='history'&&<><ul>{history.entries.map(entry=><li key={entry.id}>{formatDate(entry.created_at,data.timezone)} · {actions[entry.action]||entry.action}{entry.actor_name&&` · ${entry.actor_name}`}{entry.detail?.reason&&` · ${entry.detail.reason}`}{entry.detail?.materials&&<p>Materiais · {entry.detail.materials}</p>}{entry.detail?.solution&&<p>Serviço · {entry.detail.solution}</p>}{entry.detail?.cost&&<p>Custo registrado · {Number.isFinite(Number(String(entry.detail.cost).replace(',','.')))?Number(String(entry.detail.cost).replace(',','.')).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):entry.detail.cost}</p>}</li>)}</ul>{historyError&&<p role="alert">{historyError}</p>}{(!history.entries.length||history.more)&&<button disabled={loadingHistory} onClick={()=>loadHistory(history.entries.length?history.page+1:0)}>{loadingHistory?'Carregando…':'Consultar histórico'}</button>}</>}
   {data.writable&&<div className="hotel-action-footer">{allowed(order,data.supervisor).map(key=><button key={key} disabled={busy} className={['start','finish'].includes(key)?'primary-button':''} data-work-action={key} onClick={()=>{setTab('execution');setOperation(key)}}>{key==='start'?(order.status==='waiting'||order.status==='scheduled'?'Iniciar':'Retomar'):key==='finish'&&area==='cleaning'?'Concluído':actions[key]}</button>)}</div>}
  </>:<form onSubmit={submit} onInvalidCapture={e=>{if(action==='save_type'){const section=e.target.closest('section');if(section?.hidden){e.preventDefault();setTypeTab(section.classList.contains('hotel-type-checklist')?'procedures':'general');}}}}>
   {(creating||assigning)&&<div className="hotel-work-form-grid">
    {creating&&<>
     <label>Identificação<input name="title" required maxLength={200}/></label>
     <label>Acomodação<select name="room" value={roomId} onChange={e=>{setRoomId(e.target.value);setPreview(null);}}><option value="">Selecione</option>{data.rooms.map(room=>
      <option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
     {!!roomId&&<label>Vincular ocorrência<select name="incident"><option value="">Sem vínculo</option>
      {data.incidents.filter(item=>item.room_id===roomId).map(item=><option key={item.id} value={item.id}>{item.description||'Ocorrência registrada'}</option>)}
     </select></label>}
     {!roomId&&<label>Local<input name="location" required maxLength={160}/></label>}
     <label>Tipo<select name="type"><option value="">Selecione</option>{data.types.filter(type=>type.active).map(type=>
      <option key={type.id} value={type.id}>{type.name}</option>)}</select></label>
     <label>Tempo estimado em minutos<input name="minutes" type="number" min="1" max="10080"/></label>
     <label>Descrição<textarea name="description" maxLength={500}/></label>
     {maintenance&&<>
      <label>Categoria<select name="category_id" required value={category} onChange={e=>setCategory(e.target.value)}>
       <option value="">Selecione</option>{catalog.filter(i=>i.kind==='maintenance_category'&&i.active).map(i=><option key={i.id} value={i.id}>{i.name}</option>)}
      </select></label>
      <label>Equipamento<select key={category+roomId} name="equipment_id" disabled={!category}>
       <option value="">Selecione, se aplicável</option>{catalog.filter(i=>i.kind==='equipment'&&i.active&&i.parent_id===category&&(!i.config?.room_id||i.config.room_id===roomId)).map(i=><option key={i.id} value={i.id}>{i.name}</option>)}
      </select></label>
      {data.manageCatalog&&<button type="button" onClick={()=>setManage('maintenance_category')}>Gerenciar</button>}
      <label><input type="checkbox" checked={external} onChange={e=>setExternal(e.target.checked)}/> Prestador externo</label>
      {external&&<label>Prestador<input name="provider" required maxLength={160}/></label>}
      <label><input name="post_cleaning" type="checkbox"/> Exigir limpeza posterior</label>
      {roomId&&<p>O período bloqueará reservas conflitantes. Horário da unidade ({data.timezone||'America/Bahia'}).</p>}
      {roomId&&<><label>Início do bloqueio<input required type="datetime-local" name="block_from" onChange={e=>{setPreview(null);e.target.form.elements.block_until?.setCustomValidity('');}}/></label>
       <label>Fim do bloqueio<input required type="datetime-local" name="block_until" onChange={e=>{setPreview(null);e.target.setCustomValidity('');}}/></label></>}
     </>}
     <label><input name="inspection" type="checkbox"/> Exigir inspeção</label>
    </>}
    {(!creating||!roomId)&&<label>Previsão de início<input name="planned_at" type="datetime-local" defaultValue={localInput(order?.planned_at,data.timezone)}/></label>}
    <label>Prioridade<select name="priority" defaultValue={order?.priority||2}>{priorities.map((priority,i)=>
     <option key={priority} value={i+1}>{priority}</option>)}</select></label>
    {data.supervisor&&<label>Responsável<select disabled={!!copy} name="assignee" defaultValue={order?.assignee||''}><option value="">Sem responsável</option>
     {data.people.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select></label>}
   </div>}
   {schedule&&<div className="hotel-work-form-grid">
    <label>Identificação<input name="title" required maxLength={200} defaultValue={order?.title}/></label>
    <label>Acomodação<select name="room" defaultValue={order?.room_id||''}><option value="">Selecione</option>
     {data.rooms.map(room=><option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
    <label>Local<input name="location" maxLength={160} defaultValue={order?.location}/></label>
    <label>Equipamento<input name="equipment" maxLength={160} defaultValue={order?.equipment}/></label>
    <label>Procedimento<textarea name="procedure" required maxLength={500} defaultValue={order?.procedure}/></label>
    <label>Responsável<select name="assignee" defaultValue={order?.assignee||''}><option value="">Sem responsável</option>
     {data.people.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
    <label>Próxima execução<input name="planned_at" type="datetime-local" required defaultValue={localInput(order?.next_at,data.timezone)}/></label>
    <label>Periodicidade<select name="frequency" defaultValue={order?.frequency||'monthly'}>
     {Object.entries(frequencies).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    <label>Intervalo personalizado em dias<input type="number" name="custom_days" min="1" max="3650" defaultValue={order?.custom_days||1}/></label>
    <label>Duração em minutos<input type="number" name="minutes" min="1" max="10080" required defaultValue={order?.minutes||60}/></label>
    <label>Antecedência em dias<input type="number" name="lead_days" min="0" max="365" required defaultValue={order?.lead_days||0}/></label>
    <p>Programações vinculadas a uma acomodação bloqueiam o período de intervenção.</p>
    {!copy&&<label><input name="active" type="checkbox" defaultChecked={order?.active??true}/> Ativa</label>}
   </div>}
   {action==='save_type'&&<>
    <nav className="hotel-inner-tabs hotel-type-tabs">{(maintenance?[['general','Geral'],['procedures','Procedimentos']]:[['general','Geral'],['procedures','Procedimentos'],['materials','Materiais'],['linen','Enxoval'],['criteria','Inspeção']]).map(([key,label])=><button type="button" key={key} aria-pressed={typeTab===key} onClick={()=>setTypeTab(key)}>{label}</button>)}</nav>
    <section hidden={typeTab!=='general'}>
    <div className="hotel-work-form-grid">
     <label>{copy?'Nome do tipo':'Nome'}<input name="name" defaultValue={type?.name} required maxLength={copy?100:120}/></label>
     <label>Tempo estimado em minutos<input name="minutes" type="number" required min="1" max="10080" defaultValue={type?.config?.minutes||60}/></label>
     {!copy&&<label><input name="active" type="checkbox" defaultChecked={type?.active??true}/> Ativo</label>}
     <label><input name="inspection" type="checkbox" defaultChecked={type?.config?.inspection}/> Exigir inspeção</label>

    </div>
    {area==='cleaning'&&<div className="hotel-work-form-grid">
     <label><input name="generation_enabled" type="checkbox" checked={generation} onChange={e=>setGeneration(e.target.checked)}/> Gerar atividades automaticamente</label>
     <label>Origem<select name="origin" required={generation} value={origin} onChange={e=>setOrigin(e.target.value)}><option value="">Selecione</option>
      {[['checkout','Pós-hospedagem'],['stay','Permanência'],['pre_arrival','Preparação para check-in'],['post_maintenance','Pós-manutenção'],['scheduled','Programada'],['incident','Ocorrência'],['rework','Retrabalho']].map(([id,label])=><option key={id} value={id}>{label}</option>)}
     </select></label>
     {origin==='scheduled'&&<>
      <label>Data inicial<input type="date" name="start_date" defaultValue={type?.config?.start_date}/></label>
      <label>Intervalo em dias<input type="number" name="interval_days" min="1" max="365" defaultValue={type?.config?.interval_days||1}/></label>
      <label>Acomodação<select name="schedule_room" defaultValue={type?.config?.room_id||''}><option value="">Sem acomodação</option>
       {data.rooms.map(room=><option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
      <label>Local<input name="schedule_location" maxLength={160} defaultValue={type?.config?.location}/></label>
     </>}
    </div>}
    </section>
    <section hidden={typeTab!=='procedures'} className="hotel-type-checklist">
     {!maintenance&&<><h4>Selecionar procedimentos do catálogo · {procedures.length} selecionados</h4><div className="hotel-type-tools"><button type="button" onClick={()=>setProcedures(rows=>[...rows,...catalog.filter(i=>i.kind==='procedure'&&i.active&&!rows.some(r=>r.catalog_id===i.id)).map(i=>({catalog_id:i.id,label:i.name,required:i.config?.required??true,allow_na:i.config?.allow_na??false}))])}>Selecionar todos</button></div><div className="hotel-type-options">{catalog.filter(i=>i.kind==='procedure'&&i.active).map(item=><label key={item.id}><input type="checkbox" checked={procedures.some(r=>r.catalog_id===item.id)} onChange={e=>toggleProcedure(item,e.target.checked)}/>{item.name}</label>)}</div></>}
     <h4>Checklist de execução · {procedures.length} itens</h4>
     {procedures.map((item,index)=><div key={item.catalog_id||index} className="hotel-type-check-row">
      {item.catalog_id?<strong>{item.label}</strong>:<label>Procedimento {maintenance?'':'legado'}<input required maxLength={200} value={item.label} onChange={e=>changeProcedure(index,{label:e.target.value})}/></label>}
      <div className="hotel-type-check-actions"><label><input type="checkbox" checked={!!item.required} onChange={e=>changeProcedure(index,{required:e.target.checked})}/> Obrigatório</label><label><input type="checkbox" checked={!!item.allow_na} onChange={e=>changeProcedure(index,{allow_na:e.target.checked})}/> Permitir não aplicável</label></div>
      <div className="hotel-type-check-actions"><button type="button" disabled={index===0} onClick={()=>moveProcedure(index,-1)}>Subir</button><button type="button" disabled={index===procedures.length-1} onClick={()=>moveProcedure(index,1)}>Descer</button><button type="button" onClick={()=>setProcedures(rows=>rows.filter((_,i)=>i!==index))}>Remover vínculo</button></div>
     </div>)}
     {maintenance&&<button type="button" onClick={()=>setProcedures(items=>[...items,{label:'',required:true,allow_na:false}])}>Adicionar procedimento</button>}
    </section>
    {!maintenance&&[['criteria','inspection','Critérios de inspeção'],['materials','material','Materiais e produtos'],['linen','linen','Enxoval']].map(([field,kind,label])=><section key={field} hidden={typeTab!==field} className="hotel-type-checklist"><h4>{label} · {links[field].length} selecionados</h4><div className="hotel-type-tools"><button type="button" onClick={()=>setLinks(old=>({...old,[field]:[...new Set([...old[field],...catalog.filter(i=>i.kind===kind&&i.active).map(i=>i.id)])]}))}>Selecionar todos</button><button type="button" onClick={()=>setLinks(old=>({...old,[field]:[]}))}>Limpar seleção</button></div><div className="hotel-type-options">{catalog.filter(i=>i.kind===kind&&(i.active||links[field].includes(i.id))).map(item=><label key={item.id}><input type="checkbox" checked={links[field].includes(item.id)} onChange={e=>{const checked=e.target.checked;setLinks(old=>({...old,[field]:checked?[...old[field],item.id]:old[field].filter(id=>id!==item.id)}));}}/>{item.name}{item.active?'':' (inativo)'}</label>)}</div></section>)}
   </>}
   {action==='delete_type'&&<p>Confirma a exclusão de {type.name}?</p>}
   {unified&&<h4>{actions[action]}</h4>}
   {paper&&<div>
    <h4>Concluir limpeza</h4>
    <p>Os itens pendentes serão registrados como concluídos. Os marcados como não aplicáveis serão mantidos.</p>
    {order.inspection_required&&<p>A acomodação ainda deverá passar pela inspeção.</p>}
    <label><input name="paperCheck" type="checkbox" required/> Conferi a comanda e confirmo que todos os itens aplicáveis foram executados.</label>
   </div>}
   {!paper&&['finish','progress'].includes(action)&&<><ChecklistProgress checks={checks}/></>}
   {!paper&&['finish','progress'].includes(action)&&(order.checklist||[]).map((item,index)=>
    <label key={index}>{item.label}{item.required?' · Obrigatório':''}<select value={checks[index]} onChange={e=>
     setChecks(current=>current.map((result,i)=>i===index?e.target.value:result))}>
     <option value="pending">Pendente</option><option value="done">Concluído</option>
     {item.allow_na&&<option value="na">Não aplicável</option>}
    </select></label>)}
   {maintenance&&['progress','finish'].includes(action)&&<div className="hotel-work-form-grid">
    <label>Materiais<input name="materials" maxLength={500}/></label>
    <label>Custo (R$)<input name="cost" inputMode="decimal" maxLength={30}/></label>
    <label>Solução<input name="solution" maxLength={500}/></label>
   </div>}
   {!['create','save_type','delete_type','assign','release','save_schedule'].includes(action)&&<label>
    {['pause','reject','cancel','reopen'].includes(action)?'Justificativa':'Observações'}
    <textarea name="reason" maxLength={paper?460:500} required={['pause','reject','cancel','reopen'].includes(action)}/>
   </label>}
   {action==='release'&&<p>Confirma a liberação desta acomodação?</p>}
   {['approve','reject'].includes(action)&&(order.details?.criteria||[]).map((item,i)=><label key={item.id}>
    {item.label}{item.required?' · Obrigatório':''}<select required={action==='approve'&&item.required}
     value={inspectionResults[i]||''} onChange={e=>setInspectionResults(values=>Object.assign([...values],{[i]:e.target.value}))}>
     <option value="">Selecione</option><option value="pass">Aprovado</option><option value="fail">Reprovado</option>
    </select></label>)}
   {preview&&<p role={preview.conflict?'alert':'status'}>{preview.message||`Duração de ${durationLabel(preview.minutes)}. Período sem conflitos identificados. A disponibilidade será validada novamente ao abrir a ordem.`}</p>}
   {error&&<p role="alert">{error}</p>}
   <div className="hotel-action-footer">{!copy&&action!=='save_type'&&<button type="button" disabled={busy} onClick={()=>unified?setOperation(''):onClose()}>Voltar</button>}
    <button className="primary-button" disabled={busy||checking||preview?.conflict||(action==='finish'&&!paper&&incomplete)}>{copy?confirmLabel(busy):busy?'Salvando…':checking?'Consultando…':paper?'Confirmar conclusão':creating?(roomId&&!preview?'Verificar conflitos':'Abrir ordem de serviço'):'Confirmar'}</button></div>
  </form>}
  </div>
 {manage&&<HotelActionDialog title="Gerenciar catálogo de manutenção" onClose={()=>setManage('')}>
   <nav className="hotel-inner-tabs"><button type="button" aria-pressed={manage==='maintenance_category'} onClick={()=>setManage('maintenance_category')}>Categorias</button>
    <button type="button" aria-pressed={manage==='equipment'} onClick={()=>setManage('equipment')}>Equipamentos</button></nav>
   <CatalogList copyTier={data.copyTier} area={area} key={manage} unit={data.unit} kind={manage} items={catalog} rooms={data.rooms} onChange={reloadCatalog}/>
  </HotelActionDialog>}
 </HotelActionDialog>;
}

async function request(params,body,signal){
 const response=await fetch('/api/portal/hotelaria?'+new URLSearchParams({kind:'work',...Object.fromEntries(params)}),
  body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{signal});
 const result=await response.json();
 if(!response.ok)throw new Error(result.message||'Operação indisponível.');
 return result;
}

export default function HotelWork({area,unit,onUnitChange,onSaved,settings=false,roomPanel,catalogItems}){
 const [roomView,setRoomView]=useState(false);
 const [search,setSearch]=useState('');
 const [data,setData]=useState(null);
 const [status,setStatus]=useState('');
 const [page,setPage]=useState(0);
 const [revision,refresh]=useState(0);
 const duplicate=useDuplicate();
 function duplicateWork(record,schedule=false){
  duplicate.reset();setFormError('');setNotice('');
  setDialog(schedule?{action:'save_schedule',copy:record,order:{...record,id:undefined,assignee:null}}:
   {action:'save_type',copy:record,type:{...record,id:undefined}});
 }
 const [dialog,setDialog]=useState(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [formError,setFormError]=useState('');
 const [notice,setNotice]=useState('');
 const [loading,setLoading]=useState(true);
 useEffect(()=>{
  const controller=new AbortController();
  setLoading(true);setError('');
  request(new URLSearchParams({area,unit,status:settings?'history':status,page}),null,controller.signal)
   .then(async result=>{
    const list=result.unit&&area==='maintenance'&&!settings?await workRequest(result.unit,{catalog:true,signal:controller.signal}):null;
    if(!controller.signal.aborted){setData({...result,catalogItems:list?.items});setLoading(false);}
   })
   .catch(e=>{if(!controller.signal.aborted){setError(e.message);setLoading(false);}});
  return()=>controller.abort();
 },[area,unit,status,page,revision,settings]);
 function open(action,record){
  setFormError('');setDialog({action,...(['save_type','delete_type'].includes(action)?{type:record}:{order:record})});
 }
 function filter(value){setStatus(value);setPage(0);}
 async function save(action,payload){
  if(dialog?.copy)return duplicate.submit({unit:data.unit,area,kind:action==='save_schedule'?'schedule':area,row:dialog.copy,draft:payload,
   busy:setBusy,error:setFormError,success:msg=>{setDialog(null);setNotice(msg);onSaved?.();refresh(v=>v+1)}});
  setBusy(true);setFormError('');
  try{
   const result=await request(new URLSearchParams({unit:data.unit}),{...payload,action,area});
   if(action==='open_cleaning'){setSearch('');filter('');setNotice('Limpeza aberta e encaminhada para a fila.');}
   if(action==='generate_cleaning')setNotice(`${result.generated} atividade(s) gerada(s).`);
   if(action==='generate_preventive')setNotice(`${result.generated} ordem(ns) gerada(s). ${result.blocked} programação(ões) com impedimento.`);
   setDialog(null);onSaved?.();refresh(value=>value+1);
  }catch(e){if(['generate_preventive','generate_cleaning'].includes(action))setNotice(e.message);else setFormError(e.message);}finally{setBusy(false);}
 }
 const resolved=!!data?.unit&&(!unit||unit===data.unit);
 if(roomView&&roomPanel)return <><button className="ghost-button" onClick={()=>setRoomView(false)}>Voltar à fila de atividades</button>{roomPanel}</>;
 return <section className="client-panel hotel-work-panel">
  {resolved&&!settings&&area==='cleaning'&&data.preparation===null&&<p role="alert">Não foi possível consultar as prioridades de preparação.</p>}
  {resolved&&!settings&&area==='cleaning'&&data.preparation?.length>0&&<aside role="status">
   <strong>Preparação prioritária</strong>
   <p>Aguarde a desocupação e siga o fluxo de limpeza e inspeção.</p>
   <ul>{data.preparation.map((p,i)=><li key={i}>{p.room_name} · saída {p.exit_time} · entrada {p.entry_time} · faltam {p.missing} min</li>)}</ul>
  </aside>}
  <div className="hotel-work-toolbar">
   <label>Unidade <select value={unit||data?.unit||''} disabled={busy} onChange={e=>{
    setDialog(null);setData(null);setPage(0);onUnitChange(e.target.value);}}>
    <option value="">Selecione</option>{data?.units?.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
   </select></label>
   {resolved&&!settings&&<label>Situação <select value={status} onChange={e=>filter(e.target.value)}>
    <option value="">Em aberto</option><option value="history">Encerradas</option>
    {Object.entries(labels).filter(([k])=>area==='maintenance'||!['materials','provider'].includes(k)).map(([k,label])=>
     <option key={k} value={k}>{label}</option>)}
   </select></label>}
   {resolved&&!settings&&area==='cleaning'&&data.writable&&data.supervisor&&<button className="primary-button" disabled={loading||busy} onClick={()=>open('open_cleaning')}>Abrir limpeza</button>}
   {roomPanel&&<button className="ghost-button" onClick={()=>setRoomView(true)}>Consultar situação dos quartos</button>}
   {resolved&&(settings?data.manageCatalog:area==='maintenance'&&data.supervisor)&&<button className="primary-button" disabled={loading}
    onClick={()=>open(settings?'save_type':'create')}>{settings?'Novo tipo':'Nova ordem'}</button>}
  </div>
  {error&&<p role="alert">{error} <button onClick={()=>refresh(value=>value+1)}>Tentar novamente</button></p>}
  {loading&&<p role="status">Carregando…</p>}
  {resolved&&settings&&!loading&&data.copyTier==='INTEGRA'&&<HotelCopy key={area+data.unit} area={area} data={data} unit={data.unit}
    done={msg=>{setNotice(msg);onSaved?.();refresh(v=>v+1)}}/>}
  {resolved&&settings&&data.types.length===0&&!loading&&<p>Nenhum tipo cadastrado.</p>}
  {resolved&&settings&&data.types.map(type=><article className="hotel-catalog-type" key={type.id}>
   <div><strong>{type.name}</strong><small>{type.active?'Ativo':'Inativo'}</small></div><div className="hotel-catalog-actions">
   <button onClick={()=>open('save_type',type)}>Editar</button>{' '}
   {data.copyTier&&<Duplicate label={type.name} disabled={busy||loading} onClick={()=>duplicateWork(type)}/>}{' '}
   <button onClick={()=>open('save_type',{...type,active:!type.active})}>{type.active?'Desativar':'Reativar'}</button>
   <button onClick={()=>open('delete_type',type)}>Excluir</button></div>
  </article>)}
  {resolved&&settings&&area==='cleaning'&&data.manageCatalog&&<section>
   <button type="button" disabled={busy||loading} onClick={()=>save('generate_cleaning',{})}>Processar limpeza prevista</button>
   {notice&&<p role="status">{notice}</p>}
  </section>}
  {resolved&&settings&&area==='maintenance'&&data.manageCatalog&&<section>
   <h3>Manutenção preventiva</h3>
   <button type="button" disabled={busy||loading} onClick={()=>open('save_schedule')}>Nova programação</button>{' '}
   <button type="button" disabled={busy||loading} onClick={()=>save('generate_preventive',{})}>Gerar ordens previstas</button>
   {notice&&<p role="status">{notice}</p>}
   {data.schedules.map(schedule=><article key={schedule.id}>
    <p>{schedule.title} · {schedule.active?'Ativa':'Inativa'} · {frequencies[schedule.frequency]} · {formatDate(schedule.next_at,data.timezone)}</p>
    <button type="button" onClick={()=>open('save_schedule',schedule)}>Editar programação</button>{data.copyTier&&<Duplicate label={schedule.title} disabled={busy||loading} onClick={()=>duplicateWork(schedule,true)}/>}
   </article>)}
  </section>}
   {!settings&&notice&&<p role="status">{notice}</p>}
  {resolved&&!settings&&<>
   <nav className="hotel-inner-tabs" aria-label="Indicadores por situação">
    {['waiting','running','inspection','rework','scheduled'].map(key=><button key={key} aria-pressed={status===key}
     onClick={()=>filter(status===key?'':key)}>{labels[key]} · {data.counts[key]||0}</button>)}
   </nav>
   {!loading&&!data.orders.length&&<p>Nenhum registro corresponde ao filtro.</p>}
   <label className="hotel-work-search">Pesquisar nesta página<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Acomodação, atividade ou responsável"/></label>
   <div className="hotel-work-row-button hotel-work-column-head" aria-hidden="true"><strong>Acomodação</strong><strong>{area==='cleaning'?'Atividade':'Ordem'}</strong><strong>Situação</strong><strong>Prioridade</strong><strong>Previsão</strong><strong>Ações</strong></div>
   {data.orders.slice(0,30).filter(order=>[order.title,order.room_name,order.location,order.responsible].join(' ').toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR'))).map(order=><article key={order.id} className="hotel-operational-row">
    <button className="hotel-work-row-button" onClick={()=>open('detail',order)}><strong>{order.room_name?'Acomodação '+order.room_name:order.location}</strong><span>{order.order_number?'#'+order.order_number+' · ':''}{order.title}<small className="hotel-owner">{order.responsible||"Sem responsável informado"}</small></span><span data-work-status={order.status}>{labels[order.status]}<MaintenanceState order={order}/></span><span>{priorities[(order.effective_priority||order.priority||2)-1]}</span><span>{formatDate(order.planned_at,data.timezone)}</span><span>{order.next_entry?'Próxima entrada: '+formatDate(order.next_entry,data.timezone):'Abrir ›'}</span></button>
   </article>)}
   <div className="hotel-pager"><button disabled={loading||!!error||page===0} onClick={()=>setPage(value=>value-1)}>Anterior</button><span aria-live="polite">Página {page+1}</span>
   <button disabled={loading||!!error||data.orders.length<=30} onClick={()=>setPage(value=>value+1)}>Próxima</button></div>
  </>}
  {dialog&&resolved&&<WorkForm dialog={dialog} area={area} data={{...data,catalogItems:catalogItems||data.catalogItems}} busy={busy} error={formError} onClose={()=>setDialog(null)} onSave={save}/>}
 </section>;
}


// A consulta usa a ficha e o histórico originais sem habilitar transições fora da fila.
export function LinkedOrder({order,unit,close}){
 const [data,D]=useState(null),[error,E]=useState('');
 const area=order.area||'maintenance';
 useEffect(()=>{
  const c=new AbortController();
  request(new URLSearchParams({unit,area,focus:order.id}),null,c.signal)
    .then(d=>{if(!c.signal.aborted){if(!d.focused)throw Error('Ordem não localizada.');D(d)}})
    .catch(e=>{if(!c.signal.aborted)E(e.message)});
  return()=>c.abort();
 },[unit,area,order.id]);
 if(!data)return <HotelActionDialog title="Ordem vinculada" onClose={close}><p>{error||'Consultando ordem…'}</p></HotelActionDialog>;
 return <WorkForm dialog={{action:'detail',readOnly:true,order:data.focused}} data={{...data,writable:false}} area={area} onClose={close}/>;
}
