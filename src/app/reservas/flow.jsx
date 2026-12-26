'use client';
import {useState,useEffect,useRef} from 'react';
import qr from 'qrcode-generator';
const iso=d=>d.toISOString().slice(0,10);
const shift=(day,n)=>iso(new Date(Date.parse(day)+n*86400000));
export function Code({value}){
 const code=qr(0,'M');code.addData(value);code.make();
 return <img alt="QR Code" style={{maxWidth:'100%',width:224,imageRendering:'pixelated'}} src={code.createDataURL(5,20)}/>
}
export function Month({page,api,choose}){
 const [first,set]=useState(page.today.slice(0,8)+'01'),[arrival,start]=useState(''),[status,mark]=useState({});
 const [preview,peek]=useState(''),[error,warn]=useState(false),[retry,reload]=useState(0);
 const min=Math.max(1,Number(page.minStay)||1),max=Math.max(min,Number(page.maxStay)||365);
 const month=n=>iso(new Date(Date.UTC(+first.slice(0,4),+first.slice(5,7)-1+n,1)));
 const end=month(1),cells=Array.from({length:(Date.parse(end)-Date.parse(first))/86400000},(_,i)=>shift(first,i));
 const low=arrival?shift(arrival,min):page.today,high=arrival?shift(arrival,max):null;
 const fmt=d=>d.split('-').reverse().join('/');
 const change=d=>{peek('');set(d)};
 const clear=()=>{change(arrival.slice(0,8)+'01');start('')};
 function pick(d){
  if(arrival===d)return clear();
  if(d<low||high&&d>high)return;
  if(arrival)return choose(arrival,d);
  start(d);peek('');
  const next=shift(d,min);
  if(next>=end)set(next.slice(0,8)+'01');
 }
 useEffect(()=>{
 if(arrival)return;
 const controller=new AbortController();
 warn(false);
 (async()=>{for(let i=0;i<cells.length;i+=7){
 const date=cells[i];if(shift(date,6)<page.today)continue;
 try{
 const {days}=await api('calendar',{search:{arrival:date,departure:shift(date,min),adults:1,children:0,category:page.categories[0].name,extras:[]},overview:true},AbortSignal.any([controller.signal,AbortSignal.timeout(12000)]));
 if(controller.signal.aborted)return;
 const entries=Object.fromEntries(days.map((v,j)=>[shift(date,j),v]));
 mark(s=>({...s,...entries}));
 }catch{if(!controller.signal.aborted)warn(true);return}
 }})();return()=>controller.abort()
 },[first,page,arrival,retry]);
 const night=preview&&arrival?(Date.parse(preview)-Date.parse(arrival))/86400000:0;
 return <section className="box113 cal116">
 <div className="stay116" aria-live="polite">
 <div className={!arrival?'active116':''}><small>Entrada</small><strong>{arrival?fmt(arrival):'Escolha a data'}</strong></div>
 <div className={arrival?'active116':''}><small>Saída</small><strong>{night>0?fmt(preview):arrival?'Escolha a data':'A definir'}</strong></div></div>
 <div className="nav114"><button type="button" aria-label="Mês anterior" disabled={first<=low.slice(0,8)+'01'} onClick={()=>change(month(-1))}>‹</button><strong>{new Date(first).toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'})}</strong><button type="button" aria-label="Próximo mês" disabled={!!high&&end>high} onClick={()=>change(end)}>›</button></div>
 <div className="month114" onMouseLeave={()=>peek('')}>
 {['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map(x=><b key={x}>{x}</b>)}
 {cells.map((d,i)=>{
 const selected=d===arrival,disabled=!selected&&(d<low||!!high&&d>high);
 const available=['free','limited'].includes(status[d]);
 const state=selected?'picked':disabled?'past':arrival?(d===preview?'picked':preview&&d<preview?'range116':'exit116'):available?'free':'check116';
 return <button type="button" key={d} style={!i?{gridColumnStart:new Date(d).getUTCDay()+1}:undefined} className={state}
 aria-pressed={selected} title={selected?'Alterar entrada':fmt(d)} disabled={disabled}
 onFocus={()=>peek(d)} onBlur={()=>peek('')} onMouseEnter={()=>peek(d)} onClick={()=>pick(d)}>{i+1}</button>})}</div>
 <div className="hint116">{arrival?<><strong>{night>0?night+(night===1?' noite':' noites'):'Saídas a partir de '+fmt(low)}</strong><button type="button" onClick={clear}>Alterar entrada</button></>:<><span>Disponível*</span><span>Consultar</span></>}</div>
 <small>{arrival?'Escolha uma data em azul para continuar. A disponibilidade será confirmada na cotação.':'* Referência para 1 adulto por '+min+(min===1?' noite.':' noites.')+' Selecione o período para consultar tarifas.'}</small>
 {error&&!arrival&&<button type="button" onClick={()=>reload(n=>n+1)}>Atualizar disponibilidade</button>}</section>
}
export function Receipt({send}){
 const attachment=useRef(null);
 const [proof,set]=useState(''),[error,msg]=useState(''),[reading,busy]=useState(false);
 return <><label>Comprovante opcional (PDF, JPG ou PNG, até 450 KB)
 <input type="file" ref={attachment} disabled={reading} accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/png,image/jpeg" onChange={e=>{
 const f=e.target.files[0];set('');msg('');if(!f)return;
 if(!f.size||f.size>450000)return msg('Escolha um arquivo de até 450 KB.');
 const r=new FileReader();
 busy(true);
 r.onload=()=>{
 const bytes=atob(r.result.split(',')[1]);
 const mime=bytes.startsWith('%PDF-')&&bytes.trimEnd().endsWith('%%EOF')?'application/pdf':
 bytes.startsWith('\xff\xd8\xff')?'image/jpeg':bytes.startsWith('\x89PNG\r\n\x1a\n')?'image/png':'';
 if(!mime)return msg('Escolha um arquivo PDF, JPG ou PNG válido.');
 set('data:'+mime+';base64,'+r.result.split(',')[1]);
 };
 r.onerror=r.onabort=()=>msg('Não foi possível ler o comprovante.');
 r.onloadend=()=>busy(false);
 r.readAsDataURL(f)
 }}/></label>
 {error&&<div role="alert">{error} <button type="button" onClick={()=>{attachment.current.value='';msg('');}}>Remover anexo</button></div>}
 <button className="go113" disabled={reading||!!error} onClick={()=>send(proof)}>{reading?'Lendo comprovante…':'Já realizei o pagamento'}</button></>
}
