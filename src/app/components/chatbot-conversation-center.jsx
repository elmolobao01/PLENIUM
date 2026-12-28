"use client";
import ChatbotTeamWorkspace,{useChatbotTeams,availabilityLabels} from "./chatbot-team-workspace";

import AutomationStatus from "./automation-status";
import {useEffect,useRef,useState} from "react";
import {displayPhone,whatsappPreview,whatsappSegments} from "./whatsapp-presentation.mjs";
import styles from "./chatbot-conversation-center.module.css";

const empty = [];
const kinds = {image:"Imagem",audio:"Áudio",video:"Vídeo",document:"Documento",sticker:"Figurinha",location:"Localização"};
const statuses = {sent:"Enviada",delivered:"Entregue",read:"Lida",failed:"Falha no envio"};
const keyFor = item => JSON.stringify([item.channel,item.contact]);
const date = value => new Date(value).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"});
const snippet = item => item.body || kinds[item.kind] || (item.kind==="unsupported"?"Mensagem de tipo não suportado":"Conteúdo não recebido");

async function load(endpoint, params, signal) {
 const response = await fetch(endpoint+"?"+new URLSearchParams({view:"center",...params}),{cache:"no-store",signal});
 const data = await response.json();
 if(!response.ok)throw Object.assign(Error(data.message || "Não foi possível consultar as conversas."),{status:response.status});
 return data;
}

function FormattedMessage({text}){
 return whatsappSegments(text).map(({kind,text},index)=>{
  if(kind==="text")return text;
  const Tag=kind;
  return <Tag key={index}>{text}</Tag>;
 });
}

function MessageMedia({url,kind}){
 const [state,setState]=useState({loading:false,src:'',error:''});
 const pending=useRef(null),objectUrl=useRef('');
 useEffect(()=>()=>{pending.current?.abort();if(objectUrl.current)URL.revokeObjectURL(objectUrl.current);},[]);
 async function show(){
  if(pending.current||state.src)return;
  const controller=new AbortController();
  pending.current=controller;setState({loading:true,src:'',error:''});
  try{
   const response=await fetch(url,{cache:'no-store',signal:controller.signal});
   if(!response.ok){
    const detail=await response.json().catch(()=>null);
    throw Error(detail?.message||'Não foi possível carregar a mídia.');
   }
   const blob=await response.blob();
   if(controller.signal.aborted)return;
   objectUrl.current=URL.createObjectURL(blob);
   setState({loading:false,src:objectUrl.current,error:''});
  }catch(error){
   if(!controller.signal.aborted)setState({loading:false,src:'',error:error.message||'Falha ao carregar a mídia.'});
  }finally{pending.current=null;}
 }
 return <div>
  {!state.src&&<button type="button" onClick={show} disabled={state.loading}>{state.loading?'Carregando…':`Carregar ${kinds[kind].toLowerCase()}`}</button>}
  {state.error&&<p role="alert">{state.error}</p>}
  {state.src&&kind==='image'&&<img className={styles.previewMedia} src={state.src} alt="Imagem enviada na conversa"/>}
  {state.src&&kind==='audio'&&<audio className={styles.previewMedia} src={state.src} controls preload="none"/>}
  {state.src&&kind==='document'&&<a href={state.src} download="documento.pdf">Baixar documento</a>}
 </div>;
}

export default function ConversationCenter({booking,verifyBooking,compact=false,operationalOnly=false,endpoint,organizationId,initialFilter="",queueOnly=false,organizationSelector,diagnostics}) {
 const [input,setInput]=useState("");
 const [search,setSearch]=useState("");
 const [offset,setOffset]=useState(0);
 const [selection,setSelection]=useState(booking?.selection||null);
 const [threads,setThreads]=useState(empty);
 const [wallet,setWallet]=useState(null);
 const [counts,setCounts]=useState(null);
 const [messages,setMessages]=useState(empty);
 const [older,setOlder]=useState(empty);
 const [thread,setThread]=useState(null);
 const [agents,setAgents]=useState(empty);
 const [events,setEvents]=useState(empty);
 const [target,setTarget]=useState("");
 const workspace=useRef(null);
 const teamTools=useChatbotTeams(endpoint,organizationId,true,workspace);
 const {teams,agents:roster,role,actor}=teamTools.directory;
 const me=roster.find(a=>a.id===actor);
 const allowed=action=>me?.settings?.active!==false&&me?.settings?.[action]!==false;
 const [showFilters,setShowFilters]=useState(false);
 const [tab,setTab]=useState("");
 const [teamFilter,setTeamFilter]=useState("");
 const [agentFilter,setAgentFilter]=useState("");
 const [destination,setDestination]=useState("");
 const [reason,setReason]=useState("");
 const [notes,setNotes]=useState("");
 const [availabilityError,setAvailabilityError]=useState("");
 const person=(id,label)=>{
  const known=roster.find(a=>a.id===id||a.id===label);
  if(known)return known.name;
  if(/^Atendente · [a-f0-9]{8}$/i.test(label)){
   const matches=roster.filter(a=>a.id.startsWith(label.slice(-8)));
   return matches.length===1?matches[0].name:"Nome pendente";
  }
  return label==="Usuário PLENIUM"?"Nome pendente":label;
 };
 const teamName=id=>teams.find(t=>t.id===id)?.name;

 const [busyAction,setBusyAction]=useState(false);
 const [actionError,setActionError]=useState("");
 const [draft,setDraft]=useState(booking?.text||"");
 const [file,setFile]=useState(null);
 const [requestId,setRequestId]=useState("");
 const fileInput=useRef(null);
 const releaseId=useRef(null);
 const actionInFlight=useRef(false);
 const followLatest=useRef(true);
 const [pending,setPending]=useState(0);
 const owner=()=>workspace.current?.ownerDocument||document;
 const seen=useRef("");
 const [moreOlder,setMoreOlder]=useState(true);
 const [loadingOlder,setLoadingOlder]=useState(false);
 const [filter,setFilter]=useState(queueOnly?"waiting":initialFilter);
 const [listError,setListError]=useState("");
 const [historyError,setHistoryError]=useState("");
 const [reload,setReload]=useState(0);
 const history=useRef(null);

 useEffect(()=>{
  const element=workspace.current;
  if(!element)return;
  function measure(){
   const top=element.getBoundingClientRect().top+window.scrollY;
   element.style.setProperty("--workspace-top",`${Math.ceil(top)}px`);
  }
  const observer=new ResizeObserver(measure);
  const container=element.parentElement;
  for(const child of container.children)if(child!==element)observer.observe(child);
  for(let parent=container.parentElement;parent&&parent!==document.body;parent=parent.parentElement){
   for(const sibling of parent.children)if(!sibling.contains(element))observer.observe(sibling);
  }
  const mutations=new MutationObserver(()=>{
   for(const child of container.children)if(child!==element)observer.observe(child);
   measure();
  });
  mutations.observe(container,{childList:true});
  window.addEventListener("resize",measure);
  measure();
  return ()=>{observer.disconnect();mutations.disconnect();window.removeEventListener("resize",measure);};
 },[]);
 const previousPage=useRef(null);
 const firstLoad=useRef(true);
 const scope=organizationId?{organization_id:organizationId}:{};
 useEffect(()=>{
  const id=setTimeout(()=>{setSearch(input.trim());setOffset(0);},300);
  return()=>clearTimeout(id);
 },[input]);
 useEffect(()=>{
  if(booking)return;
  const controller=new AbortController();
  let busy=false;
  async function refresh(){
   if(busy||owner().hidden)return;
   busy=true;
   try{
    const data=await load(endpoint,{...(organizationId?{organization_id:organizationId}:{}),search,offset,filter,team:teamFilter,agent:agentFilter},controller.signal);
    if(!controller.signal.aborted){setThreads(data.threads||empty);setWallet(data.wallet||null);setCounts(data.counts||null);setListError("");}
   }catch(e){if(!controller.signal.aborted){setListError(e.message);setThreads(rows=>rows.map(t=>({...t,automation:null})));}}
   finally{busy=false;}
  }
  refresh();
  const timer=setInterval(refresh,30000);
  const doc=owner();
  doc.addEventListener("visibilitychange",refresh);
  window.addEventListener("plenium:inbox-update",refresh);
  return()=>{controller.abort();clearInterval(timer);doc.removeEventListener("visibilitychange",refresh);window.removeEventListener("plenium:inbox-update",refresh);};
 },[endpoint,organizationId,search,offset,filter,teamFilter,agentFilter,reload]);
 useEffect(()=>{
  if(!operationalOnly)return;
  const sync=({detail})=>{
   if(!detail)return;
   setThreads(rows=>rows.map(row=>row.channel===detail.channel&&row.contact===detail.contact&&row.sent_at<=detail.before?{...row,unseen:0}:row));
  };
  window.addEventListener("plenium:inbox-read",sync);
  return()=>window.removeEventListener("plenium:inbox-read",sync);
 },[operationalOnly]);
 const channel=selection?.channel;
 const contact=selection?.contact;
 useEffect(()=>{
  if(!channel||!contact)return;
  const controller=new AbortController();
  previousPage.current=controller;
  let busy=false;
  async function refresh(){
   if(busy||owner().hidden)return;
   busy=true;
   try{
    const data=await load(endpoint,{...(organizationId?{organization_id:organizationId}:{}),channel,contact},controller.signal);
    if(controller.signal.aborted)return;
    setMessages(data.messages||empty);
    setThread(data.thread||null);
    setAgents(data.agents||empty);
    setEvents(data.events||empty);
    if(!followLatest.current){
     const rows=data.messages||[];
     const at=rows.findIndex(m=>m.meta_id===seen.current);
     setPending(rows.slice(0,at<0?rows.length:at).filter(m=>m.direction==="inbound").length);
    }
    setHistoryError("");
   }catch(e){if(!controller.signal.aborted){if(e.status===403){setMessages(empty);setOlder(empty);setThread(null);setEvents(empty);setAgents(empty);}setThread(t=>t?{...t,automation:null}:t);setHistoryError(e.message);}}
   finally{busy=false;}
  }
  refresh();
  const timer=setInterval(refresh,30000);
  const doc=owner();
  doc.addEventListener("visibilitychange",refresh);
  window.addEventListener("plenium:inbox-update",refresh);
  return()=>{controller.abort();clearInterval(timer);doc.removeEventListener("visibilitychange",refresh);window.removeEventListener("plenium:inbox-update",refresh);};
 },[endpoint,organizationId,channel,contact,reload]);
 useEffect(()=>{
  if((firstLoad.current||followLatest.current)&&messages.length&&history.current){
   history.current.scrollTop=history.current.scrollHeight;firstLoad.current=false;
  }
 },[messages]);
 useEffect(()=>{
  const pane=history.current, latest=messages[0];
  if(!pane||!latest||tab||!contact||seen.current===latest.meta_id)return;
  const doc=pane.ownerDocument,controller=new AbortController();
  const last=pane.querySelector("article:last-of-type");
  if(!last)return;
  let busy=false;
  async function read(){
   if(busy||doc.hidden||!followLatest.current||seen.current===latest.meta_id||controller.signal.aborted)return;
   const bottom=last.getBoundingClientRect().bottom;
   if(bottom>Math.min(doc.documentElement.clientHeight,pane.getBoundingClientRect().bottom)+1||bottom<=0)return;
   busy=true;
   try{
    const r=await post({action:"seen",channel,contact,before:latest.sent_at,meta_id:latest.meta_id},controller.signal);
    if(!r.ok||controller.signal.aborted)return;
    seen.current=latest.meta_id;
    setPending(0);
    setThreads(rows=>rows.map(row=>row.channel===channel&&row.contact===contact&&row.sent_at<=latest.sent_at?{...row,unseen:0}:row));
    if(operationalOnly)window.dispatchEvent(new CustomEvent("plenium:inbox-read",{detail:{channel,contact,before:latest.sent_at}}));
   }catch{}finally{busy=false;}
  }
  const observer=new IntersectionObserver(read);
  observer.observe(last);
  pane.addEventListener("scroll",read);
  doc.addEventListener("visibilitychange",read);
  doc.addEventListener("scroll",read,true);
  read();
  return()=>{controller.abort();observer.disconnect();pane.removeEventListener("scroll",read);doc.removeEventListener("visibilitychange",read);doc.removeEventListener("scroll",read,true);};
 },[messages,channel,contact,tab,operationalOnly]);
 useEffect(()=>{
  const pane=history.current;
  if(!pane)return;
  const resize=new ResizeObserver(()=>{if(followLatest.current)pane.scrollTop=pane.scrollHeight;});
  resize.observe(pane);
  pane.querySelectorAll('article').forEach(el=>resize.observe(el));
  return()=>resize.disconnect();
 },[messages,tab]);
 const unique = Array.from(new Map([...older,...messages.slice(0,30)].map(item=>[item.meta_id,item])).values())
   .sort((a,b)=>a.sent_at.localeCompare(b.sent_at)||a.meta_id.localeCompare(b.meta_id));
 async function loadOlder(){
  const first=unique[0];
  const signal=previousPage.current?.signal;
  if(!first||!signal)return;
  setLoadingOlder(true);
  try{
   const data=await load(endpoint,{...scope,channel,contact,before:first.sent_at,before_id:first.meta_id},signal);
   if(!signal.aborted){setOlder(previous=>[...previous,...data.messages.slice(0,30)]);setMoreOlder(data.messages.length>30);}
  }catch(e){if(!signal.aborted)setHistoryError(e.message);}
  finally{if(!signal.aborted)setLoadingOlder(false);}
 }
 function post(values,signal){
  const form=new FormData();
  for(const [key,value] of Object.entries(values))if(value!=null)form.set(key,value);
  return fetch(endpoint+"?"+new URLSearchParams(scope),{method:"POST",body:form,cache:"no-store",signal});
 }
 function open(item){
  if(busyAction)return;
  if(!selection||keyFor(selection)!==keyFor(item)){
   setMessages(empty);setOlder(empty);setMoreOlder(true);setHistoryError("");setLoadingOlder(false);
   setThread(null);setEvents(empty);setTarget("");setDestination("");setReason("");setNotes("");setActionError("");setDraft("");setFile(null);setRequestId("");
   if(fileInput.current)fileInput.current.value="";
   setPending(0);seen.current="";firstLoad.current=true;followLatest.current=true;
  }
  setShowFilters(false);setSelection(item);
 }
 async function act(action){
  if(actionInFlight.current||!selection||thread?.busy||!allowed(action))return;
  if(action==="send"&&(!thread?.mine||thread.mode!=="human"||(!draft.trim()&&!file)))return;
  actionInFlight.current=true;
  setBusyAction(true);setActionError("");
  const sendId=action==="send"?(requestId||crypto.randomUUID()):null;
  if(sendId)setRequestId(sendId);
  const key=[organizationId,action,channel,contact].join('/');
  if(!['resume','close'].includes(action))releaseId.current=null;
  else if(releaseId.current?.key!==key)releaseId.current={key,id:crypto.randomUUID()};
  try{
   if(action==="assume"||action==="reopen"){
    try{await teamTools.call("presence",{});}
    catch{throw Error("Não foi possível atualizar sua presença. Confira a conexão e tente novamente.");}
   }
   if(booking&&action==="send"){
    if(messages.some(m=>m.direction!=="inbound"&&m.status!=="failed"&&m.body?.trim()===draft.trim())&&!window.confirm("Este texto já aparece no histórico recente. Deseja enviá-lo novamente?"))return;
    await verifyBooking(channel,contact);
   }
   const response=await post({action,channel,contact,target,team:destination,reason,notes,text:draft,attachment:file,request_id:sendId||releaseId.current?.id});
   const result=await response.json();
   if(response.status<500)releaseId.current=null;
   if(!response.ok)throw Error(result.message||"Não foi possível concluir a ação.");
   window.dispatchEvent(new Event("plenium:chatbot-queue"));
   if(action==="assume"&&filter==="waiting"){if(!queueOnly)setFilter("human");setOffset(0);}
   if(action==="transfer"){setTarget("");setDestination("");setReason("");setNotes("");}
   if(operationalOnly)window.dispatchEvent(new Event("plenium:inbox-update"));
   if(action==="send"){
    followLatest.current=true;setPending(0);
    setDraft("");setFile(null);setRequestId("");
    if(fileInput.current)fileInput.current.value="";
   }
  }catch(error){setActionError(error.message||"Não foi possível confirmar a ação.");}
  finally{actionInFlight.current=false;setBusyAction(false);setReload(n=>n+1);}
 }
 const modeLabel=t=>(t?.mode==="closed"?"Encerrado · ":"")+(t?.automation?.label||"Estado não confirmado");
 const auditLabel=action=>({queue_human:"Solicitou atendimento",auto_assign:"Distribuição automática",assume:"Assumiu",reopen:"Reabriu",transfer:"Transferiu",close:"Encerrou",pause:"Pausou",resume:"Retomou",send:"Reservou envio",accepted:"Envio aceito",rejected:"Envio rejeitado",uncertain:"Envio incerto"}[action]||action);
 return <section className={styles.center} data-compact={compact||undefined} data-selected={!!selection} aria-label="Central de conversas">
  {compact&&!booking&&<div className={styles.controls}>
    {selection&&<button disabled={busyAction} onClick={()=>setSelection(null)}>← Conversas</button>}
    <button aria-expanded={showFilters} onClick={()=>setShowFilters(!showFilters)}>Busca e filtros</button>
    <button onClick={()=>setReload(n=>n+1)}>Atualizar</button>
  </div>}
  <div className={styles.filters} style={compact&&!showFilters?{display:"none"}:undefined}>
   {organizationSelector}
   {!compact&&role&&!queueOnly&&<nav aria-label="Gestão de atendimento" className={styles.controls}>
    {["Conversas","Minha equipe",...(!operationalOnly&&role==="admin"?["Direcionamento","Configurações"]:[]),...(role!=="agent"?["Desempenho"]:[])].map(name=><button type="button" key={name} aria-pressed={(tab||"Conversas")===name} onClick={()=>setTab(name==="Conversas"?"":name)}>{name}</button>)}
   </nav>}
   {me?.settings&&<label>Disponibilidade<select value={me.settings.availability||"offline"} onChange={async e=>{
    setAvailabilityError("");try{await teamTools.call("presence",{availability:e.target.value});await teamTools.refresh();}catch(err){setAvailabilityError(err.message);}
   }}>{Object.entries(availabilityLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>}
   {me?.settings&&<span>{me.active_count}/{me.settings.capacity||5} ativos · {me.present?"Presente":"Sem presença recente"}</span>}
   {availabilityError&&<span role="alert">{availabilityError}</span>}

   {!tab&&<>
   <label>Pesquisar contato ou mensagem<input type="search" value={input} maxLength={120} onChange={e=>setInput(e.target.value)}/></label>
   {queueOnly?<strong>Aguardando atendimento</strong>:<label>Situação<select aria-label="Situação" value={filter} onChange={e=>{setFilter(e.target.value);setOffset(0);}}>
    <option value="">Todas</option><option value="unseen">Não vistas</option><option value="waiting">Aguardando atendimento</option><option value="paused">Pausadas</option><option value="mine">Meus atendimentos</option><option value="automatic">Automatizadas</option><option value="human">Atendimento humano</option><option value="closed">Encerradas</option>
   </select></label>}
   {teams.length>0&&<label>Equipe<select aria-label="Equipe" value={teamFilter} onChange={e=>{setTeamFilter(e.target.value);setOffset(0);}}><option value="">Todas</option><option value="00000000-0000-0000-0000-000000000000">Fila geral</option>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
   {roster.length>0&&<label>Atendente<select aria-label="Atendente" value={agentFilter} onChange={e=>{setAgentFilter(e.target.value);setOffset(0);}}><option value="">Todos</option>{roster.map(a=><option key={a.id} value={a.id}>{roster.find(x=>x.id===a.id)?.name||a.name}</option>)}</select></label>}
   <button type="button" onClick={()=>setReload(n=>n+1)}>Atualizar</button></>}
  </div>
  {tab&&role&&<ChatbotTeamWorkspace key={teamTools.scope+tab} tab={tab} readOnly={operationalOnly} tools={teamTools}/>}
  {diagnostics}
  <div className={styles.indicators} role="status">
   {organizationId&&wallet&&<><span>Franquia <b>{wallet.included} / {wallet.allowance}</b></span><span>Créditos adicionais <b>{wallet.extra}</b></span></>}
   {counts&&<><span>Aguardando <b>{counts.waiting}</b></span><span>Em atendimento humano <b>{counts.active}</b></span></>}
   <span>Não vistas nesta página <b>{threads.slice(0,30).reduce((total,item)=>total+Number(item.unseen||0),0)}</b></span>
  </div>
  {listError&&<p role="alert">{listError}</p>}
  <div className={styles.workspace} ref={workspace} style={tab?{display:"none"}:undefined}>
   <aside aria-label="Conversas">
    {threads.slice(0,30).map(item=><button className={styles.thread}
     data-mode={item.mode==="automatic"&&item.automation?.code!=="available"?"paused":item.mode} key={keyFor(item)} type="button" aria-pressed={selection&&keyFor(selection)===keyFor(item)} onClick={()=>open(item)}>
     <strong>{item.name||displayPhone(item.contact)}</strong><small>{displayPhone(item.contact)} · {date(item.sent_at)}</small>
     <span>{whatsappPreview(snippet(item))}</span><small>{modeLabel(item)}{item.owner?` · ${person(item.owner_id,item.owner)}`:""}{teamName(item.team_id)?` · ${teamName(item.team_id)}`:""}{item.unseen>0&&<b className={styles.badge} aria-label={`${item.unseen} não vistas`}>{item.unseen}</b>}</small>
    </button>)}
    {!threads.length&&!listError&&<p>{queueOnly?"Nenhum contato aguardando atendimento.":"Nenhuma conversa encontrada."}</p>}
    {offset>0&&<button type="button" onClick={()=>setOffset(n=>n-30)}>Página anterior</button>}
    {threads.length>30&&<button type="button" onClick={()=>setOffset(n=>n+30)}>Próxima página</button>}
   </aside>
   <div className={styles.detail}>
    {selection?<><header className={styles.contactHeader}><h4>{selection.name||displayPhone(selection.contact)}</h4>
     <p>{displayPhone(selection.contact)} · {modeLabel(thread)}
      {thread?.owner?` · Atendente: ${person(thread.owner_id,thread.owner)}`:""}{teamName(thread?.team_id)?` · ${teamName(thread.team_id)}`:""}</p>
     {thread?.automation&&thread.automation.code!=="available"&&<AutomationStatus state={thread.automation} compact/>}
     <div className={styles.controls}>
      {thread?.mode&&thread.mode!=="human"&&allowed(thread.mode==="closed"?"reopen":"assume")&&<button disabled={busyAction||thread?.busy} onClick={()=>act(thread?.mode==="closed"?"reopen":"assume")}>{thread?.mode==="closed"?"Reabrir":"Assumir"}</button>}
      {(thread?.mine||thread?.can_manage)&&<>
       {!thread?.paused&&thread?.automation?.code==="available"&&allowed("pause")&&<button disabled={busyAction||thread?.busy} onClick={()=>act("pause")}>Pausar chatbot</button>}
       {(thread?.paused||thread?.automation?.code==="recent")&&!["human","waiting"].includes(thread.mode)&&allowed("resume")&&<button disabled={busyAction||thread?.busy} onClick={()=>act("resume")}>Retomar chatbot</button>}
       {["human","waiting"].includes(thread?.mode)&&allowed("close")&&<button disabled={busyAction||thread?.busy} onClick={()=>act("close")}>Encerrar e retomar chatbot</button>}
       {["human","waiting"].includes(thread?.mode)&&allowed("transfer")&&<details><summary>Transferir atendimento</summary>
        <label>Equipe de destino<select value={destination} onChange={e=>{setDestination(e.target.value);setTarget("");}}><option value="">Equipe atual</option><option value="00000000-0000-0000-0000-000000000000">Fila geral</option>{teams.filter(t=>t.settings.active!==false).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        {(()=>{const choices=(destination?roster.filter(a=>a.settings?.active!==false&&a.settings?.assume!==false&&(destination==="00000000-0000-0000-0000-000000000000"||a.settings?.teams?.includes(destination))):agents).filter(a=>a.id!==actor);
         return choices.length?<label>Atendente<select value={target} onChange={e=>setTarget(e.target.value)}><option value="">Fila da equipe</option>{choices.map(a=><option key={a.id} value={a.id}>{roster.find(x=>x.id===a.id)?.name||a.name}</option>)}</select></label>:<p>Nenhum atendente elegível. Selecione uma equipe para encaminhar à fila.</p>;
        })()}
        <label>Motivo<input value={reason} maxLength={250} onChange={e=>setReason(e.target.value)}/></label>
        <label>Observação interna<textarea rows={2} maxLength={1000} value={notes} onChange={e=>setNotes(e.target.value)}/></label>
        <button disabled={(!target&&!destination)||!reason.trim()||busyAction||thread?.busy} onClick={()=>act("transfer")}>Transferir</button>
       </details>}
      </>}
     </div>
     {events.length>0&&<details><summary>Intervenções no atendimento</summary><ul>{events.map(event=>
      <li key={event.id}>{date(event.occurred_at)} · {auditLabel(event.action)} · {person(event.actor,event.name)}{event.target?` → ${roster.find(a=>a.id===event.target)?.name||"Atendente"}`:""}{event.details?.reason?` · ${event.details.reason}`:""}{event.details?.notes?` · ${event.details.notes}`:""}</li>)}</ul></details>}
    </header><div className={styles.history} ref={history} onScroll={e=>{
     const pane=e.currentTarget;
     followLatest.current=pane.scrollHeight-pane.clientHeight-pane.scrollTop<64;
    }} aria-label="Histórico da conversa">
     {historyError&&<p role="alert">{historyError}</p>}
     {(older.length?moreOlder:messages.length>30)&&<button type="button" onClick={loadOlder} disabled={loadingOlder}>Carregar mensagens anteriores</button>}
     {unique.map(item=><article key={item.meta_id} className={item.direction==="inbound"?styles.inbound:item.human?styles.outbound:styles.automatic}>
      <small>{date(item.sent_at)} · {item.human?person(item.human_actor,item.agent_name||"Atendente"):item.direction==="automatic"?"Resposta automática":item.direction==="echo"?"Enviada pelo WhatsApp conectado":"Recebida"}</small>
      <p><FormattedMessage text={item.body_missing?"Conteúdo automático não registrado no histórico":snippet(item)}/></p>
      {item.processing&&<details><summary>{[item.processing.route,item.processing.stage].filter(Boolean).join(" · ")}</summary><small>{date(item.processing.changed)} · {item.processing.detail}</small></details>}
      {item.menu?.action?.sections?.length>0&&<details><summary>{item.menu.action.button||"Opções do menu enviado"}</summary>
       {item.menu.action.sections.map((section,index)=><div key={index}><strong>{section.title}</strong><ul>
        {(section.rows||[]).map(row=><li key={row.id}>{row.title}{row.description?` · ${row.description}`:""}</li>)}
       </ul></div>)}
      </details>}
      {["image","audio","document"].includes(item.kind)&&<MessageMedia key={JSON.stringify([channel,contact,item.meta_id])} kind={item.kind}
       url={endpoint+"?"+new URLSearchParams({...scope,view:"media",channel,contact,message:item.meta_id})}/>}
      {item.status&&<small>{statuses[item.status]}</small>}
     </article>)}
     </div>
     {pending>0&&<button className={styles.jump} onClick={()=>{followLatest.current=true;history.current.scrollTop=history.current.scrollHeight;}}>↓ Novas mensagens ({pending})</button>}
     {actionError&&<p role="alert" className={styles.notice}>{actionError}</p>}
     {thread?.busy&&<p role="status" className={styles.notice}>Envio em andamento ou aguardando conciliação.</p>}
     {thread?.mine&&thread?.mode==="human"&&allowed("send")&&<form className={styles.composer} onSubmit={event=>{event.preventDefault();act("send");}}>
      <textarea rows={Math.min(6,Math.max(booking?3:1,draft.split("\n").length))} aria-label="Mensagem" onKeyDown={e=>{
       if(!booking&&e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing&&window.matchMedia("(pointer: fine)").matches){e.preventDefault();if(!busyAction&&!thread.busy&&(draft.trim()||file))e.currentTarget.form.requestSubmit();}
      }} value={draft} maxLength={file?1024:4096} placeholder="Digite uma mensagem"
       onChange={event=>{setDraft(event.target.value);setRequestId("");}} disabled={busyAction}/>
      <label className={styles.attach} title="Anexar arquivo"><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.4 11.6l-8.8 8.8a5 5 0 01-7.1-7.1l9.2-9.2a3.5 3.5 0 015 5l-9.2 9.2a2 2 0 01-2.8-2.8l8.4-8.4"/></svg><input aria-label="Anexar arquivo" ref={fileInput} type="file" accept="image/jpeg,image/png,application/pdf,audio/mpeg,audio/aac,audio/mp4,audio/ogg"
       disabled={busyAction} onChange={event=>{setFile(event.target.files?.[0]||null);setRequestId("");}}/></label>
      {file&&<span className={styles.attachment}>{file.name} <button type="button" disabled={busyAction} aria-label="Remover anexo" onClick={()=>{setFile(null);setRequestId("");if(fileInput.current)fileInput.current.value="";}}>×</button></span>}
      <button aria-label="Enviar" disabled={busyAction||thread.busy||(!draft.trim()&&!file)}>{busyAction?"Enviando…":booking?"Enviar":<span aria-hidden="true">➤</span>}</button>
     </form>}
    </>:<p className={styles.notice}>Selecione uma conversa para consultar o histórico.</p>}
   </div>
  </div>
 </section>;
}
