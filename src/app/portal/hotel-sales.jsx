"use client";
import {usePreparation} from './hotel-preparation';
import Dialog from './hotel-action-dialog';
import {useEffect,useRef,useState} from 'react';
import {GuestPicker,QuickGuest} from './hotel-guest-quick';
import {ServiceItems} from './hotel-services';
import {hotelPDF} from './hotel-pdf.mjs';
import {estimatedExpiry,policyText} from './hotel-stay-policy.mjs';
import Payment,{Ledger} from './hotel-payment.jsx';
import {depositInfo,money,day,clock,summary,revise,lines,status,statuses,actions} from './hotel-sales.mjs';
import './hotel-sales.css';
import {Center,Settings} from './hotel-sales-controls.jsx';
import {publicText,localDate} from './hotel-sales.mjs';


const blank=()=>({room:'',daily_variant:'',service_items:[],terms:''});
async function api(unit,body,kind='sales',extra='',send=fetch){
 const r=await send('/api/portal/hotelaria?kind='+kind+'&unit='+encodeURIComponent(unit)+extra,{cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})}).catch(()=>{throw Error('Conexão interrompida. Repita sem alterar os dados para recuperar a mesma operação.')});
 const result=await r.json().catch(()=>{throw Error('Resposta indisponível. Confira a conexão e tente novamente sem alterar o formulário.')});if(!r.ok)throw Error(result.message||'Falha ao consultar a unidade.');return result;
}
function Alternative({unit,data,form,o,change,remove,index,manager,onEntry}){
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
 const option=offers?.options?.find(x=>String(x.id)===o.daily_variant);
 const [fees,setFees]=useState([]);const [terms,setTerms]=useState(null);
 const [total,setTotal]=useState(null);
 useEffect(()=>{
  onEntry(null);setFees([]);setTerms(null);setTotal(null);let live=true;
  if(!option||o.service_items.some(x=>!x.service_id||!Number(x.quantity))||o.manual&&(!o.nightly||!o.reason?.trim()))return;
  const timer=setTimeout(()=>api(unit,{action:'quote',room:o.room,arrival,departure,adults,children,companions:[],early_at:o.early_at,late_at:o.late_at,schedule_reason:o.schedule_reason,service_items:o.service_items,daily_variant:o.manual?'':o.daily_variant,rate_override:!!o.manual,nightly:o.nightly,override_reason:o.reason},'operations')
    .then(q=>{if(live){setFees(q.schedule_lines||[]);setTotal(money(q.grand_total??q.total));setTerms(q.lodging_policy);onEntry(Date.parse(q.planned_checkin_at))}}).catch(e=>live&&setTotal(e.message)),350);
  return()=>{live=false;clearTimeout(timer)};
 },[key,option,o.manual,o.nightly,o.reason,o.service_items,o.early_at,o.late_at,o.schedule_reason]);
 return <fieldset><legend>Alternativa {index+1}</legend>
 <div className="sales-grid"><label>Acomodação · tipo, categoria e ocupação<select required value={o.room} onChange={e=>change({room:e.target.value,daily_variant:''})}>
 <option value="">Selecione</option>{data.rooms.map(r=><option key={r.id} value={r.id} disabled={Number(adults)+Number(children)>r.capacity||r.state==='maintenance'||r.state===null||data.reservations?.some(x=>x.room_id===r.id&&['reserved','occupied'].includes(x.status)&&arrival&&departure&&x.arrival<departure&&x.departure>arrival)}>{[r.name,r.accommodation_type,r.category,r.occupancy_type].join(' · ')}</option>)}</select></label>
 <label>Modalidade e tarifa<select required value={option?.id||''} onChange={e=>change({daily_variant:e.target.value})}>
 <option value="">Selecione uma diária</option>{offers?.options?.map(x=><option key={x.id} value={x.id}>{x.name} · {money(x.total)}</option>)}</select></label></div>
 {offers?.error&&<p role="alert">{offers.error}</p>}
 {offers&&!offers.error&&!offers.options?.length&&<p>{offers.issues?.join(' · ')||'Sem diária disponível.'}</p>}
 {option&&<div>{option.nights.map(n=><p key={n.date}>{day(n.date)} · {n.tariff_name||n.daily_name} · {money(n.amount)}</p>)}{option.package_name}</div>}
 {option&&<details open={!!(o.early_at||o.late_at)}><summary>Contratar horários especiais</summary>
 <p>Preencha apenas os horários solicitados. Confira o valor antes de emitir.</p>
 <div className="sales-grid">{[['early_at','Entrada antecipada'],['late_at','Saída tardia']].map(([k,label])=><label key={k}>{label}<input type="time" value={o[k]||''} onChange={e=>change({[k]:e.target.value})}/></label>)}</div>
 {(o.early_at||o.late_at)&&<label>Justificativa da autorização<input required maxLength={500} value={o.schedule_reason||''} onChange={e=>change({schedule_reason:e.target.value})}/></label>}</details>}
 <ServiceItems services={data.services||[]} items={o.service_items} onChange={service_items=>change({service_items})}/>
 {manager&&<label><span><input type="checkbox" checked={!!o.manual} onChange={e=>change({manual:e.target.checked})}/> Aplicar diária manual autorizada para desconto ou acréscimo</span></label>}
 {o.manual&&<div className="sales-grid"><label>Diária ajustada (R$)<input type="number" min="0" step=".01" required value={o.nightly??''} onChange={e=>change({nightly:e.target.value})}/></label>
 <label>Justificativa<input required maxLength={500} value={o.reason||''} onChange={e=>change({reason:e.target.value})}/></label></div>}
 <label>Condições desta alternativa<input maxLength={1000} value={o.terms||''} onChange={e=>change({terms:e.target.value})}/></label>
 {fees.map(f=><p key={f.kind}>{f.name} · {f.minutes} min · {money(f.total)}</p>)}{terms&&<p>{policyText(terms)}</p>}{option&&<strong className="amount">Total da alternativa · {total||'A calcular'}</strong>}
 {remove&&<button type="button" onClick={remove}>Remover alternativa</button>}
 </fieldset>;
}
function Document({doc,organization,run,fresh}){
 const voucher=!doc.snapshot;
 
 
 const content=lines(doc),title=voucher?'Voucher de hospedagem':doc.pendingUntil?'Pré-reserva não confirmada':'Orçamento de hospedagem';
 const brand=(doc.snapshot||doc).brand,company=brand?.name||'Hospedagem';
 const logoUrl=brand?.logo||null;
 async function output(mode){
  const target=mode==='pdf'?null:window.open('about:blank','_blank');
  if(target)target.opener=null;
  try{
  const live=voucher?await fresh():doc;
  if(!voucher&&['email','whatsapp'].includes(mode)){
   const [latest]=await fresh();
   if(!latest||latest.rev!==doc.rev||!actions[status(latest,Date.now())]||latest.state==='draft')throw Error('Proposta vencida ou alterada. Reabra a Central.');
  }
  const rows=lines(live),name=(voucher?'Voucher-':'Orcamento-')+(live.code||live.number);
  const text=[publicText(company),title,...rows.map(r=>r.join(' · '))].join('\n');
  if(mode==='email'||mode==='whatsapp'){
   const phone=String(live.snapshot?.phone||'').replace(/\D/g,'');
   const number=[10,11].includes(phone.length)?'55'+phone:phone;
   const url=mode==='email'?'mailto:'+encodeURIComponent(live.snapshot?.email||'')+'?subject='+encodeURIComponent(title)+'&body=':'https://wa.me/'+number+'?text=';
   const a=document.createElement('a');a.href=url+encodeURIComponent(text);a.target='_blank';a.rel='noreferrer noopener';if(target)target.location.replace(a.href);else a.click();return;
  }
  const blob=await hotelPDF({commercial:true,draft:!voucher&&!live.snapshot.issued&&live.state==='draft',title,company:publicText(company),logoUrl,meta:[live.code,live.snapshot?.issued&&'Emissão '+clock(live.snapshot.issued,live.snapshot.zone),live.expires&&live.state!=='draft'&&'Validade '+clock(live.expires,live.snapshot.zone)].filter(Boolean).join('   •   '),columns:[['field','Informação'],['value','Detalhes']],rows,name,download:mode==='pdf'});
  if(mode==='print'){
   const url=URL.createObjectURL(blob);
   const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener';if(target)target.location.replace(url);else a.click();setTimeout(()=>URL.revokeObjectURL(url),120000);
  }
  }catch(err){target?.close();throw err}
 }
 return <>
 <div className="bar">{[['pdf','Baixar PDF'],['print','Abrir PDF para imprimir'],...(voucher||actions[status(doc,Date.now())]&&doc.state!=='draft'&&!doc.archived?[['whatsapp','WhatsApp'],['email','E-mail']]:[])].map(([k,label])=><button key={k} onClick={()=>run(()=>output(k))}>{label}</button>)}</div>
 <section className="sheet sales-print"><img alt={company} src={logoUrl||'/branding/plenium-symbol.png'}/><h2>{title}</h2>
 {doc.state==='draft'&&<strong>RASCUNHO</strong>}
 {content.map(([k,...v],i)=><div key={i} className={/Total|Saldo pendente/.test(k)?'row amount':'row'}><strong>{k}</strong><span>{v.join(' · ')}</span></div>)}<small>Powered by PLENIUM</small></section></>;
}
export default function Sales({unit,onUnitChange,...props}){
 const [scope,S]=useState(),[error,E]=useState('');
 useEffect(()=>{let live=true;E('');S(null);api(unit||'').then(x=>{if(live){S(x);if(!unit&&x.unit)onUnitChange(x.unit)}}).catch(e=>live&&E(e.message));return()=>{live=false}},[unit]);
 if(error)return <p role="alert">{error}</p>;
 if(!scope)return <p>Consultando unidades…</p>;
 if(unit&&scope.unit!==unit)return <p>Consultando unidade…</p>;
 return <Workspace key={unit} {...props} unit={unit} scope={scope} select={onUnitChange}/>;
}
function Workspace({resume,resumed,onConfigure,settings,unit,scope,organization,invalidate,select}){
 const [sendPreparation,preparationDialog]=usePreparation(unit);
 const [tab,T]=useState('Orçamentos'),[form,F]=useState(null),[data,D]=useState(),[list,L]=useState(),[history,H]=useState([]),[view,V]=useState(0);
 const [now,Z]=useState(Date.now()),lock=useRef({}),alert=useRef(null);
 const [pin,setPin]=useState(null),[entries,setEntries]=useState({});
 const expiry=estimatedExpiry(now,list?.config,form?.options?.map((_,i)=>entries[i])||[]);
 const preview=expiry&&clock(expiry,list.zone);
 const [range,P]=useState({start:'',end:''});
 const [busy,B]=useState(false),[error,E]=useState(''),[notice,N]=useState(''),[delta,X]=useState(null);
 const [guest,G]=useState(null),[quick,Q]=useState(false),[voucher,U]=useState(null),[choice,I]=useState(''),[reason,J]=useState('');
 const [payment,setPayment]=useState(null);
 const current=history[0],selected=history[view],state=current&&status(current,now);
 async function run(fn){
  if(lock.current.running)return;
  lock.current.running=true;B(true);E('');N('');
  try{await fn()}catch(e){E(e.message);setTimeout(()=>alert.current?.scrollIntoView({block:'center'}),10)}finally{lock.current.running=false;B(false)}
 }
 async function refresh(target){
  if(settings){L(await api(unit,{op:'settings'}));return}
  const a=await api(unit,{op:'list'});
  if(a.version==null)throw Error('Aplique a migração comercial 11.1.1 no Supabase.');
  L(a);Z(Date.parse(a.now));
  if(!list)P({start:localDate(Date.parse(a.now)-29*86400000,a.zone),end:localDate(a.now,a.zone)});
  if(!data||target==='Vouchers'||target==='Orçamentos'||tab==='Proposta')D(await api(unit,null,'operations','&compactGuests=1'));
 }
 useEffect(()=>{if(unit)run(async()=>{await refresh();if(resume&&!settings){await open(resume);resumed()}})},[unit]);
 useEffect(()=>{if(!list?.now)return;const offset=Date.parse(list.now)-Date.now();const timer=setInterval(()=>Z(Date.now()+offset),1000);return()=>clearInterval(timer)},[list]);
 function navigate(t){setPayment(null);setPin(null);T(t);E('');N('');X(null);U(null);V(0);F(null);H([]);G(null);I('');J('')}
 async function open(number){
  const rows=await api(unit,{op:'history',number});
  if(!rows.length)throw Error('Proposta indisponível.');
  navigate('Proposta');H(rows);
 }
 async function write(op,values={}){
  const body={op,number:current?.number,rev:current?.rev,...values},key=JSON.stringify(body);
  if(lock.current.key!==key)Object.assign(lock.current,{key,request:crypto.randomUUID()});
  const result=await api(unit,{...body,request:lock.current.request},'sales','',sendPreparation);
  if(result.diverged){setPayment(null);X(result);return}
  if(op==='review'){setPayment(result);lock.current.key=null;return}
  if(op==='save'){
   const a=await api(unit,{op:'list'}).catch(()=>{throw Error(result.code+' foi gravado. Repita sem alterar os campos para recarregar a Central.')});
   if(!a.items.some(x=>x.number===result.number))throw Error('Gravação recebida, mas a consulta não confirmou o orçamento. Repita sem alterar os campos.');
   L(a);Z(Date.parse(a.now));navigate('Orçamentos');setPin(result.number);
   N(result.code+' · Rascunho salvo com sucesso.');lock.current.key=null;return;
  }
  lock.current.key=null;
  setPayment(null);invalidate?.('rooms');
  await open(result.number);
  N(result.reservation?'Reserva confirmada':op==='receive'?'Adiantamento registrado. Abra a efetivação para continuar.':op==='refund'?'Estorno registrado.':'Versão registrada.');
  await refresh();
 }
 function edit(f){T('Editar');F(f);X(null);E('');N('')}
 function field(k,label,type='text',required=true,extra={}){
  return <label>{label}<input type={type} value={form[k]??''} required={required} maxLength={500} {...extra} onChange={e=>F({...form,[k]:e.target.value})}/></label>
 }
 const panel=(list?.items||[]).filter(x=>{const d=localDate(x.created,list.zone);return (!range.start||d>=range.start)&&(!range.end||d<=range.end)});
 const stats=summary(panel,now);
 async function showVoucher(id){
  try{const v=await api(unit,{op:'voucher',reservation:id});U(v);return v}catch(e){U(null);throw e}
 }
 const reservations=data?.reservations?.filter(x=>['reserved','occupied'].includes(x.status))||[];
 return <section className="client-panel hotel-sales">
 {preparationDialog}
 <div className="bar"><label>Unidade<select disabled={busy} value={unit||''} onChange={e=>select(e.target.value)}><option value="">Selecione</option>{scope.units.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
 {!settings&&['Painel','Orçamentos','Vouchers'].map(t=><button key={t} disabled={busy||!unit} aria-pressed={t===tab} onClick={()=>{navigate(t);run(()=>refresh(t))}}>{t}</button>)}
 {!settings&&list&&data&&<button className="main" disabled={busy} onClick={()=>{navigate('Editar');edit({adults:1,children:0,cancel:list.config?.cancel||'',version:list.version,options:[blank()]})}}>Novo orçamento</button>}</div>
 {busy&&<p role="status">Processando…</p>}{tab!=='Editar'&&error&&<div ref={alert} role="alert">{error}
 {onConfigure&&['Dados do negócio','Unidades','Usuários e permissões','Política de Hospedagem','Comercial'].filter(k=>error.includes(k)).map(k=><button key={k} type="button" onClick={()=>onConfigure(k,current?.state==='draft'?current.number:null)}>Abrir {k}</button>)}</div>}{notice&&<p role="status">{notice}</p>}
 {unit&&<fieldset disabled={busy}>
 {settings&&list&&<p>{list.policy.persisted?'Horários registrados na Política de Hospedagem.':'Horários padrão. Salve a Política de Hospedagem antes de emitir.'}</p>}
 {settings&&list&&<Settings key={list.version} data={list} save={config=>run(async()=>{
   const body={op:'configure',config,version:list.version},key=JSON.stringify(body);
   if(lock.current.key!==key)Object.assign(lock.current,{key,request:crypto.randomUUID()});
   const saved=await api(unit,{...body,request:lock.current.request});L({...list,...saved});N('Configurações salvas.');lock.current.key=null;
 })}/>}
 {!settings&&tab==='Painel'&&<>
 <div className="bar">{['start','end'].map((k,i)=><label key={k}>{i?'Até':'Criado de'}<input type="date" value={range[k]} onChange={e=>P({...range,[k]:e.target.value})}/></label>)}<button onClick={()=>run(refresh)}>Consultar</button></div>
 {list&&tab==='Painel'&&<>
 <div className="sales-grid">{Object.entries({'Orçamentos elaborados':panel.length,...Object.fromEntries(Object.entries(statuses).map(([k,v])=>[v,stats.counts[k]])),'Taxa de conversão':stats.rate.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+'%','Vencem em 48 horas':stats.soon,'Potencial em aberto':money(stats.potential),'Reservas originadas':money(stats.booked)}).map(([k,v])=><div key={k} className="metric">{k}<strong>{v}</strong></div>)}</div>
 <p>Potencial pelo menor valor por orçamento aberto ou pela alternativa aprovada. Reservas pelo valor da conversão. Esses totais não representam recebimentos.</p></>}
 </>}
 {!settings&&list&&tab==='Orçamentos'&&<Center list={list} now={now} pin={pin} open={number=>run(()=>open(number))}/>}
 {tab==='Editar'&&form&&<Dialog guard wide title={current?'Revisar orçamento':'Novo orçamento'} busy={busy} error={error&&<>{error}{onConfigure&&['Dados do negócio','Unidades','Usuários e permissões','Política de Hospedagem','Comercial'].filter(k=>error.includes(k)).map(k=><button key={k} type="button" onClick={()=>{if(window.confirm('Abrir configuração? As alterações ainda não salvas serão descartadas.'))onConfigure(k,current?.state==='draft'?current.number:null)}}>Abrir {k}</button>)}</>} onClose={()=>current?T('Proposta'):navigate('Orçamentos')} footer={<button className="main" form="offer-editor" disabled={busy}>Calcular e salvar rascunho</button>}><form id="offer-editor" onInvalid={e=>E('Confira o campo '+(e.target.closest('label')?.firstChild?.textContent||'obrigatório')+'.')} onSubmit={e=>{e.preventDefault();run(()=>write('save',{form}))}}>
 <fieldset><legend>Identificação do cliente · {list.author||'Confira Usuários e permissões'}</legend>
 <GuestPicker unit={unit} guests={form.guest?[{id:form.guest,name:form.name}]:[]} value={form.guest||''} label="Buscar hóspede cadastrado (opcional)" onChange={id=>{if(!id)F(f=>({...f,guest:''}))}} onSelect={g=>run(async()=>{
 const {guest:x}=await api(unit,null,'guests','&guestId='+g.id);F(f=>({...f,guest:x.id,name:x.name,phone:x.phone||'',email:x.email||''}));
 })}/>
 <div className="sales-grid">{field('name','Cliente ou potencial hóspede','text',true,{readOnly:!!form.guest,maxLength:160})}{field('phone','WhatsApp','tel',false,{maxLength:40})}{field('email','E-mail','email',false,{maxLength:255})}
 </div></fieldset><fieldset><legend>Hospedagem</legend><div className="sales-grid">{field('arrival','Entrada','date')}{field('departure','Saída','date')}{field('adults','Adultos','number',true,{min:1})}{field('children','Crianças','number',true,{min:0})}
 </div></fieldset><fieldset><legend>Composição comercial</legend>
 {form.options.map((o,i)=><Alternative key={i} onEntry={time=>setEntries(old=>({...old,[i]:time}))} unit={unit} manager={scope.manageCatalog} data={data} form={form} o={o} index={i} change={patch=>F({...form,options:form.options.map((x,j)=>j===i?{...x,...patch}:x)})} remove={form.options.length>1?()=>F({...form,options:form.options.filter((_,j)=>i!==j)}):null}/>)}
 <p>O orçamento não bloqueia acomodações. Confira o total com serviços no rascunho antes de apresentar ao cliente.</p>
 <div className="bar"><button type="button" disabled={form.options.length>=12} onClick={()=>F({...form,options:[...form.options,blank()]})}>Adicionar alternativa</button>
 </div></fieldset>
 <fieldset><legend>Condições comerciais</legend>
 {!list.config&&<p>É possível salvar um rascunho. Antes de emitir, defina o prazo e as condições em Configurações → Comercial e revise o rascunho.</p>}
 <strong>Validade se emitido agora, limitada à entrada mais cedo · {preview||'Aguardando as cotações'} · {list.zone}</strong>
 <p>Pagamento · {list.config?.payment||'A configurar'}</p>
 <label>Política de cancelamento<textarea readOnly={!scope.manageCatalog} maxLength={1000} value={form.cancel||''} onChange={e=>F({...form,cancel:e.target.value})}/></label>
 <label>Observações<textarea maxLength={1500} value={form.notes||''} onChange={e=>F({...form,notes:e.target.value})}/></label>
 <p>{[list.brand?.name,list.contacts||'Solicite à administração a atualização dos contatos em Dados do negócio.'].filter(Boolean).join(' · ')}</p>
 </fieldset></form></Dialog>}
 {tab==='Proposta'&&selected&&<>
 <h2>{current.code} · {current.snapshot.name} · {current.pendingUntil&&state==='approved'?'Pré-reserva · aguardando pagamento ou efetivação':statuses[state]}</h2>
 <label>Histórico de versões e situações<select value={view} onChange={e=>V(+e.target.value)}>{history.map((h,i)=><option key={h.rev} value={i}>v{h.rev} · {statuses[h.state]} · {clock(h.recorded,list.zone)} · {publicText(h.author)||'Autoria histórica indisponível'} {h.reason}{h.expired_at?' · Expirado pelo sistema em '+clock(h.expired_at,list.zone):''}</option>)}</select></label>
 {view===0&&<>
 {state==='draft'&&<button onClick={()=>run(()=>write('refresh'))}>Atualizar dados do rascunho</button>}
 {data&&(actions[state]||state==='expired')&&<div className="bar"><button onClick={()=>edit({...revise(current.snapshot),...(!scope.manageCatalog?{options:revise(current.snapshot).options.map(o=>({...o,manual:false}))}:{}),version:list.version,cancel:scope.manageCatalog&&current.snapshot.configVersion===list.version?current.snapshot.cancel:list.config?.cancel||''})}>{state==='draft'?'Editar rascunho':state==='expired'?'Revisar para reemitir':'Revisar orçamento'}</button>
 {actions[state]?.filter(k=>!['approved','declined','cancelled'].includes(k)).map(k=><button key={k} onClick={()=>run(()=>write('transition',{state:k}))}>{state==='draft'?'Emitir orçamento':statuses[k]}</button>)}</div>}
 {actions[state]?.includes('approved')&&<div className="bar"><select aria-label="Alternativa aprovada" value={choice} onChange={e=>I(e.target.value)}><option value="">Alternativa aprovada</option>{current.snapshot.options.map((o,i)=><option key={i} value={i}>{i+1} · {o.room.name} · {money(o.amount)}</option>)}</select>
 <button disabled={choice===''} onClick={()=>run(()=>write('transition',{state:'approved',index:+choice}))}>Registrar aprovação</button></div>}
 {current.pendingUntil&&<p>{state==='expired'?'Prazo encerrado. Confira eventuais devoluções com a gestão.':'Aguardando pagamento ou efetivação'} · {clock(current.pendingUntil,list.zone)}</p>}
 <Ledger items={current.advances} zone={list.zone} refund={scope.manageCatalog?v=>run(()=>write('refund',v)):null}/>
 {payment&&<Payment row={current} payment={payment} execute={(op,v)=>run(()=>write(op,{guest:guest?.id,...v}))} busy={busy} error={error} close={()=>setPayment(null)}/>}
 {state==='approved'&&<article>
 {!current.snapshot.pendingGuest&&!current.snapshot.guest&&<><GuestPicker unit={unit} value={guest?.id||''} guests={guest?[guest]:[]} onSelect={G} onChange={id=>{if(!id)G(null)}}/>
 {guest?.registration_state==='pre'&&<mark>Pré-cadastro · completar antes do check-in</mark>}
 {scope.manageCatalog&&<button onClick={()=>run(async()=>{
 const name=current.snapshot.name,found=await api(unit,null,'guests','&lookup='+encodeURIComponent(name));
 if(found.items?.some(x=>x.name.trim().toLowerCase()===name.trim().toLowerCase())&&!window.confirm('Já existe um hóspede com este nome. Confirma que são pessoas diferentes?'))return;
 Q(true)
 })}>Cadastrar hóspede se ainda não existir</button>}</>}
 <button className="main" disabled={busy||(!current.snapshot.pendingGuest&&!current.snapshot.guest&&!guest)} onClick={()=>{if(depositInfo(current.snapshot,current.snapshot.options[current.approved].amount)?.amount)return run(()=>write('review',{guest:guest?.id}));if(window.confirm('Confirmar reserva da alternativa '+(current.approved+1)+' para '+(guest?.name||current.snapshot.name)+'?'))run(()=>write('convert',{guest:guest?.id}))}}>Converter alternativa aprovada em reserva</button>
 {delta&&<p role="alert">Condições alteradas. Anterior {money(delta.previous)} · Atual {money(delta.current)}. Revise e obtenha nova aprovação. Gestores podem justificar uma diária manual na revisão.</p>}</article>}
 {actions[state]&&<details><summary>Recusa ou cancelamento</summary><label>Motivo<input maxLength={500} value={reason} onChange={e=>J(e.target.value)}/></label>
 {['declined','cancelled'].filter(s=>actions[state].includes(s)).map(s=><button disabled={!reason.trim()} key={s} onClick={()=>run(()=>write('transition',{state:s,reason}))}>{statuses[s]}</button>)}</details>}
 {current.reservation&&<button onClick={()=>{const id=current.reservation;navigate('Vouchers');run(()=>showVoucher(id))}}>Consultar voucher da reserva</button>}
 </>}
 <Document fresh={()=>api(unit,{op:'history',number:selected.number})} doc={{...selected,archived:view!==0}} organization={organization} run={run}/>
 {quick&&<QuickGuest unit={unit} prefill={{name:current.snapshot.name,phone:current.snapshot.phone||'',email:current.snapshot.email||''}} onClose={()=>Q(false)} onSaved={g=>{G(g);Q(false);invalidate('guests')}}/>}
 </>}
 {tab==='Vouchers'&&<>
 <h2>Reservas confirmadas e hospedagens em andamento</h2>
 <select aria-label="Reserva" value={voucher?.number||''} onChange={e=>{const id=e.target.value;if(!id)U(null);else run(()=>showVoucher(id))}}><option value="">Selecione a reserva</option>
 {reservations.map(r=><option key={r.id} value={r.id}>{day(r.arrival)} · {data.guests?.find(g=>g.id===r.guest_id)?.name||r.guest_name||'Hóspede'} · {data.rooms.find(h=>h.id===r.room_id)?.name}</option>)}</select>
 {voucher&&<Document key={voucher.number} doc={voucher} organization={organization} run={run} fresh={()=>showVoucher(voucher.number)}/>}</>}
 </fieldset>}</section>
}
