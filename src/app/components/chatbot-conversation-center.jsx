"use client";

import {useEffect,useRef,useState} from "react";
import styles from "./chatbot-conversation-center.module.css";

const empty = [];
const kinds = {image:"Imagem",audio:"Áudio",video:"Vídeo",document:"Documento",sticker:"Figurinha",location:"Localização"};
const statuses = {sent:"Enviada",delivered:"Entregue",read:"Lida",failed:"Falha no envio"};
const keyFor = item => JSON.stringify([item.channel,item.contact]);
const date = value => new Date(value).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"});
const snippet = item => item.body || kinds[item.kind] || "Conteúdo indisponível";

async function load(endpoint, params, signal) {
 const response = await fetch(endpoint+"?"+new URLSearchParams({view:"center",...params}),{cache:"no-store",signal});
 const data = await response.json();
 if(!response.ok)throw Error(data.message || "Não foi possível consultar as conversas.");
 return data;
}

export default function ConversationCenter({endpoint,organizationId}) {
 const [input,setInput]=useState("");
 const [search,setSearch]=useState("");
 const [offset,setOffset]=useState(0);
 const [selection,setSelection]=useState(null);
 const [threads,setThreads]=useState(empty);
 const [messages,setMessages]=useState(empty);
 const [older,setOlder]=useState(empty);
 const [read,setRead]=useState({});
 const [moreOlder,setMoreOlder]=useState(true);
 const [loadingOlder,setLoadingOlder]=useState(false);
 const [filter,setFilter]=useState(false);
 const [listError,setListError]=useState("");
 const [historyError,setHistoryError]=useState("");
 const [reload,setReload]=useState(0);
 const history=useRef(null);
 const previousPage=useRef(null);
 const firstLoad=useRef(true);
 const scope=organizationId?{organization_id:organizationId}:{};
 useEffect(()=>{
  const id=setTimeout(()=>{setSearch(input.trim());setOffset(0);},300);
  return()=>clearTimeout(id);
 },[input]);
 useEffect(()=>{
  const controller=new AbortController();
  let busy=false;
  async function refresh(){
   if(busy||document.hidden)return;
   busy=true;
   try{
    const data=await load(endpoint,{...(organizationId?{organization_id:organizationId}:{}),search,offset},controller.signal);
    if(!controller.signal.aborted){setThreads(data.threads||empty);setListError("");}
   }catch(e){if(!controller.signal.aborted){setThreads(empty);setListError(e.message);}}
   finally{busy=false;}
  }
  refresh();
  const timer=setInterval(refresh,30000);
  return()=>{controller.abort();clearInterval(timer);};
 },[endpoint,organizationId,search,offset,reload]);
 const channel=selection?.channel;
 const contact=selection?.contact;
 useEffect(()=>{
  if(!channel||!contact)return;
  const controller=new AbortController();
  previousPage.current=controller;
  firstLoad.current=true;
  let busy=false;
  async function refresh(){
   if(busy||document.hidden)return;
   busy=true;
   try{
    const data=await load(endpoint,{...(organizationId?{organization_id:organizationId}:{}),channel,contact},controller.signal);
    if(controller.signal.aborted)return;
    setMessages(data.messages||empty);
    setHistoryError("");
   }catch(e){if(!controller.signal.aborted){setMessages(empty);setOlder(empty);setHistoryError(e.message);}}
   finally{busy=false;}
  }
  refresh();
  const timer=setInterval(refresh,30000);
  return()=>{controller.abort();clearInterval(timer);};
 },[endpoint,organizationId,channel,contact,reload]);
 useEffect(()=>{
  if(firstLoad.current&&messages.length&&history.current){
   history.current.scrollTop=history.current.scrollHeight;firstLoad.current=false;
  }
 },[messages]);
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
 const isNew = item => read[keyFor(item)]!==item.meta_id;
 function open(item){
  if(!selection||keyFor(selection)!==keyFor(item)){
   setMessages(empty);setOlder(empty);setMoreOlder(true);setHistoryError("");setLoadingOlder(false);
  }
  setSelection(item);
  const seen={...read,[keyFor(item)]:item.meta_id};
  setRead(seen);
 }
 return <section className={styles.center} aria-label="Central de conversas">
  <div className={styles.filters}>
   <label>Pesquisar contato ou mensagem<input type="search" value={input} maxLength={120} onChange={e=>setInput(e.target.value)}/></label>
   <label><input type="checkbox" checked={filter} onChange={e=>setFilter(e.target.checked)}/> Não vistas nesta lista</label>
   <button type="button" onClick={()=>setReload(n=>n+1)}>Atualizar</button>
  </div>
  {listError&&<p role="alert">{listError}</p>}
  <div className={styles.workspace}>
   <aside aria-label="Conversas">
    <p role="status">{threads.slice(0,30).filter(isNew).length} conversa(s) não vista(s) nesta página</p>
    {threads.slice(0,30).filter(item=>!filter||isNew(item)).map(item=><button className={styles.thread}
     key={keyFor(item)} type="button" aria-pressed={selection&&keyFor(selection)===keyFor(item)} onClick={()=>open(item)}>
     <strong>{item.name||item.contact}</strong><small>{item.contact} · {date(item.sent_at)}</small>
     <span>{snippet(item)}</span>
    </button>)}
    {!threads.length&&!listError&&<p>Nenhuma conversa encontrada.</p>}
    {offset>0&&<button type="button" onClick={()=>setOffset(n=>n-30)}>Página anterior</button>}
    {threads.length>30&&<button type="button" onClick={()=>setOffset(n=>n+30)}>Próxima página</button>}
   </aside>
   <div className={styles.history} ref={history} aria-label="Histórico da conversa">
    {selection?<><h4>{selection.name||selection.contact}</h4>
     {historyError&&<p role="alert">{historyError}</p>}
     {(older.length?moreOlder:messages.length>30)&&<button type="button" onClick={loadOlder} disabled={loadingOlder}>Carregar mensagens anteriores</button>}
     {unique.map(item=><article key={item.meta_id} className={item.direction==="inbound"?styles.inbound:styles.outbound}>
      <small>{date(item.sent_at)} · {item.direction==="automatic"?"Resposta automática":item.direction==="echo"?"Enviada pelo WhatsApp conectado":"Recebida"}</small>
      <p>{snippet(item)}</p>
      {item.status&&<small>{statuses[item.status]}</small>}
     </article>)}
    </>:<p>Selecione uma conversa para consultar o histórico.</p>}
   </div>
  </div>
 </section>;
}
