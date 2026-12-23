"use client";
import {useEffect,useRef,useState} from 'react';
import {GuestPicker,QuickGuest} from './hotel-guest-quick';
import {ServiceItems} from './hotel-services';
import {hotelPDF} from './hotel-pdf.mjs';
import {money,day,clock,summary,revise,lines,status,statuses,actions} from './hotel-sales.mjs';
import './hotel-sales.css';

const iso=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Bahia'}).format(d);
const blank=()=>({room:'',daily_variant:'',service_items:[],terms:''});
async function api(unit,body,kind='sales',extra=''){
 const r=await fetch('/api/portal/hotelaria?kind='+kind+'&unit='+encodeURIComponent(unit)+extra,{cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
 const result=await r.json();if(!r.ok)throw Error(result.message||'Falha ao consultar a unidade.');return result;
}
function Alternative({unit,data,form,o,change,remove,index,manager}){
 const [result,R]=useState(null);
 const {arrival,departure,adults,children}=form;
 const key=JSON.stringify([unit,o.room,arrival,departure,adults,children]);
 useEffect(()=>{
  if(!o.room||!arrival||departure<=arrival||!adults||children==='')return;
  let active=true;
  const timer=setTimeout(()=>api(unit,{action:'quote_options',room:o.room,arrival,departure,adults,children},'operations')
   .then(d=>active&&R({...d,key})).catch(e=>active&&R({error:e.message,key})),250);
  return()=>{active=false;clearTimeout(timer)};
 },[key]);
 const offers=result?.key===key?result:null;
 const option=offers?.options?.find(x=>x.id===o.daily_variant);
 return <fieldset><legend>Alternativa {index+1}</legend>
 <div className="sales-grid"><label>Acomodação · tipo, categoria e ocupação<select required value={o.room} onChange={e=>change({room:e.target.value,daily_variant:''})}>
 <option value="">Selecione</option>{data.rooms.map(r=><option key={r.id} value={r.id} disabled={Number(adults)+Number(children)>r.capacity}>{[r.name,r.accommodation_type,r.category,r.occupancy_type].join(' · ')}</option>)}</select></label>
 <label>Modalidade e tarifa<select required value={option?.id||''} onChange={e=>change({daily_variant:e.target.value})}>
 <option value="">Selecione uma diária</option>{offers?.options?.map(x=><option key={x.id} value={x.id}>{x.name} · {money(x.total)}</option>)}</select></label></div>
 {offers?.error&&<p role="alert">{offers.error}</p>}
 {offers&&!offers.error&&!offers.options?.length&&<p>{offers.issues?.join(' · ')||'Sem diária disponível.'}</p>}
 {option&&<div>{option.nights.map(n=><p key={n.date}>{day(n.date)} · {n.tariff_name||n.daily_name} · {money(n.amount)}</p>)}{option.package_name}</div>}
 <ServiceItems services={data.services||[]} items={o.service_items} onChange={service_items=>change({service_items})}/>
 {manager&&<label><span><input type="checkbox" checked={!!o.manual} onChange={e=>change({manual:e.target.checked})}/> Aplicar diária manual autorizada para desconto ou acréscimo</span></label>}
 {o.manual&&<div className="sales-grid"><label>Diária ajustada (R$)<input type="number" min="0" step=".01" required value={o.nightly??''} onChange={e=>change({nightly:e.target.value})}/></label>
 <label>Justificativa<input required maxLength={500} value={o.reason||''} onChange={e=>change({reason:e.target.value})}/></label></div>}
 <label>Condições desta alternativa<input maxLength={1000} value={o.terms||''} onChange={e=>change({terms:e.target.value})}/></label>
 {remove&&<button type="button" onClick={remove}>Remover alternativa</button>}
 </fieldset>;
}
function Document({doc,organization,run,fresh}){
 const voucher=!doc.snapshot;
 const [contacts,setContacts]=useState(''),[terms,setTerms]=useState('');
 const present=d=>voucher?{...d,contacts:d.contacts||contacts||[d.brand?.address,d.brand?.email,d.brand?.phone].filter(Boolean).join(' · '),cancel:d.cancel||d.policy?.cancellation_policy||terms}:d;
 const content=lines(present(doc)),title=voucher?'Voucher de hospedagem':'Orçamento de hospedagem';
 const brand=(doc.snapshot||doc).brand,company=brand?.name||organization.nomeFantasia;
 const logoUrl=organization.logoUrl;
 async function output(mode){
  const target=mode==='pdf'?null:window.open('about:blank','_blank');
  if(target)target.opener=null;
  try{
  const live=voucher?await fresh():doc;
  const rows=lines(present(live)),name=(voucher?'Voucher-':'Orcamento-')+live.number;
  const text=[company,title,...rows.map(r=>r.join(' · '))].join('\n');
  if(mode==='email'||mode==='whatsapp'){
   const phone=String(live.snapshot?.phone||'').replace(/\D/g,'');
   const number=[10,11].includes(phone.length)?'55'+phone:phone;
   const url=mode==='email'?'mailto:'+encodeURIComponent(live.snapshot?.email||'')+'?subject='+encodeURIComponent(title)+'&body=':'https://wa.me/'+number+'?text=';
   const a=document.createElement('a');a.href=url+encodeURIComponent(text);a.target='_blank';a.rel='noreferrer noopener';if(target)target.location.replace(a.href);else a.click();return;
  }
  const blob=await hotelPDF({title,company,logoUrl,meta:live.number,columns:[['field','Informação'],['value','Detalhes']],rows,name,download:mode==='pdf'});
  if(mode==='print'){
   const url=URL.createObjectURL(blob);
   const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener';if(target)target.location.replace(url);else a.click();setTimeout(()=>URL.revokeObjectURL(url),120000);
  }
  }catch(err){target?.close();throw err}
 }
 return <>{voucher&&!doc.contacts&&<label>Endereço e contatos para este voucher<input value={contacts} placeholder="Complementar dados da unidade" onChange={e=>setContacts(e.target.value)}/></label>}
 {voucher&&!doc.cancel&&!doc.policy?.cancellation_policy&&<label>Política de cancelamento contratada<input value={terms} placeholder="Informe a condição da reserva, quando aplicável" onChange={e=>setTerms(e.target.value)}/></label>}
 <div className="bar">{[['pdf','Baixar PDF'],['print','Abrir PDF para imprimir'],['whatsapp','WhatsApp'],['email','E-mail']].map(([k,label])=><button key={k} onClick={()=>run(()=>output(k))}>{label}</button>)}</div>
 <section className="sheet sales-print"><img alt={company} src={logoUrl||'/branding/plenium-symbol.png'}/><h2>{title}</h2>
 {content.map(([k,v],i)=><div key={i} className="row"><strong>{k}</strong><span>{v}</span></div>)}</section></>;
}
export default function Sales({unit,onUnitChange,...props}){
 const [scope,S]=useState(),[error,E]=useState('');
 useEffect(()=>{let live=true;E('');S(null);api(unit||'').then(x=>{if(live){S(x);if(!unit&&x.unit)onUnitChange(x.unit)}}).catch(e=>live&&E(e.message));return()=>{live=false}},[unit]);
 if(error)return <p role="alert">{error}</p>;
 if(!scope)return <p>Consultando unidades…</p>;
 return <Workspace key={unit} {...props} unit={unit} scope={scope} select={onUnitChange}/>;
}
function Workspace({unit,scope,organization,invalidate,select}){
 const [tab,T]=useState('Painel'),[form,F]=useState(null),[data,D]=useState(),[list,L]=useState(),[history,H]=useState([]),[view,V]=useState(0);
 const [filter,filterBy]=useState('');
 const [range,P]=useState({start:iso(Date.now()-29*86400000),end:iso(Date.now())});
 const [busy,B]=useState(false),[error,E]=useState(''),[notice,N]=useState(''),[delta,X]=useState(null);
 const [guest,G]=useState(null),[quick,Q]=useState(false),[voucher,U]=useState(null),[choice,I]=useState(''),[reason,J]=useState('');
 const [now,Z]=useState(Date.now()),lock=useRef({}),alert=useRef(null);
 const current=history[0],selected=history[view],state=current&&status(current,now);
 async function run(fn){
  if(lock.current.running)return;
  lock.current.running=true;B(true);E('');N('');
  try{await fn()}catch(e){E(e.message);setTimeout(()=>alert.current?.scrollIntoView({block:'center'}),10)}finally{lock.current.running=false;B(false)}
 }
 async function refresh(){
  const [a,b]=await Promise.all([api(unit,{op:'list',...range}),api(unit,null,'operations','&compactGuests=1')]);
  L(a);D(b);Z(Date.parse(a.now));
 }
 useEffect(()=>{if(unit)run(refresh)},[unit]);
 useEffect(()=>{if(!list)return;const offset=Date.parse(list.now)-Date.now();const timer=setInterval(()=>Z(Date.now()+offset),30000);return()=>clearInterval(timer)},[list]);
 function navigate(t){filterBy('');T(t);E('');N('');X(null);U(null);V(0);F(null);H([]);G(null);I('');J('')}
 async function open(number){
  const rows=await api(unit,{op:'history',number});
  if(!rows.length)throw Error('Proposta indisponível.');
  navigate('Proposta');H(rows);
 }
 async function write(op,values={}){
  const body={op,number:current?.number,rev:current?.rev,...values},key=JSON.stringify(body);
  if(lock.current.key!==key)Object.assign(lock.current,{key,request:crypto.randomUUID()});
  const result=await api(unit,{...body,request:lock.current.request});
  if(result.diverged){X(result);return}
  lock.current.key=null;
  if(result.reservation)invalidate('rooms');
  await open(result.number);
  N(result.reservation?'Reserva confirmada · '+result.reservation:'Versão registrada.');
  await refresh();
 }
 function edit(f){T('Editar');F(f);X(null);E('');N('')}
 function field(k,label,type='text',required=true,extra={}){
  return <label>{label}<input type={type} value={form[k]??''} required={required} maxLength={500} {...extra} onChange={e=>F({...form,[k]:e.target.value})}/></label>
 }
 const stats=summary(list?.items||[],now);
 async function showVoucher(id){
  try{const v=await api(unit,{op:'voucher',reservation:id});U(v);return v}catch(e){U(null);throw e}
 }
 const reservations=data?.reservations?.filter(x=>['reserved','occupied'].includes(x.status))||[];
 return <section className="client-panel hotel-sales">
 <div className="bar"><label>Unidade<select disabled={busy} value={unit||''} onChange={e=>select(e.target.value)}><option value="">Selecione</option>{scope.units.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
 {['Painel','Orçamentos','Vouchers'].map(t=><button key={t} disabled={busy||!unit} aria-pressed={t===tab} onClick={()=>{navigate(t);run(refresh)}}>{t}</button>)}
 {list&&<button className="main" disabled={busy} onClick={()=>{navigate('Editar');edit({adults:1,children:0,contacts:[list.brand?.address,list.brand?.phone,list.brand?.email].filter(Boolean).join(' · '),options:[blank()]})}}>Novo orçamento</button>}</div>
 {busy&&<p role="status">Processando…</p>}{error&&<p ref={alert} role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {unit&&<fieldset disabled={busy}>
 {['Painel','Orçamentos'].includes(tab)&&<>
 <div className="bar">{['start','end'].map((k,i)=><label key={k}>{i?'Até':'Criado de'}<input type="date" value={range[k]} onChange={e=>P({...range,[k]:e.target.value})}/></label>)}<button onClick={()=>run(refresh)}>Consultar</button></div>
 {list&&tab==='Painel'&&<>
 <div className="sales-grid">{Object.entries({'Orçamentos elaborados':list.items.length,...Object.fromEntries(Object.entries(statuses).map(([k,v])=>[v,stats.counts[k]])),'Taxa de conversão':stats.rate.toFixed(1)+'%','Vencem em 48 horas':stats.soon,'Potencial em aberto':money(stats.potential),'Reservas originadas':money(stats.booked)}).map(([k,v])=><div key={k} className="metric">{k}<strong>{v}</strong></div>)}</div>
 <p>Potencial pelo menor valor por orçamento aberto ou pela alternativa aprovada. Reservas pelo valor da conversão. Esses totais não representam recebimentos.</p></>}
 {list&&<label>Situação<select value={filter} onChange={e=>filterBy(e.target.value)}><option value="">Todas</option>{Object.entries(statuses).map(([k,label])=><option key={k} value={k}>{label}</option>)}</select></label>}
 {list&&<div className="scroll"><table><thead><tr>{['Cliente','Criação','Situação','Validade','Valor',''].map(k=><th key={k}>{k}</th>)}</tr></thead><tbody>
 {list.items.filter(r=>!filter||filter===status(r,now)).map(r=><tr key={r.number}><td>{r.name}</td><td>{day(r.created)}</td><td>{statuses[status(r,now)]}</td><td>{clock(r.expires,list.zone)} {actions[status(r,now)]&&Date.parse(r.expires)-now<=172800000?'· Vence em breve':''}</td><td>{money(r.value)}</td><td><button onClick={()=>run(()=>open(r.number))}>Abrir</button></td></tr>)}</tbody></table>{!list.items.some(r=>!filter||filter===status(r,now))&&<p>Nenhuma proposta para estes filtros.</p>}</div>}
 </>}
 {tab==='Editar'&&form&&<form onSubmit={e=>{e.preventDefault();run(()=>write('save',{form}))}}>
 <fieldset><legend>{current?'Revisar orçamento':'Novo orçamento'} · {list.author}</legend>
 <GuestPicker unit={unit} guests={form.guest?[{id:form.guest,name:form.name}]:[]} value={form.guest||''} label="Buscar hóspede cadastrado (opcional)" onChange={id=>{if(!id)F(f=>({...f,guest:''}))}} onSelect={g=>run(async()=>{
 const {guest:x}=await api(unit,null,'guests','&guestId='+g.id);F(f=>({...f,guest:x.id,name:x.name,phone:x.phone||'',email:x.email||''}));
 })}/>
 <div className="sales-grid">{field('name','Cliente ou potencial hóspede','text',true,{readOnly:!!form.guest,maxLength:160})}{field('phone','WhatsApp','tel',false,{maxLength:40})}{field('email','E-mail','email',false,{maxLength:255})}
 {field('arrival','Entrada','date')}{field('departure','Saída','date')}{field('adults','Adultos','number',true,{min:1})}{field('children','Crianças','number',true,{min:0})}
 {field('valid','Validade · '+list.zone,'datetime-local')}{field('payment','Condições de pagamento')}{field('cancel','Política de cancelamento')}{field('contacts','Endereço e contatos do estabelecimento')}{field('notes','Observações','text',false)}</div>
 {form.options.map((o,i)=><Alternative key={i} unit={unit} manager={scope.manageCatalog} data={data} form={form} o={o} index={i} change={patch=>F({...form,options:form.options.map((x,j)=>j===i?{...x,...patch}:x)})} remove={form.options.length>1?()=>F({...form,options:form.options.filter((_,j)=>i!==j)}):null}/>)}
 <p>O orçamento não bloqueia acomodações. Confira o total com serviços no rascunho antes de apresentar ao cliente.</p>
 <div className="bar"><button type="button" disabled={form.options.length>=12} onClick={()=>F({...form,options:[...form.options,blank()]})}>Adicionar alternativa</button>
 <button className="main">Calcular e salvar rascunho</button><button type="button" onClick={()=>current?T('Proposta'):navigate('Painel')}>Cancelar</button></div></fieldset></form>}
 {tab==='Proposta'&&selected&&<>
 <h2>{current.snapshot.name} · {statuses[state]}</h2>
 <label>Histórico de versões e situações<select value={view} onChange={e=>V(+e.target.value)}>{history.map((h,i)=><option key={h.rev} value={i}>v{h.rev} · {statuses[h.state]} · {clock(h.recorded,list.zone)} · {h.author} {h.reason}{h.expired_at?' · Expirado pelo sistema em '+clock(h.expired_at,list.zone):''}</option>)}</select></label>
 {view===0&&<>
 {(actions[state]||state==='expired')&&<div className="bar"><button onClick={()=>edit(revise(current.snapshot))}>Revisar orçamento</button>
 {actions[state]?.filter(k=>!['approved','declined','cancelled'].includes(k)).map(k=><button key={k} onClick={()=>run(()=>write('transition',{state:k}))}>{statuses[k]}</button>)}</div>}
 {actions[state]?.includes('approved')&&<div className="bar"><select aria-label="Alternativa aprovada" value={choice} onChange={e=>I(e.target.value)}><option value="">Alternativa aprovada</option>{current.snapshot.options.map((o,i)=><option key={i} value={i}>{i+1} · {o.room.name} · {money(o.amount)}</option>)}</select>
 <button disabled={choice===''} onClick={()=>run(()=>write('transition',{state:'approved',index:+choice}))}>Registrar aprovação</button></div>}
 {state==='approved'&&<article>
 {!current.snapshot.guest&&<><GuestPicker unit={unit} value={guest?.id||''} guests={guest?[guest]:[]} onSelect={G} onChange={id=>{if(!id)G(null)}}/>
 <button onClick={()=>run(async()=>{
 const name=current.snapshot.name,found=await api(unit,null,'guests','&lookup='+encodeURIComponent(name));
 if(found.items?.some(x=>x.name.trim().toLowerCase()===name.trim().toLowerCase())&&!window.confirm('Já existe um hóspede com este nome. Confirma que são pessoas diferentes?'))return;
 Q(true)
 })}>Cadastrar hóspede se ainda não existir</button></>}
 <button className="main" disabled={!current.snapshot.guest&&!guest} onClick={()=>{if(window.confirm('Confirmar reserva da alternativa '+(current.approved+1)+' para '+(guest?.name||current.snapshot.name)+'?'))run(()=>write('convert',{guest:guest?.id}))}}>Converter alternativa aprovada em reserva</button>
 {delta&&<p role="alert">Condições alteradas. Anterior {money(delta.previous)} · Atual {money(delta.current)}. Revise e obtenha nova aprovação. Gestores podem justificar uma diária manual na revisão.</p>}</article>}
 {actions[state]&&<details><summary>Recusa ou cancelamento</summary><label>Motivo<input maxLength={500} value={reason} onChange={e=>J(e.target.value)}/></label>
 {['declined','cancelled'].filter(s=>actions[state].includes(s)).map(s=><button disabled={!reason.trim()} key={s} onClick={()=>run(()=>write('transition',{state:s,reason}))}>{statuses[s]}</button>)}</details>}
 {current.reservation&&<button onClick={()=>{const id=current.reservation;navigate('Vouchers');run(()=>showVoucher(id))}}>Consultar voucher da reserva</button>}
 </>}
 <Document doc={selected} organization={organization} run={run}/>
 {quick&&<QuickGuest unit={unit} prefill={{name:current.snapshot.name,phone:current.snapshot.phone||'',email:current.snapshot.email||''}} onClose={()=>Q(false)} onSaved={g=>{G(g);Q(false);invalidate('guests')}}/>}
 </>}
 {tab==='Vouchers'&&<>
 <h2>Reservas confirmadas e hospedagens em andamento</h2>
 <select aria-label="Reserva" value={voucher?.number||''} onChange={e=>{const id=e.target.value;if(!id)U(null);else run(()=>showVoucher(id))}}><option value="">Selecione a reserva</option>
 {reservations.map(r=><option key={r.id} value={r.id}>{day(r.arrival)} · {data.guests?.find(g=>g.id===r.guest_id)?.name||r.guest_name||r.guest_id} · {data.rooms.find(h=>h.id===r.room_id)?.name}</option>)}</select>
 {voucher&&<Document key={voucher.number} doc={voucher} organization={organization} run={run} fresh={()=>showVoucher(voucher.number)}/>}</>}
 </fieldset>}</section>
}
