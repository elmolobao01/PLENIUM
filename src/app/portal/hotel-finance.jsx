"use client";
import {hotelPDF} from './hotel-pdf.mjs';
import HotelActionDialog from './hotel-action-dialog';
import {useEffect,useId,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {hotelMoney as money} from './hotel-tariff-fields';
import {Companions,GuestPicker} from './hotel-guest-quick';

async function finance(unit,action,data={}){
 const response=await fetch(`/api/portal/hotelaria?kind=finance&unit=${encodeURIComponent(unit)}`,{
  method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({...data,action})
 });
 const result=await response.json();
 if(!response.ok)throw Error(result.message||'Operação indisponível.');
 return result;
}

async function printDocument(title,rows,reservation){
 try{
  const company=document.querySelector('.plenium-header .client-brand strong')?.textContent;
  await hotelPDF({company,title,meta:'Período contratado • '+[reservation.arrival,reservation.departure].map(d=>d?String(d).slice(0,10).split('-').reverse().join('/'):'—').join(' a '),columns:[['item','Identificação e lançamentos']],rows:rows.map(v=>[v]),name:title});
 }catch{window.alert('Não foi possível gerar o documento PDF.')}
}
const timeExtras=a=>(a.entries||[]).filter(e=>!e.cancellation&&e.snapshot?.classification==='schedule').reduce((c,e)=>c+Math.round(100*Number(e.snapshot.total)),0)/100;
const financeRows=a=>[
 ['Valor contratado',a.contracted??a.summary.lodging],['Consumos adicionais',a.consumed??null],['Hospedagem',a.summary.lodging],['Produtos e serviços líquidos',Number(a.summary.services)-timeExtras(a)],['Adicionais de horário',timeExtras(a)],
 ['Descontos sobre serviços',a.summary.service_discount],['Acréscimos sobre serviços',a.summary.service_surcharge],
 ['Total',a.total],['Pago',a.paid],['Saldo devedor',a.balance],['Saldo credor',a.credit]
];

export function StayAccount({unit,reservation,guests,writable,manage,onCheckout,onNewGuest,onOccupancy,opened=false,fixedActions=false,footerTarget,roomBusy=false,roomError,refreshAccount=0}) {
 const [open,setOpen]=useState(opened),[account,A]=useState(null),[methods,M]=useState({});
 const [busy,B]=useState(false),[error,E]=useState(''),[amount,V]=useState(''),[method,F]=useState('cash');
 const [reference,R]=useState(''),[notes,N]=useState(''),[payer,P]=useState(''),[payDate,PD]=useState('');
 const [split,S]=useState({}),[showSplit,SS]=useState(false),[occupancy,O]=useState(null);
 const [reverse,X]=useState(null),[reverseReason,Y]=useState('');
 const pending=useRef(null);
 const reservationId=reservation.id;
 const paymentFormId=useId();
 const [actionWindow,setActionWindow]=useState(null);
 const accountScope=JSON.stringify([unit,reservationId,reservation.departure,reservation.status,refreshAccount]);
 const [loadedScope,setLoadedScope]=useState(null);
 useEffect(()=>{
  if(!open&&!fixedActions)return;
  let active=true;
  Promise.all([finance(unit,'account',{reservation:reservationId}),finance(unit,'cash_list')])
   .then(([result,cash])=>{if(active){
    A(result);setLoadedScope(accountScope);M(cash.methods||{});S(Object.fromEntries((result.split||[]).map(x=>[x.guest,x.amount])));
    const o=result.occupancy||{};
    O({adults:o.adults||1,children:o.children||0,payer:o.payer||reservation.guest_id,companions:o.companions||[]});
   }}).catch(e=>{if(active)E(e.message)});
  return()=>{active=false};
 },[open,fixedActions,unit,reservationId,accountScope]);
 async function act(action,values={}){
  if(busy||roomBusy)return;B(true);E('');
  try{
   const key=JSON.stringify([unit,reservationId,action,values]);
   if(pending.current?.key!==key)pending.current={key,id:crypto.randomUUID()};
   const next=await finance(unit,action,{reservation:reservationId,request_id:pending.current.id,...values});
   pending.current=null;A(next);
   if(action==='occupants')onOccupancy?.(next.occupancy);
   if(action==='payment'){setActionWindow(null);V('');R('');N('');}
   if(action==='reverse_payment'){X(null);Y('');}
  }catch(e){E(e.message)}finally{B(false)}
 }
 if(!open&&!fixedActions)return <button type="button" className="ghost-button" onClick={()=>setOpen(true)}>Conta da hospedagem</button>;
 const editable=writable&&['reserved','occupied'].includes(reservation.status);
 const roster=[
  {id:reservation.guest_id,name:guests.find(g=>g.id===reservation.guest_id)?.name||'Titular'},
  ...(account?.occupancy?.companions||[])
 ];
 const outstanding=Number(account?.balance||0)>0;
 const accountReady=account!=null&&loadedScope===accountScope;
 const canCheckout=accountReady&&/^0+([.]0+)?$/.test(String(account.balance));
 const actions=fixedActions&&footerTarget&&editable?createPortal(<>
  <button type="button" onClick={()=>{E('');setActionWindow('payment');}} className="primary-button hotel-footer-pay" disabled={busy||roomBusy||!accountReady}>Registrar pagamento</button>
  <button type="button" className="primary-button hotel-footer-checkout" disabled={busy||roomBusy||!canCheckout}
   onClick={()=>setActionWindow('checkout')}>Realizar check-out</button>
 </>,footerTarget):null;
 const paymentForm=<form id={paymentFormId} className="hotel-guest-fields" onSubmit={e=>{e.preventDefault();if(!fixedActions||accountReady)act('payment',{amount,method,payer,reference,notes,date:payDate})}}>
    <label>Valor do pagamento<input required step=".01" min=".01" type="number" value={amount} onChange={e=>V(e.target.value)}/></label>
    <label>Forma de pagamento<select value={method} onChange={e=>F(e.target.value)}>{Object.entries(methods).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
    <label>Data de pagamento<input type="date" value={payDate} onChange={e=>PD(e.target.value)}/></label>
    <GuestPicker label="Pagador" unit={unit} restricted guests={roster} value={payer} onChange={P}/>
    <label>Identificação da transação<input maxLength={150} value={reference} onChange={e=>R(e.target.value)}/></label>
    <label>Observações<input maxLength={1000} value={notes} onChange={e=>N(e.target.value)}/></label>
    <button className="primary-button" disabled={busy||roomBusy}>{fixedActions?'Confirmar pagamento':'Registrar pagamento'}</button>
   </form>;
 return <section className="hotel-folio"><div className="hotel-modal-heading"><h4>Conta da hospedagem</h4>
  {!fixedActions&&<button type="button" className="ghost-button" onClick={()=>setOpen(false)}>Recolher</button>}</div>
  {actions}
  {error&&<p role="alert">{error}</p>}
  {(!account||(fixedActions&&!accountReady))&&!error&&<p role="status">Consultando conta…</p>}
  {account&&(!fixedActions||accountReady)&&<>
   {fixedActions&&<div className="hotel-balance-highlight" aria-live="polite"><span>Saldo devedor</span><strong>{money(account.balance)}</strong></div>}
   <dl className="hotel-folio-totals">{financeRows(account).filter(([label])=>!fixedActions||label!=='Saldo devedor').map(([label,value])=><div key={label}><dt>{label}</dt><dd>{money(value)}</dd></div>)}</dl>
   <div className="hotel-actions">
    <button type="button" onClick={()=>printDocument('Demonstrativo da hospedagem',[
     `Reserva ${reservationId}`,`Titular: ${roster[0].name}`,...financeRows(account).map(([label,v])=>`${label} · ${money(v)}`),
     ...account.nights.map(n=>`${n.date} · ${n.tariff_name||'Diária'} · ${money(n.amount)}`),
     ...account.entries.map(i=>`${i.snapshot.name} · ${i.cancellation?'Estornado':money(i.snapshot.total)}`),
     ...account.split.map(i=>`${roster.find(g=>g.id===i.guest)?.name||i.guest} · ${money(i.amount)}`)
    ],reservation)}>Emitir demonstrativo</button>
    {Number(account.paid)>0&&<button type="button" onClick={()=>printDocument('Recibo de pagamento',[
     `Reserva ${reservationId}`,`Titular: ${roster[0].name}`,`Valor recebido líquido: ${money(account.paid)}`,
     ...account.payments.map(p=>`${p.payment_date} · ${methods[p.method]||p.method} · ${p.kind==='reverse'?'Estorno ':''}${money(p.amount)}`),
     'Comprovante de recebimento. Documento fiscal é emitido pelo canal próprio.'
    ],reservation)}>Emitir recibo</button>}
    {editable&&<button type="button" onClick={()=>setShowSplit(!showSplit)}>Dividir conta</button>}
   </div>
   {account.payments.length>0&&<div className="hotel-table-scroll"><table><thead><tr>
    <th>Data</th><th>Forma</th><th>Valor</th><th>Referência</th><th>Ação</th>
   </tr></thead><tbody>{account.payments.map(p=><tr key={p.id}>
    <td>{p.payment_date}</td><td>{methods[p.method]||p.method}</td><td>{p.kind==='reverse'?'− ':''}{money(p.amount)}</td><td>{p.transaction_ref||'—'}</td>
    <td>{editable&&manage&&p.kind==='payment'&&!account.payments.some(x=>x.reversal_of===p.id)&&
     <button type="button" className="ghost-button" onClick={()=>X(p.id)}>Estornar</button>}</td>
   </tr>)}</tbody></table></div>}
   {reverse&&<form className="hotel-guest-fields" onSubmit={e=>{e.preventDefault();act('reverse_payment',{payment:reverse,notes:reverseReason})}}>
    <label>Motivo do estorno<input required maxLength={500} value={reverseReason} onChange={e=>Y(e.target.value)}/></label>
    <button disabled={busy}>Confirmar estorno</button><button type="button" onClick={()=>X(null)}>Voltar</button>
   </form>}
   {editable&&(fixedActions?actionWindow==='payment'&&<HotelActionDialog title="Registrar pagamento" busy={busy||roomBusy} onClose={()=>setActionWindow(null)}>
    {error&&<p role="alert">{error}</p>}
    {paymentForm}
   </HotelActionDialog>:paymentForm)}
   {fixedActions&&editable&&actionWindow==='checkout'&&<HotelActionDialog title="Realizar check-out" busy={busy||roomBusy} onClose={()=>setActionWindow(null)}>
    {roomError&&<p role="alert">{roomError}</p>}
    <p>Confirme o encerramento da hospedagem com saldo devedor de {money(account.balance)}.</p>
    <button type="button" className="primary-button" disabled={busy||roomBusy||!canCheckout} onClick={()=>{if(canCheckout)onCheckout('');}}>Confirmar check-out</button>
   </HotelActionDialog>}

   {editable&&showSplit&&<form className="hotel-guest-fields" onSubmit={e=>{e.preventDefault();act('split',{
    split:roster.filter(g=>split[g.id]!==undefined&&split[g.id]!=='').map(g=>({guest:g.id,amount:split[g.id]}))
   })}}>
    {roster.map(g=><label key={g.id}>{g.name}<input min="0" step=".01" type="number" value={split[g.id]??''} onChange={e=>S({...split,[g.id]:e.target.value})}/></label>)}
    <button disabled={busy}>Salvar divisão</button>
   </form>}
   {editable&&occupancy&&<details><summary>Identificação de acompanhantes</summary>
    {account.occupancy==null&&<div className="hotel-guest-fields">
     <label>Adultos<input type="number" min="1" value={occupancy.adults} onChange={e=>O({...occupancy,adults:Number(e.target.value)})}/></label>
     <label>Crianças<input type="number" min="0" value={occupancy.children} onChange={e=>O({...occupancy,children:Number(e.target.value)})}/></label>
    </div>}
    <Companions unit={unit} excluded={[reservation.guest_id]} value={occupancy.companions} guests={guests.filter(g=>g.id!==reservation.guest_id)}
     max={occupancy.adults+occupancy.children-1} onChange={companions=>O({...occupancy,companions})} onNew={onNewGuest}/>
    <GuestPicker label="Responsável financeiro" unit={unit} restricted
     guests={[roster[0],...occupancy.companions.filter(g=>g.id).map(g=>({id:g.id,name:g.name||guests.find(x=>x.id===g.id)?.name||'Acompanhante'}))]}
     value={occupancy.payer} onChange={payer=>O({...occupancy,payer})}/>
    <button type="button" className="ghost-button" disabled={busy} onClick={()=>act('occupants',occupancy)}>Salvar acompanhantes</button>
   </details>}
   {!fixedActions&&editable&&reservation.status==='occupied'&&<div className="hotel-actions">
    {outstanding&&<p role="status">Quite o saldo devedor antes do check-out.</p>}
    <button type="button" className="primary-button" disabled={busy||roomBusy||!canCheckout}
     onClick={()=>{if(canCheckout)onCheckout('')}}>Concluir check-out</button>
   </div>}
  </>}
 </section>;
}

function ReceiptMethod({method,children}){
 const type=method==='cash'?'Físico':['credit','debit','pix','transfer'].includes(method)?'Eletrônico':null;
 return <span className="hotel-receipt" data-type={type}>{type&&<small>{type}</small>}{children||'—'}</span>;
}
export function HotelCash(props){
 return <CashView key={JSON.stringify([props.unit,props.management])} {...props}/>;
}
function CashView({unit,onUnitChange,management=false}){
 const [units,U]=useState([]),[data,D]=useState(null),[error,E]=useState(''),[busy,B]=useState(false);
 const [amount,A]=useState(''),[notes,N]=useState(''),[action,S]=useState('supply'),[since,F]=useState(''),[entryDetails,T]=useState(null),[page,setPage]=useState(0),[movementPage,setMovementPage]=useState(0);
 const pending=useRef(null);
 const openSession=data?.current_session||data?.sessions?.find(session=>session.actor===data.operatorId&&!session.closed_at);
 const operation=openSession?action:'cash_open';
 const needsReason=['supply','withdrawal'].includes(operation);
 const [loadedUnit,setLoadedUnit]=useState(null);
 const ready=loadedUnit===unit&&!!data;

 useEffect(()=>{
  let live=true;
  fetch('/api/portal/hotelaria?kind=finance&unitsOnly=1',{cache:'no-store'}).then(r=>r.json()).then(d=>{
   if(live){U(d.units||[]);if(!unit&&d.units?.length===1)onUnitChange(d.units[0].id);}
  }).catch(()=>{if(live)E('Não foi possível carregar as unidades.')});
  return()=>{live=false};
 },[]);
 useEffect(()=>{
  if(!unit)return;let live=true;D(null);E('');T(null);A('');N('');S('supply');
  finance(unit,management?'report':'cash_list',{from:since,page}).then(d=>{if(live){D(d);setLoadedUnit(unit);}}).catch(e=>{if(live)E(e.message)});
  return()=>{live=false};
 },[unit,management,since,page]);
 const movements=useRef(null);
 useEffect(()=>{
  const panel=movements.current;
  if(!entryDetails||!panel)return;
  panel.querySelector('.hotel-table-scroll')?.scrollTo({top:0,left:0});
  panel.focus({preventScroll:true});
  panel.scrollIntoView({block:'start',behavior:'instant'});
 },[entryDetails]);
 const requestSeq=useRef(0);
 useEffect(()=>()=>{requestSeq.current++},[unit,page,management]);
 async function detail(id,index=0){
  const seq=++requestSeq.current;E('');

  try{const d=await finance(unit,'cash_detail',{session:id,movement_page:index});
   if(seq===requestSeq.current){setMovementPage(index);T({id,entries:d.entries,more:d.has_more});}}catch(e){if(seq===requestSeq.current)E(e.message)}
 }
 async function post(next){
  if(busy||!ready)return;
  const normalized=amount.trim().replace(',','.');
  if(!/^\d+(?:\.\d{1,2})?$/.test(normalized)||Number(normalized)>999999999999.99||
   (['supply','withdrawal'].includes(next)&&Number(normalized)<=0)){
   E('Informe um valor válido com até duas casas decimais.');return;
  }
  if(needsReason&&!notes.trim()){E('Informe o motivo da movimentação.');return;}
  B(true);E('');
  try{
   const key=JSON.stringify([unit,next,normalized,notes]);
   if(pending.current?.key!==key)pending.current={key,id:crypto.randomUUID()};
   D(await finance(unit,next,{amount:normalized,notes,request_id:pending.current.id}));setPage(0);requestSeq.current++;T(null);pending.current=null;A('');N('');S('supply');
  }catch(e){E(e.message)}finally{B(false)}
 }
 return <section className="client-panel hotel-folio hotel-cash-page"><h2>{management?'Receitas da Hotelaria':'Caixa da recepção'}</h2>
  <label>Unidade<select value={unit} disabled={busy} onChange={e=>{setPage(0);onUnitChange(e.target.value);}}>
   <option value="">Selecione</option>{units.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
  </select></label>
  {error&&<p role="alert">{error}</p>}
  {management?<><label>Saídas desde<input type="date" value={since} onChange={e=>F(e.target.value)}/></label>
   <div className="hotel-table-scroll"><table><thead><tr><th>Saída</th><th>Hospedagem</th><th>Produtos e serviços</th><th>Adicionais de horário</th><th>Recebido</th><th>A receber</th><th>Crédito</th></tr></thead>
    <tbody>{data?.accounts?.map(r=><tr key={r.id}><td>{r.departure?.split('-').reverse().join('/')||'—'}</td><td>{money(r.account.summary.lodging)}</td>
     <td>{money(Number(r.account.summary.services)-timeExtras(r.account))}</td><td>{money(timeExtras(r.account))}</td><td>{money(r.account.paid)}</td><td>{money(r.account.balance)}</td><td>{money(r.account.credit)}</td></tr>)}</tbody>
   </table></div><h3>Conferência de recebimentos por forma</h3>
   <ul>{data?.reconciliation?.map(row=><li key={row.method}>
    {({cash:'Dinheiro',pix:'PIX',debit:'Débito',credit:'Crédito',transfer:'Transferência'})[row.method]||row.method}
    {' · '}{money(row.net)} · {row.referenced} de {row.entries} com identificação
   </li>)}</ul></>:data&&<>
   {ready&&<div className="hotel-cash-current">
    <strong>{openSession?'Meu caixa está aberto':'Meu caixa está fechado'}</strong>
    {openSession&&<span>Dinheiro esperado · {money(openSession.expected_cash)}</span>}
   </div>}
   {ready&&data.writable&&<form className="hotel-guest-fields hotel-cash-form" onSubmit={e=>{e.preventDefault();post(operation)}}>
    {openSession&&<label>Movimentação<select value={action} disabled={busy} onChange={e=>{S(e.target.value);A('');E('');}}>
     <option value="supply">Suprimento</option><option value="withdrawal">Sangria</option>
     <option value="cash_close">Fechar caixa</option></select></label>}
    <label>{operation==='cash_close'?'Dinheiro contado':operation==='cash_open'?'Saldo inicial':'Valor'}
     <input required inputMode="decimal" placeholder="0,00" disabled={busy} value={amount} onChange={e=>A(e.target.value)}/></label>
    <label>{needsReason?'Motivo da movimentação':'Observação'}<input required={needsReason} maxLength={1000} disabled={busy} value={notes} onChange={e=>N(e.target.value)}/></label>
    <button className="primary-button" disabled={busy}>{operation==='cash_open'?'Abrir caixa':operation==='cash_close'?'Fechar caixa':'Registrar movimentação'}</button>
   </form>}
   <h3>Histórico de caixas</h3>
   {!data.sessions?.length&&<p>Nenhum caixa registrado nesta unidade.</p>}
   <div className="hotel-table-scroll"><table><thead><tr><th>Abertura (hora local)</th><th>Operador da abertura</th><th>Situação</th><th>Dinheiro esperado</th><th>Diferença</th><th>Conferência por forma</th><th>Movimentos</th></tr></thead>
    <tbody>{data.sessions?.map(s=><tr key={s.id}><td>{new Date(s.created_at).toLocaleString('pt-BR')}</td><td>{s.actor_name||'Operador não identificado'}</td>
     <td data-closed={!!s.closed_at}>{s.closed_at?'Fechado':'Aberto'}{s.closed_at&&<small className="hotel-owner">Encerrado por {s.closing_name||'Operador histórico não identificado'}</small>}</td><td>{money(s.expected_cash)}</td><td>{s.difference==null?'—':money(s.difference)}</td>
     <td>{Object.entries(s.methods||{}).map(([k,v])=><ReceiptMethod key={k} method={k}>{data.methods[k]||k} · {money(v)}</ReceiptMethod>)}</td>
     <td><button type="button" className="ghost-button" aria-pressed={entryDetails?.id===s.id} onClick={()=>detail(s.id)}>Ver movimentos</button></td></tr>)}</tbody>
   </table></div>
   <div><button className="ghost-button" disabled={page===0||busy} onClick={()=>setPage(p=>p-1)}>Anterior</button> <span>Página {page+1}</span> <button className="ghost-button" disabled={!data.has_more||busy} onClick={()=>setPage(p=>p+1)}>Próxima</button></div>{entryDetails&&<section ref={movements} tabIndex={-1} className="hotel-movements" aria-label="Movimentos do caixa"><h3>Movimentos do caixa</h3>
   {data.sessions.filter(s=>s.id===entryDetails.id).map(s=><p key={s.id}>Abertura em {new Date(s.created_at).toLocaleString('pt-BR')} · {s.actor_name}</p>)}
   {!entryDetails.entries.length&&<p>Nenhuma movimentação registrada.</p>}<div className="hotel-table-scroll"><table><thead><tr><th>Data do movimento</th><th>Registro (hora local)</th><th>Operador</th><th>Operação</th><th>Forma</th><th>Valor</th><th>Observação</th></tr></thead><tbody>{entryDetails.entries.map(e=><tr key={e.id}><td>{String(e.payment_date||'').slice(0,10).split('-').reverse().join('/')||'—'}</td><td>{e.created_at?new Date(e.created_at).toLocaleString('pt-BR'):'—'}</td><td>{e.actor_name||"Operador não identificado"}</td><td>{({payment:'Recebimento',reverse:'Estorno',supply:'Suprimento',withdrawal:'Sangria'})[e.kind]||e.kind}</td><td><ReceiptMethod method={e.method}>{data.methods[e.method]||e.method}</ReceiptMethod></td><td>{money(e.amount)}</td><td>{e.notes||'—'}</td></tr>)}</tbody></table></div><div className="hotel-actions"><button className="ghost-button" disabled={!movementPage} onClick={()=>detail(entryDetails.id,movementPage-1)}>Anterior</button><span>Página {movementPage+1}</span><button className="ghost-button" disabled={!entryDetails.more} onClick={()=>detail(entryDetails.id,movementPage+1)}>Próxima</button></div></section>}
  </>}
 </section>;
}
