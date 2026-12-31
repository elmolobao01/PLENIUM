'use client';
import {useState,useEffect} from 'react';
import {GuestPicker,QuickGuest} from './hotel-guest-quick';
import {precheckinLabel} from '../../lib/precheckin-status.mjs';

export default function HotelPrecheckin({unit,reservation,refresh,incomplete}){
 const [data,set]=useState(null),[error,say]=useState(''),[busy,lock]=useState(false),[link,share]=useState('');
 const [picked,pick]=useState({}),[editor,edit]=useState(null);
 const people=Array.isArray(data?.submission?.companions)?data.submission.companions:[];
 const ids=people.map((_,i)=>picked[i]?.id);
 const needsReview=data?.state==='submitted'&&people.length>0;
 async function run(op){
  lock(true);say('');
  try{
   const url='/api/portal/hotelaria?kind=precheckin&unit='+encodeURIComponent(unit)+'&reservation='+encodeURIComponent(reservation);
   const call=async options=>{
    const r=await fetch(url,options);const d=await r.json();if(!r.ok)throw Error(d.message);return d;
   };
   if(op!=='status'){
    const result=await call({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,reservation,expected:data?.guest,stamp:data?.stamp,ids})});
    if(result.link)share(result.link);
    if(op==='revoke')share('');
   }
   const d=await call({cache:'no-store'});
   if(d.stamp!==data?.stamp)pick({});
   set(d);refresh?.(d.state);
   if(d.state!=='pending')share('');
  }catch(e){say(e.message)}finally{lock(false)}
 }
 useEffect(()=>{run('status')},[unit,reservation]);
 return <section className="stay-conditions">
  {incomplete&&<mark>Cadastro incompleto · conferir antes da entrada</mark>}<strong>Pré-check-in digital · {precheckinLabel(data?.state)||'Consultando…'}</strong>
  {error&&<p role="alert">{error}</p>}
  <div className="hotel-actions">
   <button type="button" disabled={busy} onClick={()=>run('status')}>Atualizar situação</button>
   {['none','invalid','revoked','expired'].includes(data?.state)&&<button type="button" disabled={busy} onClick={()=>run('issue')}>Gerar link manual</button>}
   {['pending','submitted','reviewed'].includes(data?.state)&&<button type="button" disabled={busy} onClick={()=>{if(confirm('Invalidar o link e interromper seus lembretes?'))run('revoke')}}>Revogar link</button>}
   {data?.guest&&<button type="button" disabled={busy} onClick={()=>{if(confirm(data.consent?'Interromper avisos desta reserva?':'O titular autorizou avisos desta reserva pelo WhatsApp '+(data.guest.phone||'sem telefone')+'? O envio depende do chatbot ativo.'))run(data.consent?'withdraw':'consent')}}>{data.consent?'Interromper avisos':'Registrar autorização de WhatsApp'}</button>}
  </div>
  {link&&<label>Copie o link agora. Para substituí-lo, revogue o anterior.<input readOnly value={link} onFocus={e=>e.target.select()}/></label>}
  {data?.submission&&<>
   <dl>{Object.entries({name:'Nome',phone:'Telefone',email:'E-mail',arrival:'Chegada',notes:'Solicitações'}).map(([key,title])=><div key={key}><dt>{title}</dt><dd>{data.submission[key]||'—'}</dd></div>)}</dl>
   {typeof data.submission.companions==='string'&&<p>Acompanhantes informados anteriormente · {data.submission.companions}</p>}
   {data.guest&&<p>Titular cadastrado · {data.guest.name} · {data.guest.phone} · {data.guest.email}</p>}
   {data.canApply&&<button type="button" disabled={busy} onClick={()=>{if(confirm('Conferiu a identidade e autoriza substituir o nome, telefone e e-mail do titular?'))run('apply_guest')}}>Atualizar titular</button>}
   {data.linked?.length>0&&<p>Já vinculados · {data.linked.map(x=>x.name).join(', ')}</p>}
   {people.map((x,i)=><fieldset key={i}><legend>{i+1}. {x.name} · {x.type==='child'?'Menor · conferir responsável':'Adulto'}</legend>
    {needsReview&&<>
     <GuestPicker unit={unit} label="Pesquisar antes de cadastrar" guests={picked[i]?[picked[i]]:[]} value={ids[i]||''} excluded={[data.guest?.id,...ids.filter((id,j)=>id&&j!==i)]} onSelect={g=>pick(prev=>({...prev,[i]:g}))} onChange={id=>{if(!id)pick(prev=>({...prev,[i]:null}))}}/>
     {data.canApply&&<button type="button" disabled={busy} onClick={()=>{if(picked[i]||confirm('Pesquisou o nome e documento e confirmou que não existe cadastro?'))edit({i,guest:picked[i],name:x.name})}}>{picked[i]?'Conferir e editar cadastro':'Novo acompanhante'}</button>}
    </>}
   </fieldset>)}
   {editor&&<QuickGuest unit={unit} guest={editor.guest} prefill={editor.guest?{}:{name:editor.name}} onClose={()=>edit(null)} onSaved={g=>{pick(prev=>({...prev,[editor.i]:g}));edit(null)}}/>}
   {data.state==='submitted'&&<button type="button" disabled={busy||ids.some(id=>!id)||new Set(ids).size!==ids.length} onClick={()=>{if(confirm('Confirma a identificação e os vínculos conferidos pela recepção?'))run(needsReview?'link_people':'review')}}>Registrar conferência</button>}
  </>}
 </section>;
}
