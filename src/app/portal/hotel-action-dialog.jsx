"use client";
import {useEffect,useId,useRef} from 'react';

export default function HotelActionDialog({title,onClose,busy,children,wide=false}){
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
 return <dialog ref={dialog} className={'hotel-guest-modal hotel-action-dialog'+(wide?' hotel-work-wide':'')} aria-labelledby={titleId}
  onCancel={event=>{event.preventDefault();event.stopPropagation();if(!busy)onClose();}}>
  <header className="hotel-modal-heading">
   <h3 id={titleId}>{title}</h3>
   <button type="button" disabled={busy} onClick={onClose} aria-label="Fechar janela">×</button>
  </header>
  <div className="hotel-action-body">{children}</div>
 </dialog>;
}
