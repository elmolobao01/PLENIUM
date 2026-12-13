"use client";
import {useEffect,useState} from "react";
import styles from "./chatbot-conversation-center.module.css";

export const availabilityLabels={available:"Disponível",busy:"Ocupado",away:"Ausente",offline:"Offline"};
const methods={manual:"Manual",sequential:"Sequencial",least:"Menor carga"};
const empty={teams:[],agents:[]};

export function useChatbotTeams(endpoint,organizationId){
 const [directory,setDirectory]=useState(empty);
 const [error,setError]=useState("");
 const url=endpoint+"?"+new URLSearchParams({view:"teams",...(organizationId?{organization_id:organizationId}:{})});
 async function call(cmd,data,signal){
  const response=await fetch(url,{cache:"no-store",signal,...(cmd?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({cmd,data})}:{})});
  const json=await response.json();
  if(!response.ok)throw Error(json.error||"Gestão de atendimento indisponível.");
  return json;
 }
 async function refresh(signal){
  try{const info=await call(null,null,signal);if(!signal?.aborted){setDirectory(info);setError("");}}
  catch(e){if(!signal?.aborted)setError(e.message);}
 }
 useEffect(()=>{
  const controller=new AbortController();
  let running=false;
  async function poll(){
   if(document.hidden||running)return;
   running=true;
   try{await call("presence",{},controller.signal);}catch{}
   await refresh(controller.signal);
   running=false;
  }
  poll();
  const timer=setInterval(poll,30000);
  return()=>{clearInterval(timer);controller.abort();};
 },[url]);
 return {directory,error,call,refresh};
}

export default function ChatbotTeamWorkspace({tab,tools}){
 const {directory,call,refresh,error}=tools;
 const {teams,agents,role}=directory;
 const [search,setSearch]=useState("");
 const [status,setStatus]=useState("");
 const [edit,setEdit]=useState(null);
 const [failure,setFailure]=useState("");
 const [busy,setBusy]=useState(false);
 const [metrics,setMetrics]=useState(null);
 const [filters,setFilters]=useState({});
 const [acting,setActing]=useState("");
 useEffect(()=>{setEdit(null);setFailure("");setSearch("");setStatus("");},[tab]);
 const shown=(row)=>row.name?.toLowerCase().includes(search.toLowerCase())&&(!status||Boolean(row.settings&&row.settings.active!==false)===(status==="active"));
 const byAgent=id=>agents.find(a=>a.id===id)?.name||"Sem atendente";
 const byTeam=id=>teams.find(t=>t.id===id)?.name||"Fila geral";
 const tabCmd=tab==="Atendentes"?"agent":tab==="Equipes"?"team":"policy";
 async function save(e){
  e.preventDefault();setBusy(true);setFailure("");
  try{
   const settings={...edit.settings};
   await call(tabCmd,{id:edit.id,name:edit.name,settings});setEdit(null);await refresh();
  }catch(err){setFailure(err.message);}finally{setBusy(false);}
 }
 async function report(e){
  e.preventDefault();setFailure("");setBusy(true);
  try{setMetrics(await call("metrics",filters));}catch(err){setFailure(err.message);}finally{setBusy(false);}
 }
 function field(key,value){setEdit(row=>({...row,settings:{...row.settings,[key]:value}}));}
 const config=edit?.settings||{};
 function changeRow(key,index,patch){
  field(key,(config[key]||[]).map((row,i)=>i===index?{...row,...patch}:row));
 }
 const days=["Segunda","Terça","Quarta","Quinta","Sexta","Sábado","Domingo"];
 const [exceptionDate,setExceptionDate]=useState("");
 return <section className={styles.teamPanel} aria-label={tab}>
  {(failure||error)&&<p role="alert">{failure||error}</p>}
  {tab==="Indicadores"?<form onSubmit={report} className={styles.teamFields}>
   <label>De<input type="date" onChange={e=>setFilters({...filters,from:e.target.value||null})}/></label>
   <label>Até<input type="date" onChange={e=>setFilters({...filters,to:e.target.value||null})}/></label>
   <label>Equipe<select onChange={e=>setFilters({...filters,team:e.target.value})}><option value="">Todas</option>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
   <label>Atendente<select value={filters.agent||""} onChange={e=>setFilters({...filters,agent:e.target.value})}><option value="">Todos</option>{agents.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
   <button disabled={busy}>Consultar</button>
  </form>:tab==="Distribuição"?<button type="button" onClick={()=>setEdit({settings:directory.policy||{}})}>Configurar distribuição</button>:<>
   <div className={styles.teamFields}><label>Pesquisar<input value={search} onChange={e=>setSearch(e.target.value)}/></label>
   <label>Situação<select value={status} onChange={e=>setStatus(e.target.value)}><option value="">Todas</option><option value="active">Ativos</option><option value="inactive">Inativos ou sem vínculo</option></select></label>
   {role==="admin"&&tab==="Equipes"&&<button type="button" onClick={()=>setEdit({name:"",settings:{active:true,method:"manual"}})}>Nova equipe</button>}</div>
   <ul>{(tab==="Equipes"?teams:agents).filter(shown).map(row=><li key={row.id}>
    <strong>{row.name}</strong>{" · "}
    {tab==="Equipes"?(row.settings.active===false?"Inativa":"Ativa")+" · "+agents.filter(a=>a.settings?.teams?.includes(row.id)).map(a=>a.name).join(", "):
      !row.settings?"Sem vínculo":`${row.settings.active===false?"Inativo":availabilityLabels[row.settings.availability]||"Offline"} · ${row.present?"Presente":"Sem presença recente"} · ${row.active_count}/${row.settings.capacity||5} ativos · ${Math.max(0,(row.settings.capacity||5)-row.active_count)} vagas`}
    {role==="admin"&&<button type="button" onClick={()=>setEdit({...row,settings:row.settings||{active:true,availability:"offline",capacity:5}})}>{row.settings?"Editar":"Vincular"}</button>}
    {role!=="agent"&&tab==="Atendentes"&&<button type="button" onClick={async()=>{setFailure("");setActing(row.id);setMetrics(null);try{setMetrics(await call("metrics",{agent:row.id}));}catch(e){setFailure(e.message);}}}>Histórico</button>}
   </li>)}</ul>
  </>}
  {metrics&&<div aria-label="Resultado dos indicadores">
   {acting&&<h4>{byAgent(acting)}</h4>}
   <p>Em andamento: {metrics.active} · Espera média: {metrics.waiting_seconds==null?"—":Math.round(metrics.waiting_seconds)+" s"} · Primeira resposta: {metrics.first_response_seconds==null?"—":Math.round(metrics.first_response_seconds)+" s"} · Duração média: {metrics.duration_seconds==null?"—":Math.round(metrics.duration_seconds)+" s"}</p>
   <table><thead><tr><th>Equipe</th><th>Atendente</th><th>Operação</th><th>Total</th></tr></thead><tbody>{metrics.volume.map((v,i)=><tr key={i}><td>{byTeam(v.team_id)}</td><td>{byAgent(v.agent)}</td><td>{({queue_human:"Recebidos",assume:"Assumidos",auto_assign:"Distribuídos",close:"Concluídos",transfer:"Transferidos",accepted:"Mensagens enviadas"})[v.action]||v.action}</td><td>{v.n}</td></tr>)}</tbody></table>
  </div>}
  {edit&&<form onSubmit={save} className={styles.teamFields} aria-label="Editar configuração operacional">
   {tabCmd==="team"&&<label>Nome<input required maxLength={100} value={edit.name} onChange={e=>setEdit({...edit,name:e.target.value})}/></label>}
   {tabCmd!=="policy"&&<label><input type="checkbox" checked={config.active!==false} onChange={e=>field("active",e.target.checked)}/> Ativo</label>}
   {tabCmd==="team"&&<><label>Descrição<input value={config.description||""} onChange={e=>field("description",e.target.value)}/></label>
    <label>Supervisor<select value={config.supervisor||""} onChange={e=>field("supervisor",e.target.value)}><option value="">Sem supervisor</option>{agents.filter(a=>a.role==="admin"||a.role==="supervisor").map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label></>}
   {tabCmd==="agent"?<>
    <label>Equipes<select multiple value={config.teams||[]} onChange={e=>field("teams",Array.from(e.target.selectedOptions,o=>o.value))}>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
    {Object.entries({assume:"Assumir",reopen:"Reabrir",transfer:"Transferir",send:"Enviar",close:"Encerrar",pause:"Pausar",resume:"Retomar"}).map(([key,label])=><label key={key}><input type="checkbox" checked={config[key]!==false} onChange={e=>field(key,e.target.checked)}/> {label}</label>)}
   </>:<><label>Método<select value={config.method||"manual"} onChange={e=>field("method",e.target.value)}>{Object.entries(methods).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
    <label>Mensagem de encaminhamento<textarea value={config.handoff||""} maxLength={1024} onChange={e=>field("handoff",e.target.value)}/></label>
    <label>Mensagem fora do horário<textarea value={config.after_hours||""} maxLength={1024} onChange={e=>field("after_hours",e.target.value)}/></label>
    <label>Mensagem de indisponibilidade<textarea value={config.unavailable||""} maxLength={1024} onChange={e=>field("unavailable",e.target.value)}/></label></>}
   <label>Capacidade<input type="number" min={1} max={10000} value={config.capacity??(tabCmd==="agent"?5:"")} onChange={e=>{const value=e.target.value;setEdit(row=>{const settings={...row.settings};if(value)settings.capacity=Number(value);else delete settings.capacity;return {...row,settings};});}}/></label>
   <label>Fuso horário<input value={config.timezone||"America/Sao_Paulo"} onChange={e=>field("timezone",e.target.value)}/></label>
   <fieldset><legend>Horários de funcionamento</legend>
    <label><input type="checkbox" checked={Array.isArray(config.hours)} onChange={e=>setEdit(row=>{
     const settings={...row.settings};if(e.target.checked)settings.hours=[{day:1,start:"08:00",end:"18:00"}];else delete settings.hours;return {...row,settings};
    })}/> Limitar por dias e faixas de horário</label>
    {Array.isArray(config.hours)&&<>
     {config.hours.map((row,i)=><div key={i} className={styles.teamFields}>
      <label>Dia<select value={row.day} onChange={e=>changeRow("hours",i,{day:Number(e.target.value)})}>{days.map((day,index)=><option key={day} value={index+1}>{day}</option>)}</select></label>
      <label>Início<input type="time" required value={row.start} onChange={e=>changeRow("hours",i,{start:e.target.value})}/></label>
      <label>Fim<input type="time" required value={row.end} onChange={e=>changeRow("hours",i,{end:e.target.value})}/></label>
      <button type="button" onClick={()=>field("hours",config.hours.filter((_,index)=>i!==index))}>Remover faixa</button>
     </div>)}
     <button type="button" onClick={()=>field("hours",[...config.hours,{day:1,start:"08:00",end:"12:00"}])}>Adicionar faixa</button>
    </>}
   </fieldset>
   <fieldset><legend>Feriados e exceções</legend>
    <label>Data<input type="date" value={exceptionDate} onChange={e=>setExceptionDate(e.target.value)}/></label>
    <button type="button" disabled={!exceptionDate} onClick={()=>field("exceptions",{...config.exceptions,[exceptionDate]:false})}>Adicionar exceção</button>
    {Object.entries(config.exceptions||{}).sort().map(([date,ranges])=><div key={date}>
     <strong>{date.split("-").reverse().join("/")}</strong>{" "}
     <button type="button" onClick={()=>field("exceptions",{...config.exceptions,[date]:ranges===false?[{start:"08:00",end:"12:00"}]:false})}>{ranges===false?"Fechado · Definir horário excepcional":"Fechar nesta data"}</button>
     {Array.isArray(ranges)&&<>{ranges.map((row,i)=><div key={i} className={styles.teamFields}>
      {["start","end"].map(key=><label key={key}>{key==="start"?"Início":"Fim"}<input type="time" required value={row[key]} onChange={e=>field("exceptions",{...config.exceptions,[date]:ranges.map((item,index)=>index===i?{...item,[key]:e.target.value}:item)})}/></label>)}
      <button type="button" onClick={()=>field("exceptions",{...config.exceptions,[date]:ranges.filter((_,index)=>i!==index)})}>Remover faixa</button>
     </div>)}<button type="button" onClick={()=>field("exceptions",{...config.exceptions,[date]:[...ranges,{start:"08:00",end:"12:00"}]})}>Adicionar faixa</button></>}
     <button type="button" onClick={()=>{const next={...config.exceptions};delete next[date];field("exceptions",next);}}>Remover exceção</button>
    </div>)}
   </fieldset>
   {tabCmd==="policy"&&<fieldset><legend>Regras de encaminhamento por prioridade</legend>
    {(config.rules||[]).map((row,i)=><div key={i} className={styles.teamFields}>
     <label>Campo<select value={row.field} onChange={e=>changeRow("rules",i,{field:e.target.value})}><option value="subject">Assunto (texto exato)</option><option value="intent">Intenção (texto normalizado)</option><option value="option">ID da opção de menu</option></select></label>
     <label>Valor<input required maxLength={200} value={row.value} onChange={e=>changeRow("rules",i,{value:e.target.value})}/></label>
     <label>Equipe<select required value={row.team} onChange={e=>changeRow("rules",i,{team:e.target.value})}><option value="">Selecione</option>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
     <button type="button" onClick={()=>field("rules",config.rules.filter((_,index)=>i!==index))}>Remover regra</button>
    </div>)}
    <button type="button" disabled={!teams.length} onClick={()=>field("rules",[...(config.rules||[]),{field:"subject",value:"",team:""}])}>Adicionar regra</button>
   </fieldset>}
   <button disabled={busy}>Salvar</button><button type="button" onClick={()=>setEdit(null)}>Cancelar</button>
  </form>}
 </section>;
}
