"use client";
import {useRef} from 'react';
import './hotel-duplicate.css';

export function Duplicate({onClick,disabled,label,text='Duplicar'}){
 return <button type="button" className="ghost-button hotel-duplicate" disabled={disabled} aria-label={'Duplicar '+label} onClick={onClick}>
  <svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none" aria-hidden="true">
   <rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h1"/>
  </svg>{text}</button>;
}
export function Origin({row,inactive=false}){
 return <div className="duplicate-origin">Origem · <strong>{row.config?.label||row.name||row.title}</strong>
  {inactive&&<p>A cópia ficará inativa até a revisão e ativação.</p>}</div>;
}
export const confirmLabel=busy=>busy?'Duplicando…':'Confirmar duplicação';

// Uma chave por tentativa lógica, inclusive quando a resposta da gravação se perde.
export function useDuplicate(){
 const ref=useRef({});
 return {
  reset(){ref.current={}},
  async submit({unit,area,kind,row,draft,busy,error,success}){
   const lock=ref.current;
   if(lock.running||lock.done)return;
   lock.running=true;busy(true);error('');
   try{
    const url='/api/portal/hotelaria?duplicate=1&kind='+(['rooms','rates'].includes(area)?area:'work')+'&unit='+encodeURIComponent(unit);
    const body={dest:unit,area,kind,source:row.id,draft};
    const key=JSON.stringify(body);
    const post=async data=>{
     const result=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
     const json=await result.json();
     if(!result.ok)throw Error(json.message||'Não foi possível confirmar a duplicação.');
     return json;
    };
    if(lock.key!==key){
     const {proof}=await post({...body,action:'preview'});
     lock.payload={...body,action:'copy',proof,request:crypto.randomUUID()};
     lock.key=key;
    }
    const result=await post(lock.payload);
    if(!result.ok)throw Error('Confirmação indisponível.');
    lock.done=true;
    success('Duplicação concluída · '+(draft.name||draft.title));
   }catch(e){error(e.message)}finally{busy(false);lock.running=false}
  }
 };
}
