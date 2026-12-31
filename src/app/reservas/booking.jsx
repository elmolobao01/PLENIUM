'use client';
import {documentKey} from '../../lib/hotel-document.mjs';
import {onlineExtras} from './extras.mjs';
import {Month,Code} from './flow';
import {useEffect,useState,useRef} from 'react';
import {hotelPDF} from '../portal/hotel-pdf.mjs';
const add=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
const date=s=>s.split('-').reverse().join('/');
const money=v=>v==null?'Consulte a recepção':Number(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const when=(s,zone)=>new Date(s).toLocaleString('pt-BR',{timeZone:zone||undefined,dateStyle:'short',timeStyle:'short'});
function PaymentNotice(){
 return <aside role="note" style={{background:'#fff5df',color:'#573600',padding:16,borderRadius:10,margin:'12px 0'}}>
 <strong>A pré-reserva não garante a hospedagem.</strong>
 <p>Você tem até 1 hora para pagar a partir da emissão do QR Code Pix ou da disponibilização do link de cartão. Se o check-in ocorrer antes, vale o horário de entrada.</p>
 <p><strong>Sem pagamento confirmado pela pousada dentro do prazo, a pré-reserva será cancelada automaticamente.</strong> Se já pagou e a confirmação estiver pendente, contate a pousada antes do prazo.</p>
 <p>A pousada vai conferir o pagamento e confirmar a transação. Sua reserva só estará garantida após a confirmação da pousada nesta página.</p>
 Se a reserva não for efetivada, a pousada reembolsará integralmente o valor pago.
 </aside>
}
const labels={completed:'Hospedagem encerrada',closed:'Fora de venda',restricted:'Restrição tarifária',free:'Disponível',limited:'Última vaga',full:'Indisponível',holding:'Finalize sua solicitação',pending:'Em análise',confirmed:'Reserva confirmada',rejected:'Solicitação recusada',cancelled:'Cancelada',expired:'Prazo encerrado'};
function ink(color){
 if(!/^#[0-9a-f]{6}$/i.test(color))return '#fff';
 const [r,g,b]=color.slice(1).match(/../g).map(x=>(parseInt(x,16)/255)**2.2);return r*.213+g*.715+b*.072>.18?'#071421':'#fff';
}
function WelcomeGallery({categories}){
 const [index,select]=useState(0);
 const [failed,discard]=useState([]);
 const photos=categories.flatMap(({name,gallery,photo})=>
   [...new Set([...(gallery||[]),photo])].filter(url=>url&&!failed.includes(url)).map(url=>({name,url})));
 const [paused,pause]=useState(false),[hover,over]=useState(false);
 useEffect(()=>{if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)pause(true)},[]);
 useEffect(()=>{
  if(paused||hover||photos.length<2)return;
  const timer=setInterval(()=>{if(!document.hidden)select(i=>(i+1)%photos.length)},5000);
  return ()=>clearInterval(timer);
 },[paused,hover,photos.length,index]);
 if(!photos.length)return null;
 const at=index%photos.length;
 const {name,url}=photos[at];
 return <figure onMouseEnter={()=>over(true)} onMouseLeave={()=>over(false)} className="welcome115"  aria-label="Fotos das acomodações">
   <img key={url} src={url} alt={name} referrerPolicy="no-referrer" onError={()=>discard(old=>[...old,url])}/>
    {photos.length>1&&<button type="button" className="pause116" aria-label={paused?'Reproduzir fotos':'Pausar fotos'} onClick={()=>pause(v=>!v)}>{paused?'▶':'Ⅱ'}</button>}
   <figcaption>
    <span aria-live="off"><strong>{name}</strong>{photos.length>1&&<small>Foto {at+1} de {photos.length}</small>}</span>
    {photos.length>1&&<><button type="button" aria-label="Foto anterior" onClick={()=>select((at+photos.length-1)%photos.length)}>‹</button>
    <button type="button" aria-label="Próxima foto" onClick={()=>select((at+1)%photos.length)}>›</button></>}
   </figcaption>
 </figure>
}
function Quote({q}){
 return <><strong>{q.label} · {q.nights.length} diária(s)</strong>
 <p>Entrada {when(q.entry,q.zone)} · Saída {when(q.exit,q.zone)}<br/>{q.adults} adulto(s) e {q.children} criança(s)</p>
 {q.nights.map(n=><div key={n.date} className="line113">{date(n.date)} · {n.tariff} <b>{money(n.amount)}</b>
 {n.base!=null&&n.amount!==n.base&&<small>Base {money(n.base)} · Ajuste líquido {money(n.amount-n.base)}</small>}
 {n.rules.map((r,i)=><small key={i}>{r.name} · {money(r.amount)}</small>)}{n.packageAdjustment!=null&&<small>Ajuste de pacote {money(n.packageAdjustment)}</small>}
 {n.includes.length>0&&<small>Inclui {n.includes.join(', ')}</small>}</div>)}
 {q.extras.map((s,i)=><div key={i}>{s.qty} × {s.name} · {money(s.total)}</div>)}
 {q.discount>0&&<small>Desconto direto já aplicado de {money(q.discount)}</small>}
 <div className="price113">Total {money(q.total)}</div>
 {q.prep==='B'&&<p role="alert">O intervalo entre hospedagens é curto. A entrada depende da liberação após a limpeza.</p>}
 {q.prep==='C'&&<p role="alert">Preparação prioritária. A confirmação depende da autorização da gestão.</p>}</>
}
export default function Booking({slug}){
 const [page,setPage]=useState(),[s,setSearch]=useState(),[result,list]=useState(),[current,show]=useState(),[person,fill]=useState({}),[busy,wait]=useState(false),[msg,say]=useState(''),[now,time]=useState(Date.now());
 const [dates,ready]=useState(false),[fraction,portion]=useState(50),[mode,payBy]=useState('pix');
 const payment=current?.pay;
 const locked=useRef(false),token=useRef(''),retry=useRef(null);
 const patch=d=>{refreshNow(0);explain("");setSearch({...s,...d});list(null);say('')};
 async function api(op,args={},signal){
 const r=await fetch('/api/reservas/'+slug,{signal,referrerPolicy:'same-origin',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,...args})});
 const x=await r.json();if(!r.ok)throw Error(x.message);return x;
 }
 async function run(fn){
 if(locked.current)return;
 locked.current=true;wait(true);say('');
 try{await fn()}catch(e){say(e.message);window.scrollTo(0,0)}finally{locked.current=false;wait(false)}
 }
 const resume=async(op='status',args={})=>{const x=await api(op,{token:token.current,...args});show(x);time(Date.now());if(x.state!=='holding')fill({});if(op!=='status')window.scrollTo(0,0)};
 const start=async()=>{
 const p=await api('open');setPage(p);ready(false);
 setSearch({arrival:p.today,departure:add(p.today,p.minStay),category:'',adults:'',children:0,extras:[]});
 };
 useEffect(()=>{run(async()=>{token.current=location.hash.slice(1);if(token.current){await resume();try{setPage(await api('open'))}catch{} }else await start()})},[]);
 useEffect(()=>{if(!['holding','pending'].includes(current?.state))return;
 const timer=setInterval(()=>time(Date.now()),1000);
 const poll=setInterval(()=>run(()=>resume()),45000);
 return ()=>{clearInterval(timer);clearInterval(poll)}},[current?.state]);
 const terms=current?.terms||page,q=current?.quote,v=current?.voucher;
 const cat=page?.categories.find(i=>i.name===s?.category);
 const color=page?.color||'#18554c';
 const rows=v&&[['Reserva',v.bookingCode],['Hóspede',v.name],['Acomodação',v.category||current.category],['Entrada',when(v.entry,v.zone)],['Saída',when(v.exit,v.zone)],['Modalidade',terms.label],['Incluídos',[...new Set(q.nights.flatMap(n=>n.includes))].join(', ')||'Conforme diária'],...(v.extras||q.extras).map(i=>[i.name,money(i.total)]),['Total',money(v.amount)],['Pagamentos confirmados',money(v.paid)],['Saldo pendente',money(v.balance)],['Crédito',money(v.credit??0)],['Pagamento',terms.payment],['Cancelamento',terms.cancel],['Contato',terms.contacts]];
 const minutes=current?Math.max(0,Math.ceil((Date.parse(current.expires)-now)/60000)):0;
 const [refresh,refreshNow]=useState(0),[problem,explain]=useState('');
 const nights=s?(Date.parse(s.departure)-Date.parse(s.arrival))/86400000:0;
 useEffect(()=>{
  if(!dates||current||!s||!refresh)return;
  list(null);explain('');
  if(!cat||!Number.isInteger(s.adults)||!Number.isInteger(s.children)||s.adults<1||s.children<0||s.adults+s.children>cat.capacity){
   explain('Confira a quantidade de hóspedes e a capacidade da categoria.');return
  }
  if(!(nights>=page.minStay&&nights<=page.maxStay)){explain('Escolha um período entre '+page.minStay+' e '+page.maxStay+' noites.');return}
  const ctrl=new AbortController();
  const timer=setTimeout(async()=>{
   try{
    const x=await api('search',{search:s},AbortSignal.any([ctrl.signal,AbortSignal.timeout(18000)]));
    if(ctrl.signal.aborted)return;
    if(!Array.isArray(x.offers))throw Error('Resposta incompleta. Consulte novamente.');
    list(x);
   }catch(e){if(!ctrl.signal.aborted)explain(e.name==='TimeoutError'?'A consulta demorou. Tente novamente.':e.message||'Falha ao consultar disponibilidade.')}
  },260);
  return()=>{clearTimeout(timer);ctrl.abort()}
 },[s,dates,current,refresh,page]);
 return <main className="on113" style={{'--accent113':color,'--ink113':ink(color)}}>
 <header className="box113 hero113">{page?.logo&&<img alt="" src={page.logo} style={{maxWidth:148,maxHeight:80,background:'white',borderRadius:8}}/>}
 <small>RESERVAS ONLINE</small><h1>{terms?.name||'Hospedagem'}</h1>{terms?.contacts}{terms?.contacts&&/^\+?[\d ()-]{10,21}$/.test(terms.contacts)&&<p><a href={'https://wa.me/'+terms.contacts.replace(/\D/g,'').replace(/^(?=\d{10,11}$)/,'55')}>WhatsApp</a></p>}</header>
 {msg&&<p role="alert">{msg}</p>}
 <fieldset disabled={busy}>
 {current?<div className="box113"><h2 role="status">{current.state==='pending'? 'Pré-reserva recebida':current.state==='expired'&&terms?.direct?'Prazo encerrado · hospedagem não confirmada':labels[current.state]}</h2>
 {['expired','cancelled','rejected'].includes(current.state)&&terms?.direct&&<p role="status">A reserva não foi efetivada. Não faça outro pagamento. Se você pagou, a pousada reembolsará integralmente o valor pago. Entre em contato com a recepção para acompanhar o reembolso.</p>}
 {current.state==='pending'&&<p> Guarde o link privado para acompanhar a resposta. Esta página verifica a situação a cada 45 segundos.</p>}
 {v?<><h3>Voucher {v.code}</h3>{rows.map(([k,val],i)=><div key={i} className="line113"><strong>{k}</strong> · {val}</div>)}
 <button className="go113" onClick={()=>run(()=>hotelPDF({title:'Voucher '+v.code,company:terms.name,meta:terms.contacts,commercial:true,columns:[],rows,logoUrl:page?.logo,name:v.code}))}>Baixar voucher PDF</button></>:
 <><p>{current.category} · {terms.label}</p><Quote q={q}/></>}
 {['holding','pending'].includes(current.state)&&<><p><b>{current.state==='holding'?'Envie seus dados até':payment?.payload||payment?.url?'Pagamento e confirmação até':payment?'Prazo para envio do link pela pousada até':'Confirmação até'} {when(current.expires,q.zone)} · {minutes} min</b></p>
 {payment&&<PaymentNotice/>}
 {payment&&minutes>0&&<div className="direct114"><h3>{payment.reported?'Pagamento informado · aguardando conferência':'Pagar '+money(payment.amount)}</h3>
 {!payment.reported&&<>{payment.payload?<><p>Confira o beneficiário no banco antes de pagar · {payment.beneficiary}</p><Code value={payment.payload}/><textarea readOnly value={payment.payload}/><button onClick={()=>run(async()=>{await navigator.clipboard.writeText(payment.payload);say('Código Pix copiado.')})}>Copiar Pix</button></>:payment.url?<a href={payment.url} target="_blank" rel="noreferrer">Pagar com cartão na operadora</a>:<p>Aguardando link da pousada. Guarde este endereço e atualize a situação.</p>}
 </>}
 <strong>Se já pagou, não pague novamente. Aguarde a confirmação. Se o prazo terminar sem resposta, entre em contato com a pousada.</strong></div>}
 {current.state==='pending'&&<p>{terms.manualHold?'Vaga retida até a decisão ou expiração.':'Sem retenção de vaga durante a análise.'}</p>}
 {current.state==='holding'&&minutes>0&&<form onSubmit={e=>{e.preventDefault();if(!documentKey(person))return window.alert('Confira o CPF ou o documento e o país emissor.');run(()=>resume('submit',{person,fraction,mode,accepted:true,ack:q.prep==='B'}))}}>
 <h3>Seus dados</h3><label><input type="checkbox" checked={!!person.foreign} onChange={e=>fill({...person,foreign:e.target.checked,cpf:'',passport:''})}/>Usar documento estrangeiro</label>{person.foreign&&<><label>Documento<select value={person.doc_kind||'passport'} onChange={e=>fill({...person,doc_kind:e.target.value})}><option value="passport">Passaporte</option><option value="foreign">Identidade estrangeira</option></select></label><label>País emissor (2 letras)<input required maxLength={2} pattern="[a-zA-Z]{2}" value={person.issuer||''} onChange={e=>fill({...person,issuer:e.target.value.toUpperCase()})}/></label></>}<div className="grid113">{['name',person.foreign?'passport':'cpf','email','phone'].map((k,i)=><label key={k}>{['Nome completo',person.foreign?'Número do documento':'CPF','E-mail (opcional)','WhatsApp com DDD'][i]}<input required={k!=='email'} type={['text','text','email','tel'][i]} value={person[k]||''} onChange={e=>fill({...person,[k]:e.target.value})}/></label>)}</div>
 <label><input type="checkbox" checked={!!person.notifyWhatsApp} onChange={e=>fill({...person,notifyWhatsApp:e.target.checked})}/>Quero receber pelo WhatsApp avisos desta pré-reserva, pagamentos, hospedagem e pedido de avaliação. Posso pedir à recepção para interromper os avisos.</label>
 <p>Usaremos os dados para identificar você, processar a hospedagem e entrar em contato. O estabelecimento é responsável pelo atendimento.</p>
 {q.prep==='B'&&<label><input type="checkbox" required/>Estou ciente do intervalo curto de preparação.</label>}
 {terms.direct&&<div className="direct114"><h3>Pagamento direto ao estabelecimento</h3>
 <label>Valor<select value={fraction} onChange={e=>portion(+e.target.value)}><option value="50">Sinal obrigatório de 50% · {money(Math.ceil(Math.round(q.total*100)/2)/100)}</option><option value="100">Integral · {money(q.total)}</option></select></label>
 <p>Saldo após o recebimento · {money(fraction===100?0:Math.floor(Math.round(q.total*100)/2)/100)}</p>
 <label>Forma<select value={mode} onChange={e=>payBy(e.target.value)}><option value="pix">Pix</option>{terms.card&&<option value="card">Cartão de crédito por link</option>}</select></label></div>}
 {terms.direct&&<PaymentNotice/>}
 <label><input type="checkbox" required/>Aceito as condições de pagamento e cancelamento apresentadas abaixo.</label>
 <button className="go113">{terms.auto&&q.prep!=='C'?'Confirmar reserva':'Solicitar pré-reserva'}</button></form>}
 {!payment?.reported&&!payment?.payload&&!payment?.url&&<button onClick={()=>{if(confirm('Cancelar esta solicitação e liberar a vaga?'))run(()=>resume('cancel'))}}>Cancelar solicitação</button>}</>}
 <button onClick={()=>run(()=>resume())}>Atualizar situação</button>
 {current.state!=='holding'&&<><button onClick={()=>run(async()=>{await navigator.clipboard.writeText(location.href);say('Link privado copiado.')})}>Copiar link privado</button><small>Guarde o link para acompanhar. Quem tiver acesso poderá consultar a solicitação.</small><a href={location.pathname}>Nova consulta</a></>}
 </div>:s&&!dates?<div className="start115"><WelcomeGallery categories={page.categories}/><Month page={page} api={api} choose={(arrival,departure)=>{patch({arrival,departure,category:'',adults:'',children:0,extras:[]});ready(true);requestAnimationFrame(()=>{const panel=document.getElementById('stay116');panel?.focus({preventScroll:true});panel?.scrollIntoView({block:'start'})})}}/></div>:s?<><section className="box113 stay117" id="stay116" tabIndex={-1}>
 <div className="heading117"><h2>Sua estadia</h2><button onClick={()=>{refreshNow(0);ready(false);list(null);explain('')}}>Alterar período</button></div>
 <div className="period117">
 <div><small>Entrada</small><strong>{date(s.arrival)}</strong></div>
 <div><small>Saída</small><strong>{date(s.departure)}</strong></div>
 <div><small>Duração</small><strong>{nights} {nights===1?'noite':'noites'}</strong></div></div>
 <div className="guests117"><label>Categoria<select value={s.category||''} onChange={e=>patch({category:e.target.value})}><option value="">Selecione a categoria</option>{page.categories.map(x=><option key={x.name}>{x.name}</option>)}</select></label>
 {['adults','children'].map((k,i)=><label key={k}>{i?'Crianças':'Adultos'}<input type="number" min={i?0:1} placeholder={i?"0":"Informe"} max={cat?.capacity} value={s[k]} onChange={e=>patch({[k]:e.target.value===''?'':Number(e.target.value)})}/></label>)}</div>
 {cat&&<small>Capacidade de até {cat.capacity} pessoas{cat.description&&' · '+cat.description}</small>}
 {onlineExtras(page.services).length>0&&<details><summary>Serviços adicionais ({s.extras.length})</summary>
 {onlineExtras(page.services).map(x=><label key={x.id}><input type="checkbox" checked={s.extras.some(j=>j.id===x.id)} onChange={e=>patch({extras:e.target.checked?[...s.extras,{id:x.id,qty:1}]:s.extras.filter(j=>j.id!==x.id)})}/>{x.name}</label>)}</details>}
 {!refresh?<p className="availability117" role="status">{!cat?'Escolha a categoria e informe os hóspedes.':!Number.isInteger(s.adults)||s.adults<1?'Informe pelo menos um adulto.':!Number.isInteger(s.children)||s.children<0?'Confira a quantidade de crianças.':s.adults+s.children>cat.capacity?'A quantidade de hóspedes ultrapassa a capacidade desta categoria.':'Confira os dados e consulte as tarifas para o período.'}</p>:<div className={'availability117 '+(problem?'error':result?.offers.length?'ok':result?'empty':'loading')} role="status">
 {problem||(!result?'Consultando disponibilidade e tarifas…':result.offers.length?
 (result.count>0?result.count===1?'1 acomodação disponível':result.count+' acomodações disponíveis':'Há disponibilidade para o período'):
 result.state==='full'?'Sem vagas nesta categoria para o período. Tente outras datas ou outra categoria.':
 result.state==='closed'?'Período fora das condições de venda. Escolha outras datas.':
 'Nenhuma tarifa compatível. Confira a ocupação, os adicionais ou o período.')}
 </div>}
 <button type="button" className="go113" disabled={!cat||!Number.isInteger(s.adults)||s.adults<1||!Number.isInteger(s.children)||s.children<0||s.adults+s.children>cat.capacity||!!(refresh&&!result&&!problem)} onClick={()=>{list(null);explain('');refreshNow(n=>n+1)}}>{refresh&&!result&&!problem?'Consultando…':result?'Atualizar tarifas':'Consultar tarifas'}</button>
 </section>
 {refresh>0&&result&&<>
 {result.offers.length>0&&<h3>Escolha sua tarifa</h3>}
 {result.offers.map(x=><article key={x.ticket.id} className="box113"><Quote q={x}/>
 <button className="go113" onClick={()=>run(async()=>{
 if(retry.current!==x){retry.current=x;token.current=crypto.randomUUID()}
 await resume('hold',{ticket:x.ticket,search:s});history.replaceState(null,'','#'+token.current);
 })}>Escolher tarifa · {x.label}</button></article>)}</>}
 </>:msg?<a href={location.pathname}>Voltar à página de reservas</a>:'Consultando…'}
 </fieldset>
 {terms&&<footer className="box113"><b>Condições de pagamento</b><p>{terms.payment}</p><b>Cancelamento</b><p>{terms.cancel}</p><small>Reservas individuais · Powered by PLENIUM</small></footer>}
 </main>
}
