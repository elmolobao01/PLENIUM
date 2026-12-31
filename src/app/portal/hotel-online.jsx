'use client';
import {useState,useEffect,useRef} from 'react';

import BookingWhatsApp from './booking-whatsapp';
import {cleanConfig,onlineExtras} from '../reservas/extras.mjs';
import {Code} from '../reservas/flow';
import {pix} from '../../lib/direct-payment.mjs';
const defaults={slug:'',enabled:false,published:false,auto:false,manualHold:true,showCount:false,minutes:20,discount:0,minLead:0,maxLead:365,minStay:1,maxStay:30,paymentMode:'none',plans:[],categories:[],variants:[],services:[],blocked:[],color:'#18554c'};
const states={pending:'Para análise',confirmed:'Confirmada',expired:'Expirada',cancelled:'Cancelada',rejected:'Recusada'};
const brDate=value=>value.split('-').reverse().join('/');
const brMoney=value=>Number(value).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export default function Online({allowNotices,queue,unit,onUnitChange,onSaved}){
 const working=useRef(false);
 const [decision,feedback]=useState(null);
 const [offset,paginate]=useState(0);
 const [data,set]=useState({}),[c,edit]=useState(defaults),[busy,wait]=useState(false),[msg,say]=useState(''),[reason,note]=useState({});
 const [links,link]=useState({}),[invalid,flag]=useState('');
 function save(){
 const fields={slug:'Endereço',...(c.enabled?{name:'Nome público',contacts:'Contatos públicos',payment:'Condições de pagamento',cancel:'Política de cancelamento'}:{})};
 const fail=(key,text)=>{flag(key);say(text);document.getElementById('online-'+key)?.focus()};
 for(const [k,v] of Object.entries(fields))if(!c[k]?.trim())return fail(k,'Preencha '+v+'.');
 if(c.enabled)for(const [k,v] of Object.entries({categories:'categoria',plans:'tarifa',variants:'modalidade'}))if(!c[k]?.length)return fail(k,'Selecione uma '+v+'.');
 for(const x of c.categories)if(!(Number.isInteger(+x.quota)&&+x.quota>=1&&+x.quota<=data.catalog.categories.find(y=>y.name===x.name)?.quota))return fail('categories','Confira a quantidade online de '+x.name+'.');
 if(c.direct)try{pix(c,1,'TESTE')}catch(e){return fail('keyValue',e.message)}
 flag('');run({op:'save',config:c,revision:data.revision})
 }
 const patch=x=>edit({...c,...x});
 async function photos(files,row,update){
 if(!files.length)return;
 wait(true);
 try{
 const images=[...(row.gallery||[])];
 if(images.length+files.length>3)throw Error('Use até três fotos por categoria.');
 for(const f of files){
 if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>6000000)throw Error('Use JPG, PNG ou WebP até 6 MB.');
 const img=await createImageBitmap(f);const el=document.createElement('canvas'),ratio=Math.min(1,850/Math.max(img.width,img.height));
 el.width=Math.round(img.width*ratio);el.height=Math.round(img.height*ratio);
 el.getContext('2d').drawImage(img,0,0,el.width,el.height);img.close();
 images.push(el.toDataURL('image/webp',0.74))
 }
 update({gallery:images});say('Fotos prontas. Salve a configuração.');
 }catch(e){say(e.message)}finally{wait(false)}
 }
 async function run(body,start=0){
 if(working.current)return;
 working.current=true;
 const deciding=['approve','reject'].includes(body?.op);
 const expected=body?.op==='approve'?'confirmed':'rejected';
 let accepted=false;
 if(deciding){start=offset;feedback({id:body.id,text:'Conferindo solicitação…'});}
 else feedback(null);
 wait(true);say('');
 const get=async payload=>{
 const r=await fetch('/api/portal/hotelaria?kind=online&unit='+(unit||'')+'&offset='+start,payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{cache:'no-store'});
 const d=await r.json();if(!r.ok)throw Error(d.message);return d};
 try{
 if(body){
  const result=await get(body);
  if(deciding&&result.state!==expected)throw Error(result.state==='expired'?'O prazo da pré-reserva terminou. Confira a situação no caixa antes de qualquer lançamento.':'A decisão não foi confirmada. Atualize as solicitações e confira o caixa.');
  accepted=true;onSaved?.();
 }
 const x=await get();set(x);paginate(start);if(!unit&&x.units?.length===1)onUnitChange(x.units[0].id);
 edit({...defaults,name:x.name,contacts:x.contact||"",cancel:x.cancel||"",slug:(x.name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,63),...cleanConfig(x.config,x.catalog)});if(deciding){
  const item=x.history?.find(r=>r.id===body.id);
  const text=item?.state!==expected?'Decisão registrada. Confira a situação atual na lista e no caixa.':expected==='rejected'?'Pré-reserva recusada.':item.due?'Reserva confirmada e recebimento de '+brMoney(item.due)+' registrado.':'Reserva confirmada.';
  feedback({id:body.id,text});say(text);
 }else if(body)say('Alteração registrada.');
 }catch(e){
  const text=accepted?'Alteração aceita, mas a lista não foi atualizada. Atualize as solicitações antes de continuar.':e.message;
  if(deciding)feedback({id:body.id,text});
  say(text);
 }finally{working.current=false;wait(false)}
 }
 useEffect(()=>{run()},[unit]);
 useEffect(()=>{
  if(!queue||!unit||busy)return;
  const c=new AbortController();
  const remaining=(data.history||[]).filter(x=>x.state==='pending').map(x=>Date.parse(x.expires)-Date.now()).filter(x=>x>0);
  const timer=setTimeout(async()=>{
   if(document.hidden||working.current){if(!c.signal.aborted)set(old=>({...old}));return}
   try{
    const r=await fetch('/api/portal/hotelaria?kind=online&unit='+encodeURIComponent(unit)+'&offset='+offset,{cache:'no-store',signal:c.signal});
    if(!r.ok)throw Error();
    const next=await r.json();
    if(!working.current&&!c.signal.aborted)set(next);
   }catch{if(!c.signal.aborted){say('Falha ao atualizar a fila. Confira antes de aprovar.');set(old=>({...old}))}}
  },Math.min(30000,...remaining.map(x=>x+250)));
  return()=>{clearTimeout(timer);c.abort()}
 },[queue,unit,offset,data,busy]);
 const field=(k,l,type='text')=><label key={k}>{l}{['name','slug','contacts','keyValue','city','beneficiary'].includes(k)?' *':''}<input id={'online-'+k} aria-invalid={invalid===k} type={type} value={c[k]??''} onChange={e=>patch({[k]:type==='number'?e.target.valueAsNumber:e.target.value})}/></label>;
 const check=(k,l)=><label key={k}><input type="checkbox" disabled={c.direct&&['auto','manualHold'].includes(k)} checked={!!c[k]} onChange={()=>patch({[k]:!c[k]})}/>{l}</label>;
 return <section className="on113 admin117">
 <style>{`
 .on113.admin117 .thumbs118{display:grid;grid-template-columns:repeat(3,minmax(0,76px));gap:10px;margin:10px 0 12px}
 .on113.admin117 .thumbs118>div{position:relative;height:56px}
 .on113.admin117 .thumbs118 img{display:block;width:100%;height:100%;object-fit:cover;border-radius:8px}
 .on113.admin117 .thumbs118 button{position:absolute;right:-4px;top:-4px;display:grid;place-items:center;width:26px;min-width:26px;height:26px;min-height:26px;padding:0;margin:0;border-radius:50%;background:#172c40;color:white;border:2px solid white;font:600 18px/1 system-ui}
 .on113.admin117 .thumbs118 button:hover{background:#ac2626}
 .on113.admin117 .thumbs118 button:focus-visible{outline:3px solid #1874cc;outline-offset:2px}
 .admin117 .request149 summary{padding:14px 0;cursor:pointer;overflow-wrap:anywhere}
 .admin117 .request149 summary span{display:inline-block;background:#edf2f7;color:#243c54;padding:4px 10px;border-radius:12px;margin-right:8px}
 .admin117 .request149.pending summary span{background:#fff0ca;color:#714200}
 .admin117 .request149 summary small{display:block;margin:6px 0;color:#42566a}
 .admin117 .request149[open]{border-left:4px solid #2e6870;padding-left:14px}
 `}</style><div className="box113"><h2>{queue?'Pré-reservas online':'Reservas Online'}</h2>{!queue&&<p>{data.config?.published&&data.config.enabled?'Página publicada':'Vendas públicas desativadas'}</p>}
 <div className="grid113"><label>Unidade<select value={unit||''} onChange={e=>onUnitChange(e.target.value)} disabled={busy}><option value="">Selecione</option>{data.units?.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
 <button disabled={busy} onClick={()=>run()}>{queue?'Atualizar solicitações':'Recarregar configuração'}</button></div>
 {msg&&<p role="alert">{msg}</p>}
 {!queue&&data.config?.published&&data.config.enabled&&<><a target="_blank" rel="noreferrer" href={'/reservas/'+data.config.slug}>{location.origin}/reservas/{data.config.slug}</a><button onClick={()=>navigator.clipboard.writeText(location.origin+'/reservas/'+data.config.slug).then(()=>say('Link copiado.')).catch(()=>say('Copie o endereço acima.'))}>Copiar link</button><a target="_blank" rel="noreferrer" href={'https://wa.me/?text='+encodeURIComponent(location.origin+'/reservas/'+data.config.slug)}>Compartilhar no WhatsApp</a><details><summary>QR Code da página</summary><Code value={location.origin+'/reservas/'+data.config.slug}/></details></>}</div>
 {unit&&data.catalog&&<fieldset disabled={busy}>
 {queue&&<div className="box113"><h3>Solicitações de hospedagem</h3>
 {!data.history?.length?'Nenhuma solicitação.':<p>Para análise nesta página · <strong>{data.history.filter(x=>x.state==='pending').length}</strong> — Selecione uma solicitação para ver os detalhes.</p>}
 {data.history?.map(x=><details className={'request149 '+x.state} key={x.id}>
 <summary><span>{x.state==='pending'&&x.due?(x.reported?'Conferir pagamento':x.method==='card'&&!x.link?'Enviar link de pagamento':'Conferir pagamento'):states[x.state]||x.state}</span>{x.person.name} · {x.category}{x.identityReview?<mark> Conferir identidade e contato </mark>:x.person.registrationState==='pre'&&<mark> Pré-cadastro </mark>}
 <small>{brDate(x.arrival)} a {brDate(x.departure)} · Total {brMoney(x.amount)}{x.state==='pending'&&' · Prazo até '+new Date(x.expires).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})}</small></summary>
 {x.rate&&<div><strong>Tarifa selecionada online · {x.rate.variant}</strong>
 {x.rate.adults!=null&&<p>Adultos · {x.rate.adults} — Crianças · {x.rate.children??0}</p>}
 {x.rate.nights.map((n,i)=><div key={i}>{n.date&&brDate(n.date)} · {n.name} · {brMoney(n.amount)}</div>)}</div>}
 <p>{x.person.email} · {x.person.phone} · {x.person.passport?'Passaporte':'CPF'} {x.person.passport||x.person.cpf}</p>
 {x.person.notifyWhatsApp===true&&<button type="button" disabled={busy} onClick={()=>{if(confirm('Interromper os próximos avisos automáticos deste pedido?'))run({op:'stop_notices',id:x.id},offset)}}>Interromper avisos automáticos</button>}
 {allowNotices&&<BookingWhatsApp key={[unit,x.id,x.state,offset].join(':')} row={x} unit={unit} offset={offset}/> }
 {x.prep&&<p>Preparação prioritária · modalidade {x.prep}</p>}
 {x.due&&<div className="direct114"><b>{x.method==='pix'?'Pix':'Cartão'} · {brMoney(x.due)} · {x.state==='confirmed'?'Recebimento confirmado':x.state!=='pending'?'Se houve pagamento, providencie o reembolso integral.':x.reported?'Pagamento informado · confira o extrato':'Recebimento não confirmado · confira o extrato'}</b>
 {x.method==='card'&&x.state==='pending'&&!x.link&&<><label>Link individual da operadora para o valor acima<input type="url" value={links[x.id]||''} onChange={e=>link({...links,[x.id]:e.target.value})}/></label><button onClick={()=>run({op:'link',id:x.id,link:links[x.id]})}>Disponibilizar link</button></>}
 {x.link&&<p>Link disponibilizado</p>}{x.has_proof&&<button onClick={async()=>{const r=await fetch('/api/portal/hotelaria?kind=online&unit='+unit,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'proof',id:x.id})});if(!r.ok)return say('Comprovante indisponível.');const a=document.createElement('a');a.href=(await r.json()).proof;const ext={'data:application/pdf':'pdf','data:image/jpeg':'jpg','data:image/png':'png'}[a.href.split(';')[0]];if(!ext)return say('Formato de comprovante inválido.');a.download='comprovante-'+x.id+'.'+ext;a.click()}}>Baixar comprovante</button>}</div>}
 {x.note}{x.state==='pending'&&<><label>Justificativa {x.prep==='C'&&'obrigatória para autorizar a preparação'}<input value={reason[x.id]||''} onChange={e=>note({...reason,[x.id]:e.target.value})}/></label>
 {['approve','reject'].map((op,i)=><button key={op} disabled={!i&&!!x.due&&x.method==='card'&&!x.link} onClick={()=>{if(confirm(i?'Recusar solicitação? Se houve pagamento, a pousada deverá reembolsar integralmente o valor pago.':x.due?'Conferiu o recebimento de R$ '+x.due+' no extrato? Confirmar reserva e lançar recebimento?':'Autorizar e efetivar esta reserva?'))run({op,id:x.id,verified:x.due,creditChecked:op==='approve'&&!!x.due,reason:reason[x.id]})}}>{i?'Recusar':'Aprovar e reservar'}</button>)}</>}
 {decision?.id===x.id&&<p role="alert" style={{padding:12,background:'#fff4da',color:'#603b08'}}>{decision.text}</p>}
 </details>)}
 {offset>0&&<button onClick={()=>run(null,offset-50)}>Anteriores</button>}{data.history?.length===50&&<button onClick={()=>run(null,offset+50)}>Próximas</button>}
 {data.stats&&<details><summary>Histórico por canal</summary>{data.stats.map(x=><div key={x.unit_id+x.channel}>{data.units.find(y=>y.id===x.unit_id)?.name} · {x.channel} · {x.qty}</div>)}</details>}</div>}
 {!queue&&<><div className="box113"><h3>Publicação e atendimento</h3><div className="grid113">
 {check('enabled','Ativar vendas online')}{check('published','Publicar página')}{check('auto','Confirmação automática')}{check('manualHold','Reter vaga durante a análise')}{check('showCount','Mostrar vagas restantes')}
 </div><div className="grid113">{field('name','Nome público')}{field('slug','Endereço após /reservas/ (letras minúsculas, números e hífen)')}{field('color','Cor principal','color')}{field('contacts','Contatos públicos')}</div>
 <p>A página usa a logomarca da unidade. {c.direct?'Após a solicitação via Pix ou o envio do link de cartão, a pousada tem até 1 hora para conferir o crédito e aprovar. O prazo termina antes se chegar o horário de check-in. Sem aprovação, a vaga é liberada. Reembolse integralmente pagamentos de reservas não efetivadas.':'A análise manual precisa terminar dentro do prazo de confirmação.'}</p>
 <div className="grid113">{[['minutes',c.direct?'Prazo inicial para preencher os dados (min)':'Prazo de confirmação (min)'],['discount','Desconto direto nas diárias (%)'],['minLead','Antecedência mínima (dias)'],['maxLead','Antecedência máxima (dias)'],['minStay','Mínimo de noites'],['maxStay','Máximo de noites']].map(([k,l])=>field(k,l,'number'))}
 </div></div><div className="box113"><h3>Pagamento e cancelamento</h3><div className="grid113"><label>Pagamento<select value={c.direct?'direct':'none'} onChange={e=>patch({direct:e.target.value==='direct',auto:false,manualHold:true})}><option value="none">Sem antecipação</option><option value="direct">Pix direto · 50% ou integral</option></select></label>
 {c.direct&&<><label>Tipo de chave<select value={c.keyType||''} onChange={e=>patch({keyType:e.target.value,keyValue:''})}><option value="">Selecione</option>{['email','celular','cpf','cnpj','aleatoria'].map(k=><option key={k}>{k}</option>)}</select></label>{field('keyValue','Chave Pix')}{field('beneficiary','Beneficiário')}{field('city','Cidade')}{check('card','Permitir cartão por link (ECO ou INTEGRA)')}</>}
 {['payment','cancel'].map((k,i)=><label key={k}>{i?'Política de cancelamento':'Condições de pagamento'} *<textarea id={'online-'+k} aria-invalid={invalid===k} value={c[k]||''} onChange={e=>patch({[k]:e.target.value})}/></label>)}</div>
 <p>No Pix direto, a chave fica visível ao pagador. Prefira chave aleatória. Confira cada crédito no extrato antes de aprovar. A retenção será obrigatória e a confirmação manual.</p></div>
 <div className="box113"><h3 id="online-categories" tabIndex={-1}>Categorias e inventário *</h3>
 {data.catalog.categories.map(x=>{
 const row=c.categories.find(i=>i.name===x.name),rest=c.categories.filter(i=>i!==row);
 const update=v=>patch({categories:[...rest,{...row,...v}]});
 return <div key={x.name}><label><input type="checkbox" checked={!!row} onChange={()=>row?patch({categories:rest}):update({name:x.name,quota:x.quota})}/>{x.name} · {x.quota} acomodações</label>
 {row&&<><label>Galeria · até 3 fotos<input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={e=>photos([...e.target.files],row,update)}/></label>
 {row.gallery?.length>0&&<div className="thumbs118" role="group" aria-label={'Fotos de '+x.name}>
 {row.gallery.map((url,i)=><div key={i}>
 <img alt={x.name+' · Foto '+(i+1)} src={url}/>
 <button type="button" title={'Remover foto '+(i+1)} aria-label={'Remover foto '+(i+1)+' de '+x.name}
 onClick={()=>update({gallery:row.gallery.filter((_,j)=>i!==j)})}>×</button>
 </div>)}</div>}
 <div className="grid113">{['quota','description','photo'].map((k,i)=><label key={k}>{['Quantidade online','Descrição','Foto pública (URL HTTPS)'][i]}<input type={i?'text':'number'} value={row[k]??''} onChange={e=>update({[k]:e.target.value})}/></label>)}</div></>}</div>})}
 {['plans','variants','services'].map((k,i)=><section key={k} tabIndex={-1} id={'online-'+k}><h3>{['Tarifas','Modalidades','Adicionais disponíveis'][i]}</h3>{k==="variants"&&<p>O hóspede escolhe a tarifa com ou sem café da manhã conforme as modalidades habilitadas. O café não é cobrado como adicional.</p>}<div className="grid113">{(k==="services"?onlineExtras(data.catalog[k]):data.catalog[k]).map(x=><label key={x.id}><input type="checkbox" checked={c[k].includes(x.id)} onChange={e=>patch({[k]:e.target.checked?[...c[k],x.id]:c[k].filter(j=>j!==x.id)})}/>{x.name}</label>)}</div></section>)}
 <h3>Noites bloqueadas · datas inclusivas</h3>{c.blocked.map((b,i)=><div className="grid113" key={i}>{['start','end'].map(k=><label key={k}>{k==='start'?'De':'Até'}<input type="date" value={b[k]} onChange={e=>patch({blocked:c.blocked.map(y=>y===b?{...y,[k]:e.target.value}:y)})}/></label>)}<button onClick={()=>patch({blocked:c.blocked.filter(y=>y!==b)})}>Remover</button></div>)}
 <button onClick={()=>patch({blocked:[...c.blocked,{start:'',end:''}]})}>Adicionar bloqueio</button>
 <button className="go113" onClick={save}>Salvar configuração</button>
 {msg&&<p role="alert">{msg}</p>}</div></>}</fieldset>}</section>
}
