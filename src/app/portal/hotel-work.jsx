"use client";

import {useEffect,useState} from 'react';
import HotelActionDialog from './hotel-action-dialog';

const labels={scheduled:'Programada',waiting:'Aguardando atendimento',running:'Em execução',
 paused:'Suspensa',inspection:'Aguardando inspeção',rework:'Retrabalho solicitado',
 done:'Concluída',cancelled:'Cancelada',materials:'Aguardando material',provider:'Aguardando prestador'};
const actions={create:'Cadastrar',start:'Iniciar ou retomar',pause:'Suspender',finish:'Concluir',
 progress:'Registrar andamento',approve:'Aprovar inspeção',reject:'Solicitar retrabalho',
 cancel:'Cancelar atividade',assign:'Distribuir ou programar',release:'Liberar acomodação',
 reopen:'Reabrir',materials:'Aguardar material',provider:'Aguardar prestador'};
const frequencies={daily:'Diária',weekly:'Semanal',fortnightly:'Quinzenal',monthly:'Mensal',bimonthly:'Bimestral',quarterly:'Trimestral',semiannual:'Semestral',yearly:'Anual',custom:'Personalizada'};
const priorities=['Baixa','Normal','Alta','Urgente'];
const timeFormat=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Bahia'});
const formatDate=value=>value?timeFormat.format(new Date(value)):'—';
const localInput=value=>value?new Date(new Date(value).getTime()-3*3600000).toISOString().slice(0,16):'';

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

function WorkForm({dialog,data,area,busy,error,onClose,onSave}){
 const {action:initialAction,order,type}=dialog;
 const unified=initialAction==='detail';
 const [history,setHistory]=useState({entries:[],page:0,more:false});
 const [historyError,setHistoryError]=useState('');
 const [loadingHistory,setLoadingHistory]=useState(false);
 const [tab,setTab]=useState('execution');
 const [operation,setOperation]=useState('');
 const [roomId,setRoomId]=useState('');
 const [procedures,setProcedures]=useState(type?.config?.checklist||[]);
 const [checks,setChecks]=useState((order?.checklist||[]).map(item=>item.result||'pending'));
 const incomplete=(order?.checklist||[]).some((item,i)=>item.required&&checks[i]!=='done'&&!(item.allow_na&&checks[i]==='na'));
 const progress=checks.length?Math.round(checks.filter(x=>x!=='pending').length/checks.length*100):0;
 const action=unified?(operation||'detail'):initialAction;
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
 function submit(event){
  event.preventDefault();
  const payload=Object.fromEntries(new FormData(event.currentTarget));
  payload.id=type?.id||order?.id;
  for(const key of ['planned_at','block_from','block_until'])if(payload[key])payload[key]+=':00-03:00';
  if(action==='save_type'){
   payload.active=payload.active==='on';
   payload.config={inspection:payload.inspection==='on',minutes:Number(payload.minutes),
    automatic:payload.automatic?'checkout':null,checklist:procedures};
  }
  if(schedule){
   payload.blocking=!!payload.room;
   payload.active=payload.active==='on';
  }
  if(creating){
   if(roomId&&(!payload.block_from||!payload.block_until||payload.block_until<=payload.block_from)){event.currentTarget.elements.block_until.setCustomValidity('O fim deve ser posterior ao início.');event.currentTarget.elements.block_until.reportValidity();return;}
   payload.inspection=payload.inspection==='on';
   payload.post_cleaning=payload.post_cleaning==='on';
   if(!payload.minutes)delete payload.minutes;
  }
  if(['finish','progress'].includes(action))payload.checks=checks;
  onSave(action,payload);
 }
 return <HotelActionDialog title={unified?order.title:action==='save_type'?'Tipo operacional':
  action==='delete_type'?'Excluir tipo':schedule?'Programação preventiva':actions[action]} busy={busy} onClose={onClose}>
  <div className="hotel-work-dialog">
  {unified&&<><div className="hotel-work-summary"><strong>{order.room_name?`Acomodação ${order.room_name}`:order.location}</strong><span>{labels[order.status]} · {priorities[(order.effective_priority||order.priority||2)-1]}</span><span>Próxima entrada: {formatDate(order.next_entry)}</span><span>Previsão: {formatDate(order.planned_at)}</span><span>Responsável: {data.people.find(p=>p.id===order.assignee)?.name||'Não atribuído'}</span></div>
  <nav className="hotel-inner-tabs">{[['details','Detalhes'],['execution','Execução'],['history','Histórico']].map(([key,label])=><button key={key} disabled={busy} aria-pressed={tab===key} onClick={()=>{setTab(key);setOperation('');if(key==='history'&&!history.entries.length&&!loadingHistory)loadHistory(0)}}>{label}</button>)}</nav></>}
  {unified&&action==='detail'?<>
   {tab==='details'&&<><p>{order.details?.description||'Sem descrição'}</p><p>Início efetivo: {formatDate(order.started_at)} · Conclusão: {formatDate(order.finished_at)}</p>{order.block_from&&<p>Bloqueio: {formatDate(order.block_from)} a {formatDate(order.block_until)}</p>}</>}
   {tab==='execution'&&<><h4>Checklist · {progress}%</h4><progress max="100" value={progress}/>{!checks.length&&<p>Não há procedimentos vinculados a esta atividade. Confira o tipo nas configurações.</p>}{(order.checklist||[]).map((item,i)=><p key={i}>{item.label} · {checks[i]==='done'?'Concluído':checks[i]==='na'?'Não aplicável':'Pendente'}</p>)}</>}
   {tab==='history'&&<><ul>{history.entries.map(entry=><li key={entry.id}>{formatDate(entry.created_at)} · {actions[entry.action]||entry.action}{entry.actor_name&&` · ${entry.actor_name}`}{entry.detail?.reason&&` · ${entry.detail.reason}`}</li>)}</ul>{historyError&&<p role="alert">{historyError}</p>}{(!history.entries.length||history.more)&&<button disabled={loadingHistory} onClick={()=>loadHistory(history.entries.length?history.page+1:0)}>{loadingHistory?'Carregando…':'Consultar histórico'}</button>}</>}
   {data.writable&&<div className="hotel-action-footer">{allowed(order,data.supervisor).map(key=><button key={key} disabled={busy} className={['start','finish'].includes(key)?'primary-button':''} onClick={()=>{setTab('execution');setOperation(key)}}>{key==='start'?(order.status==='waiting'||order.status==='scheduled'?'Iniciar':'Retomar'):actions[key]}</button>)}</div>}
  </>:<form onSubmit={submit}>
   {(creating||assigning)&&<div className="hotel-work-form-grid">
    {creating&&<>
     <label>Identificação<input name="title" required maxLength={200}/></label>
     <label>Acomodação<select name="room" value={roomId} onChange={e=>setRoomId(e.target.value)}><option value="">Selecione</option>{data.rooms.map(room=>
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
      <label>Categoria<input name="category" maxLength={120}/></label>
      <label>Equipamento<input name="equipment" maxLength={160}/></label>
      <label>Prestador externo<input name="provider" maxLength={160}/></label>
      <label><input name="post_cleaning" type="checkbox"/> Exigir limpeza posterior</label>
      {roomId&&<p>O período informado bloqueará reservas conflitantes.</p>}
      {roomId&&<><label>Início do bloqueio<input required type="datetime-local" name="block_from" onChange={e=>e.target.form.elements.block_until?.setCustomValidity('')}/></label>
       <label>Fim do bloqueio<input required type="datetime-local" name="block_until" onChange={e=>e.target.setCustomValidity('')}/></label></>}
     </>}
     <label><input name="inspection" type="checkbox"/> Exigir inspeção</label>
    </>}
    <label>Previsão de início<input name="planned_at" type="datetime-local" defaultValue={localInput(order?.planned_at)}/></label>
    <label>Prioridade<select name="priority" defaultValue={order?.priority||2}>{priorities.map((priority,i)=>
     <option key={priority} value={i+1}>{priority}</option>)}</select></label>
    {data.supervisor&&<label>Responsável<select name="assignee" defaultValue={order?.assignee||''}><option value="">Sem responsável</option>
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
    <label>Próxima execução<input name="planned_at" type="datetime-local" required defaultValue={localInput(order?.next_at)}/></label>
    <label>Periodicidade<select name="frequency" defaultValue={order?.frequency||'monthly'}>
     {Object.entries(frequencies).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    <label>Intervalo personalizado em dias<input type="number" name="custom_days" min="1" max="3650" defaultValue={order?.custom_days||1}/></label>
    <label>Duração em minutos<input type="number" name="minutes" min="1" max="10080" required defaultValue={order?.minutes||60}/></label>
    <label>Antecedência em dias<input type="number" name="lead_days" min="0" max="365" required defaultValue={order?.lead_days||0}/></label>
    <p>Programações vinculadas a uma acomodação bloqueiam o período de intervenção.</p>
    <label><input name="active" type="checkbox" defaultChecked={order?.active??true}/> Ativa</label>
   </div>}
   {action==='save_type'&&<>
    <div className="hotel-work-form-grid">
     <label>Nome<input name="name" defaultValue={type?.name} required maxLength={120}/></label>
     <label>Tempo estimado em minutos<input name="minutes" type="number" required min="1" max="10080" defaultValue={type?.config?.minutes||60}/></label>
     <label><input name="active" type="checkbox" defaultChecked={type?.active??true}/> Ativo</label>
     <label><input name="inspection" type="checkbox" defaultChecked={type?.config?.inspection}/> Exigir inspeção</label>
     {!maintenance&&<label><input name="automatic" type="checkbox" defaultChecked={type?.config?.automatic==='checkout'}/> Usar no check-out</label>}
    </div>
    <fieldset><legend>Procedimentos do checklist</legend>
     {procedures.map((item,index)=><div key={index} className="hotel-work-form-grid">
      <label>Procedimento<input required maxLength={200} value={item.label} onChange={e=>setProcedures(items=>items.map((row,i)=>i===index?{...row,label:e.target.value}:row))}/></label>
      <label><input type="checkbox" checked={!!item.required} onChange={e=>setProcedures(items=>items.map((row,i)=>i===index?{...row,required:e.target.checked}:row))}/> Obrigatório</label>
      <label><input type="checkbox" checked={!!item.allow_na} onChange={e=>setProcedures(items=>items.map((row,i)=>i===index?{...row,allow_na:e.target.checked}:row))}/> Permitir não aplicável</label>
      <button type="button" onClick={()=>setProcedures(items=>items.filter((_,i)=>i!==index))}>Remover procedimento</button>
     </div>)}
     <button type="button" onClick={()=>setProcedures(items=>[...items,{label:'',required:true}])}>Adicionar procedimento</button>
    </fieldset>
   </>}
   {action==='delete_type'&&<p>Confirma a exclusão de {type.name}?</p>}
   {unified&&<h4>{actions[action]}</h4>}
   {['finish','progress'].includes(action)&&<><h4>Checklist · {progress}%</h4><progress max="100" value={progress}/>{!checks.length&&<p>Sem procedimentos configurados para esta atividade.</p>}</>}
   {['finish','progress'].includes(action)&&(order.checklist||[]).map((item,index)=>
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
    <textarea name="reason" maxLength={500} required={['pause','reject','cancel','reopen'].includes(action)}/>
   </label>}
   {action==='release'&&<p>Confirma a liberação desta acomodação?</p>}
   {error&&<p role="alert">{error}</p>}
   <div className="hotel-action-footer"><button type="button" disabled={busy} onClick={()=>unified?setOperation(''):onClose()}>Voltar</button>
    <button className="primary-button" disabled={busy||(action==='finish'&&incomplete)}>{busy?'Salvando…':'Confirmar'}</button></div>
  </form>}
  </div>
 </HotelActionDialog>;
}

async function request(params,body,signal){
 const response=await fetch('/api/portal/hotelaria?'+new URLSearchParams({kind:'work',...Object.fromEntries(params)}),
  body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{signal});
 const result=await response.json();
 if(!response.ok)throw new Error(result.message||'Operação indisponível.');
 return result;
}

export default function HotelWork({area,unit,onUnitChange,onSaved,settings=false,roomPanel}){
 const [roomView,setRoomView]=useState(false);
 const [search,setSearch]=useState('');
 const [data,setData]=useState(null);
 const [status,setStatus]=useState('');
 const [page,setPage]=useState(0);
 const [revision,refresh]=useState(0);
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
   .then(result=>{if(!controller.signal.aborted){setData(result);setLoading(false);}})
   .catch(e=>{if(!controller.signal.aborted){setError(e.message);setLoading(false);}});
  return()=>controller.abort();
 },[area,unit,status,page,revision,settings]);
 function open(action,record){
  setFormError('');setDialog({action,...(['save_type','delete_type'].includes(action)?{type:record}:{order:record})});
 }
 function filter(value){setStatus(value);setPage(0);}
 async function save(action,payload){
  setBusy(true);setFormError('');
  try{
   const result=await request(new URLSearchParams({unit:data.unit}),{...payload,action,area});
   if(action==='generate_preventive')setNotice(`${result.generated} ordem(ns) gerada(s). ${result.blocked} programação(ões) com impedimento.`);
   setDialog(null);onSaved?.();refresh(value=>value+1);
  }catch(e){if(action==='generate_preventive')setNotice(e.message);else setFormError(e.message);}finally{setBusy(false);}
 }
 const resolved=!!data?.unit&&(!unit||unit===data.unit);
 if(roomView&&roomPanel)return <><button className="ghost-button" onClick={()=>setRoomView(false)}>Voltar à fila de atividades</button>{roomPanel}</>;
 return <section className="client-panel hotel-work-panel">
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
   {resolved&&(settings?data.manageCatalog:area==='maintenance'&&data.supervisor)&&<button className="primary-button" disabled={loading}
    onClick={()=>open(settings?'save_type':'create')}>{settings?'Novo tipo':'Nova ordem'}</button>}
  </div>
  {roomPanel&&<button className="ghost-button" onClick={()=>setRoomView(true)}>Consultar situação dos quartos</button>}
  {error&&<p role="alert">{error} <button onClick={()=>refresh(value=>value+1)}>Tentar novamente</button></p>}
  {loading&&<p role="status">Carregando…</p>}
  {resolved&&settings&&data.types.length===0&&!loading&&<p>Nenhum tipo cadastrado.</p>}
  {resolved&&settings&&data.types.map(type=><article className="hotel-operational-row" key={type.id}>
   <h3>{type.name} · {type.active?'Ativo':'Inativo'}</h3>
   <button onClick={()=>open('save_type',type)}>Editar</button>{' '}
   <button onClick={()=>open('save_type',{...type,id:undefined,name:type.name+' (cópia)'})}>Duplicar</button>{' '}
   <button onClick={()=>open('delete_type',type)}>Excluir</button>
  </article>)}
  {resolved&&settings&&area==='maintenance'&&data.manageCatalog&&<section>
   <h3>Manutenção preventiva</h3>
   <button type="button" disabled={busy||loading} onClick={()=>open('save_schedule')}>Nova programação</button>{' '}
   <button type="button" disabled={busy||loading} onClick={()=>save('generate_preventive',{})}>Gerar ordens previstas</button>
   {notice&&<p role="status">{notice}</p>}
   {data.schedules.map(schedule=><article key={schedule.id}>
    <p>{schedule.title} · {schedule.active?'Ativa':'Inativa'} · {frequencies[schedule.frequency]} · {formatDate(schedule.next_at)}</p>
    <button type="button" onClick={()=>open('save_schedule',schedule)}>Editar programação</button>
   </article>)}
  </section>}
  {resolved&&!settings&&<>
   <nav className="hotel-inner-tabs" aria-label="Indicadores por situação">
    {['waiting','running','inspection','rework','scheduled'].map(key=><button key={key} aria-pressed={status===key}
     onClick={()=>filter(status===key?'':key)}>{labels[key]} · {data.counts[key]||0}</button>)}
   </nav>
   {!loading&&!data.orders.length&&<p>Nenhum registro corresponde ao filtro.</p>}
   <label className="hotel-work-search">Pesquisar nesta página<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Acomodação, atividade ou responsável"/></label>
   {data.orders.slice(0,30).filter(order=>[order.title,order.room_name,order.location,data.people.find(p=>p.id===order.assignee)?.name].join(' ').toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR'))).map(order=><article key={order.id} className="hotel-operational-row">
    <button className="hotel-work-row-button" onClick={()=>open('detail',order)}><strong>{order.room_name?'Acomodação '+order.room_name:order.location}</strong><span>{order.title}</span><span>{labels[order.status]}</span><span>{priorities[(order.effective_priority||order.priority||2)-1]}</span><span>{formatDate(order.planned_at)}</span><span>{order.next_entry?'Próxima entrada: '+formatDate(order.next_entry):'Abrir ›'}</span></button>
   </article>)}
   {page>0&&<button disabled={loading} onClick={()=>setPage(value=>value-1)}>Anterior</button>}
   {data.orders.length>30&&<button disabled={loading} onClick={()=>setPage(value=>value+1)}>Próxima</button>}
  </>}
  {dialog&&resolved&&<WorkForm dialog={dialog} area={area} data={data} busy={busy} error={formError} onClose={()=>setDialog(null)} onSave={save}/>}
 </section>;
}
