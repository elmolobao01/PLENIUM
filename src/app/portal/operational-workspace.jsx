"use client";
import {useEffect,useState,useRef} from 'react';
import {createPortal} from 'react-dom';

export const themes={GESTAO:'#475569',EDUCACAO:'#2563eb',SAUDE:'#047857',HOTELARIA:'#c2410c',RESTAURANTE:'#171717',VAREJO:'#4338ca',JURIDICO:'#334155',IMOBILIARIO:'#0369a1',SALAO:'#9d174d',PET:'#0f766e',PROFISSAO:'#475569',DELIVERY:'#b45309',ECOMMERCE:'#4338ca',IA:'#6d28d9'};
export function usePreferences(key){
 const [stored,setStored]=useState({key:null,value:{}});
 useEffect(()=>{if(!key)return;let value={};try{value=JSON.parse(localStorage.getItem(key)||'{}')||{};}catch{}setStored({key,value});},[key]);
 const value=stored.key===key?stored.value:{};
 function update(patch){if(!key||stored.key!==key)return;setStored(old=>{const next={...old.value,...patch};try{localStorage.setItem(key,JSON.stringify(next));}catch{}return {key,value:next};});}
 return [value,update];
}
export function ChatDock({accent,preferences,update,open,setOpen,onAlert}){
 const [target,setTarget]=useState(null),[notice,setNotice]=useState(''),[messages,setMessages]=useState([]),[selected,setSelected]=useState(null),[limited,setLimited]=useState(false),[available,setAvailable]=useState(false);
 const [search,setSearch]=useState(''),[onlyUnread,setOnlyUnread]=useState(false);
 const popup=useRef(null),panel=useRef(null),last=useRef(null),prefs=useRef(preferences),updateRef=useRef(update),alertRef=useRef(onAlert);
 prefs.current=preferences;updateRef.current=update;alertRef.current=onAlert;
 useEffect(()=>()=>{popup.current?.close();},[]);
 useEffect(()=>{let alive=true,busy=false;async function poll(){if(busy||(!open&&!preferences.alerts)|| (document.hidden&&!preferences.alerts&&!popup.current))return;busy=true;try{const r=await fetch('/api/portal/chatbot/inbox',{cache:'no-store'});if(!alive)return;if(!r.ok){setAvailable(false);setMessages([]);setNotice('Atendimento indisponível ou acesso não autorizado.');if([401,403].includes(r.status)){popup.current?.close();popup.current=null;setTarget(null);setOpen(false);}return;}const d=await r.json();if(!alive)return;setMessages(d.messages||[]);setLimited(!!d.limited);setAvailable(true);setNotice('');if(last.current&&d.latest&&d.latest>last.current&&prefs.current.alerts)alertRef.current();last.current=d.latest||last.current||'';}catch{if(alive){setAvailable(false);setMessages([]);setNotice('Não foi possível atualizar as conversas.');}}finally{busy=false;}}poll();const timer=setInterval(poll,open?15000:60000);document.addEventListener("visibilitychange",poll);return()=>{alive=false;clearInterval(timer);document.removeEventListener("visibilitychange",poll);};},[open,!!preferences.alerts]);
 useEffect(()=>{if(!target)return;target.style.setProperty('--accent',accent);target.style.setProperty('--accent-strong',accent);},[target,accent]);
 useEffect(()=>{if(!target)return;let previous='';const timer=setInterval(()=>{const w=popup.current;if(!w||w.closed){popup.current=null;setTarget(null);return;}const geometry={popupWidth:w.outerWidth,popupHeight:w.outerHeight,popupX:w.screenX,popupY:w.screenY};const key=JSON.stringify(geometry);if(key!==previous){previous=key;updateRef.current(geometry);}},700);return()=>clearInterval(timer);},[target]);
 useEffect(()=>{if(!open||target||!panel.current||!window.ResizeObserver)return;const el=panel.current;const observer=new ResizeObserver(()=>{const w=el.offsetWidth,h=el.offsetHeight;if(w&&h&&(Math.abs(w-(prefs.current.width||480))>3||Math.abs(h-(prefs.current.height||600))>3))updateRef.current({width:w,height:h});});observer.observe(el);return()=>observer.disconnect();},[open,target]);
 function detach(){const p=prefs.current;const w=window.open('about:blank','_blank',`popup,width=${Math.max(320,Number(p.popupWidth)||720)},height=${Math.max(300,Number(p.popupHeight)||760)},left=${Number(p.popupX)||0},top=${Number(p.popupY)||0}`);if(!w){setNotice('Permita janelas pop-up no navegador.');return;}popup.current=w;w.document.title='PLENIUM — Atendimento';for(const node of document.querySelectorAll('style,link[rel="stylesheet"]'))w.document.head.appendChild(node.cloneNode(true));const root=w.document.createElement('div');root.className='plenium-dock-popup';w.document.body.appendChild(root);setTarget(root);}
 function attach(){popup.current?.close();popup.current=null;setTarget(null);}
 const read=new Set(Array.isArray(preferences.readIds)?preferences.readIds:[]), unread=messages.filter(m=>!read.has(m.id)).length;
 const groups=new Map();for(const m of messages){const k=JSON.stringify([m.channel,m.contact]);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(m);}
 function mark(key){setSelected(key);const ids=(groups.get(key)||[]).map(m=>m.id);update({readIds:[...new Set([...read,...ids])].slice(-3000)});}
 const content=<><div className="plenium-dock-bar"><strong>Atendimento</strong><button onClick={target?attach:detach}>{target?'Acoplar':'Desacoplar'}</button><button onClick={()=>{attach();setOpen(false);}}>Minimizar</button><button onClick={()=>{attach();setOpen(false);setSelected(null);}}>Fechar</button></div><div className="plenium-dock-body plenium-inbox"><p role="status">{notice||(!available?'Carregando conversas…':`${unread} não lida(s) · mensagens recebidas`)}</p>{limited&&<small>Exibindo amostra dos 100 eventos mais recentes.</small>}{available&&<><div className="plenium-inbox-filters"><input aria-label="Buscar contato" placeholder="Buscar contato" value={search} onChange={e=>setSearch(e.target.value)}/><label><input type="checkbox" checked={onlyUnread} onChange={e=>setOnlyUnread(e.target.checked)}/> Não lidas</label></div><div className="plenium-conversations">{[...groups].filter(([key,list])=>(!onlyUnread||list.some(m=>!read.has(m.id)))&&`${list[0].name} ${list[0].contact}`.toLowerCase().includes(search.trim().toLowerCase())).map(([key,list])=><button key={key} aria-pressed={selected===key} onClick={()=>mark(key)}>{list[0].name} · {list[0].contact} · {list.filter(m=>!read.has(m.id)).length} nova(s)</button>)}</div>{!groups.size&&<p>Nenhuma mensagem recebida disponível.</p>}{selected&&groups.has(selected)&&<section><h3>{groups.get(selected)[0].name}</h3><button onClick={()=>mark(selected)}>Marcar como lidas</button>{[...groups.get(selected)].reverse().map(m=><article key={m.id}><small>{new Date(m.at).toLocaleString('pt-BR')}</small><p>{m.text}</p></article>)}</section>}<p><small>Consulta de mensagens recebidas. Respostas manuais e transferência para atendimento humano ainda não habilitadas.</small></p></>}</div></>;
 const [launcherHost,setLauncherHost]=useState(null);
 useEffect(()=>{
   const syncHost=()=>setLauncherHost(document.fullscreenElement||document.body);
   syncHost();
   document.addEventListener('fullscreenchange',syncHost);
   return ()=>document.removeEventListener('fullscreenchange',syncHost);
 },[]);
 const action=target?'Focar':open?'Minimizar':'Abrir';
 const label=action+' atendimento pelo WhatsApp'+(unread?' ('+unread+' não lidas)':'');
 const launcher=<button type="button" aria-label={label} title={label} aria-expanded={open}
   onClick={()=>{
     if(target&&popup.current&&!popup.current.closed){popup.current.focus();return;}
     setOpen(!open);
   }}
   style={{position:'fixed',bottom:'max(12px, env(safe-area-inset-bottom))',right:18,width:52,height:52,padding:0,borderRadius:'50%',display:'grid',placeItems:'center',background:'#25D366',color:'white',border:'2px solid white',boxShadow:'0 3px 12px #0003',zIndex:101,cursor:'pointer'}}>
   <svg aria-hidden="true" viewBox="0 0 32 32" width="34" height="34">
     <path d="M16 3a13 13 0 0 0-11.3 19.4L3 29l6.8-1.8A13 13 0 1 0 16 3Z" stroke="currentColor" strokeWidth="2" fill="none"/>
     <path fill="currentColor" d="M11 9c-1 0-2 2-2 3.5 0 4 6.5 10.5 11 10.5 1.7 0 3-1.4 3-3l-4-2-1.7 1.7q-3.5-1.5-5-5L14 13l-2-4Z"/>
   </svg>
   {unread>0&&<span style={{position:'absolute',right:-6,top:-5,background:'#b91c1c',color:'white',borderRadius:14,padding:'2px 6px',font:'bold 12px/16px sans-serif'}}>{unread>99?'99+':unread}</span>}
 </button>;
 return <><button className="primary-button plenium-chat-launch" onClick={()=>{setOpen(true);popup.current?.focus();}}>Atendimento{unread?` (${unread})`:''}</button>{launcherHost&&createPortal(launcher,launcherHost)}{open&&(target?createPortal(content,target):<section ref={panel} className="plenium-dock" style={{width:Math.max(320,Number(preferences.width)||480),height:Math.max(260,Number(preferences.height)||600)}}>{content}</section>)}</>;
}
