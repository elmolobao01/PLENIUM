'use client';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import Center from '../components/chatbot-conversation-center';
import {bookingReply,contactKey,findConversation} from '../../lib/chatbot/booking-reply.mjs';

const inbox='/api/portal/chatbot/inbox';
async function get(url,signal){
 const response=await fetch(url,{cache:'no-store',signal});
 if(!response.ok)throw Error('Não foi possível consultar a reserva ou o chatbot. Verifique o acesso e atualize a página.');
 return response.json();
}

export default function BookingWhatsApp({row,unit,offset}){
 const [notice,setNotice]=useState(null),[busy,lock]=useState(false),[error,say]=useState('');
 const dialog=useRef(null),request=useRef(null);
 useEffect(()=>()=>request.current?.abort(),[]);
 useEffect(()=>{if(notice&&!dialog.current.open)dialog.current.showModal()},[notice]);
 const phone=contactKey(row.person.phone);
 async function check(event,signal){
  const [page,bot]=await Promise.all([
   get('/api/portal/hotelaria?'+new URLSearchParams({kind:'online',unit,offset}),signal),
   get('/api/portal/chatbot',signal)
  ]);
  const current=page.history?.find(r=>r.id===row.id);
  if(!current||bookingReply(current,bot.config,event).fingerprint!==bookingReply(row,bot.config,event).fingerprint)
   throw Error('Os dados mudaram. Atualize as pré-reservas antes de continuar.');
  return bookingReply(current,bot.config,event);
 }
 async function prepare(event){
  if(busy)return;
  lock(true);say('');
  const c=new AbortController();request.current=c;
  try{
   if(!phone)throw Error('Confira o telefone com DDD.');
   const reply=await check(event,c.signal);
   const data=await get(inbox+'?'+new URLSearchParams({view:'center',search:phone}),c.signal);
   const selection=findConversation(data.threads||[],phone);
   if(!c.signal.aborted)setNotice({...reply,event,selection});
  }catch(e){if(!c.signal.aborted)say(e.message)}
  finally{if(!c.signal.aborted)lock(false)}
 }
 async function verify(channel,contact){
  if(!notice||notice.selection.channel!==channel||String(contact)!==phone)throw Error('Confira o contato da reserva.');
  const current=await check(notice.event,request.current.signal);
  if(current.fingerprint!==notice.fingerprint)throw Error('O modelo mudou. Feche e prepare o aviso novamente.');
 }
 if(!unit)return null;
 return <div>
 <button type="button" disabled={busy} onClick={()=>prepare(row.state==='pending'?'received':row.state)}>{busy?'Conferindo…':'Preparar aviso pelo WhatsApp'}</button>
 {row.state==='pending'&&Number(row.due)>0&&!row.reported&&(row.method==='pix'||(row.method==='card'&&row.link))&&<button type="button" disabled={busy} onClick={()=>prepare('payment')}>Preparar lembrete de pagamento</button>}
 {error&&<p role="alert">{error}</p>}
 {notice&&createPortal(<dialog ref={dialog} aria-label="Aviso da reserva" onClose={()=>setNotice(null)} style={{width:'min(700px,93vw)',height:'min(790px,90dvh)',maxHeight:'90dvh',padding:0,border:0,borderRadius:14,color:'#173247'}}>
 <div style={{display:'flex',height:'100%',flexDirection:'column'}}>
 <div style={{padding:14,background:'#e8f5f1'}}><button type="button" style={{float:'right'}} onClick={()=>dialog.current.close()}>Fechar</button>
 <strong>{notice.label} · {row.person.name}</strong>
 <div>Confira o número e o histórico antes de enviar. Assuma a conversa se necessário.</div>
 <details><summary>Ver texto sugerido</summary><p style={{whiteSpace:'pre-wrap'}}>{notice.text}</p></details></div>
 <div style={{flex:1,minHeight:0}}><Center compact operationalOnly endpoint={inbox} booking={notice} verifyBooking={verify}/></div>
 </div></dialog>,document.body)}
 </div>
}
