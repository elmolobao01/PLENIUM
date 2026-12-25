"use client";
import {useEffect,useId,useRef} from 'react';

export default function HotelActionDialog({title,onClose,busy,children,wide=false,guard=false,footer,error,closeLabel="Cancelar"}){
 const dirty=useRef(false);
 function close(){if(!busy&&(!guard||!dirty.current||window.confirm('Descartar alterações não salvas?')))onClose()}
 const dialog=useRef(null);
 const titleId=useId();
 useEffect(()=>{
  const node=dialog.current;
  const trigger=document.activeElement;
  node.showModal();
  return()=>{
   if(node.open)node.close();
   if(trigger?.isConnected&&document.activeElement===document.body)trigger.focus({preventScroll:true});
  };
 },[]);
 return <dialog aria-busy={busy} onInputCapture={()=>dirty.current=true} onChangeCapture={()=>dirty.current=true} onSubmitCapture={e=>{if(busy){e.preventDefault();e.stopPropagation()}}} style={guard?{width:wide?"min(96vw,1000px)":"min(94vw,650px)",maxHeight:"92dvh",overflow:"hidden"}:undefined} ref={dialog} className={'hotel-guest-modal hotel-action-dialog'+(wide?' hotel-work-wide':'')} aria-labelledby={titleId}
  onCancel={event=>{event.preventDefault();event.stopPropagation();close();}}>
  <header className="hotel-modal-heading">
   <h3 id={titleId}>{title}</h3>
   <button type="button" disabled={busy} onClick={close} aria-label="Fechar janela">×</button>
  </header>
  <div className="hotel-action-body" style={guard?{overflowY:'auto',maxHeight:'60dvh',minHeight:0,padding:12}:undefined}>{children}</div>
  {guard&&<footer style={{maxHeight:'25dvh',overflowY:'auto',padding:12,borderTop:'1px solid #8899aa55',display:'flex',gap:10,alignItems:'center',flexWrap:'wrap',justifyContent:'flex-end'}}>{error&&<span role="alert">{error}</span>}{busy&&<span role="status">Processando…</span>}<button type="button" disabled={busy} className="ghost-button" onClick={close}>{closeLabel}</button>{footer}</footer>}
 </dialog>;
}
