"use client";
import {useEffect,useRef,useState} from 'react';
import HotelActionDialog from './hotel-action-dialog';

function Preparation({detail,finish}){
 const [reason,setReason]=useState('');
 const restricted=detail.mode==='C';
 const allowed=!restricted||detail.canApprove;
 return <HotelActionDialog guard title={'Preparação prioritária · '+detail.room} onClose={()=>finish(null)}
  footer={allowed&&<button type="button" className="primary-button" disabled={restricted&&!reason.trim()}
   onClick={()=>finish({token:detail.token,confirmed:true,...(restricted?{reason:reason.trim()}:{})})}>
   {restricted?'Autorizar e confirmar':'Confirmar reserva'}</button>}>
  {detail.gaps.map((g,i)=><section key={i}>
   <p>Saída prevista · {g.exit}<br/>Próxima entrada · {g.entry}</p>
   <p>Intervalo configurado · {g.required} min<br/>Disponível · {g.available} min<br/><strong>Faltam {g.missing} min</strong></p>
  </section>)}
  <p>Priorize a preparação após a desocupação. O check-in depende da liberação da acomodação.</p>
  {!allowed?<p role="alert">Um Administrador ou Gestor deve realizar e justificar esta operação com seu próprio acesso.</p>:
   restricted&&<label>Justificativa da autorização<textarea required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
 </HotelActionDialog>;
}

export function usePreparation(unit){
 const [detail,setDetail]=useState(null);
 const pending=useRef(null);
 const generation=useRef(0);
 function finish(value){
  pending.current?.(value);
  pending.current=null;
  setDetail(null);
 }
 useEffect(()=>{
  setDetail(null);
  return ()=>{generation.current++;pending.current?.(null);pending.current=null};
 },[unit]);
 async function send(url,options){
  const current=generation.current;
  let request=options;
  for(;;){
   const result=await fetch(url,request);
   if(result.status!==409)return result;
   const {preparation}=await result.clone().json();
   if(!preparation||current!==generation.current||pending.current)return result;
   const answer=await new Promise(resolve=>{pending.current=resolve;setDetail(preparation)});
   if(!answer||current!==generation.current)throw Error('Operação não confirmada.');
   request={...options,body:JSON.stringify({...JSON.parse(options.body),preparation:answer})};
  }
 }
 return [send,detail&&<Preparation key={detail.token} detail={detail} finish={finish}/>];
}
