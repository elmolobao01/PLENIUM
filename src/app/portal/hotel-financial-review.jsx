"use client";
import {useEffect,useRef,useState} from 'react';
import HotelActionDialog from './hotel-action-dialog';
import {StayAccount} from './hotel-finance';
import {hotelMoney as money} from './hotel-tariff-fields';
import {localDate,stayStatus} from './hotel-map-board';

export default function HotelFinancialReview({unit,onUnitChange}){
 const [units,setUnits]=useState([]);
 const [period,setPeriod]=useState({from:'',to:''});
 const [requested,setRequested]=useState({from:null,to:null});
 const [result,setResult]=useState(null);
 const [error,setError]=useState('');
 const [loading,setLoading]=useState(false);
 const [filter,setFilter]=useState('all');
 const [detail,setDetail]=useState(null);
 const [conferenceOpen,setConferenceOpen]=useState(false);
 const [notes,setNotes]=useState('');
 const [saving,setSaving]=useState(false);
 const [conferenceError,setConferenceError]=useState('');
 const [success,setSuccess]=useState('');
 const requestKey=useRef(null);

 useEffect(()=>{
  const controller=new AbortController();
  fetch('/api/portal/hotelaria?kind=finance&unitsOnly=1',{signal:controller.signal,cache:'no-store'})
   .then(async response=>{
    const body=await response.json();
    if(!response.ok)throw Error(body.message);
    if(controller.signal.aborted)return;
    setUnits(body.units||[]);
    if(!unit&&body.units?.length===1)onUnitChange(body.units[0].id);
   }).catch(e=>{if(!controller.signal.aborted)setError(e.message||'Não foi possível listar as unidades.');});
  return()=>controller.abort();
 },[unit]);

 useEffect(()=>{
  if(!unit)return;
  const controller=new AbortController();
  setLoading(true);setError('');setResult(null);setDetail(null);
  fetch(`/api/portal/hotelaria?kind=finance&unit=${encodeURIComponent(unit)}`,{
   method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,cache:'no-store',
   body:JSON.stringify({action:'financial_review',...requested})
  }).then(async response=>{
   const body=await response.json();
   if(!response.ok)throw Error(body.message);
   if(controller.signal.aborted)return;
   setResult(body);
   setPeriod({from:body.from,to:body.to});
  }).catch(e=>{if(!controller.signal.aborted)setError(e.message||'Não foi possível consultar o fechamento financeiro.');})
   .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return()=>controller.abort();
 },[unit,requested]);

 async function recordConference(event){
  event.preventDefault();
  if(!result?.can_record||saving)return;
  const key=JSON.stringify([result.fingerprint,notes.trim()]);
  if(requestKey.current?.key!==key)requestKey.current={key,id:crypto.randomUUID()};
  setSaving(true);setConferenceError('');
  try{
   const response=await fetch(`/api/portal/hotelaria?kind=finance&unit=${encodeURIComponent(unit)}`,{
    method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
    body:JSON.stringify({action:'financial_conference',from:result.from,to:result.to,
     fingerprint:result.fingerprint,notes:notes.trim(),request_id:requestKey.current.id})
   });
   const data=await response.json();
   if(!response.ok)throw Error(data.message||'Não foi possível registrar a conferência.');
   requestKey.current=null;setConferenceOpen(false);setSuccess('Conferência registrada.');
   setRequested({from:result.from,to:result.to});
  }catch(e){setConferenceError(e.message);}finally{setSaving(false);}
 }
 const conferenceTime=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:result?.timezone||'America/Bahia'});
 const totals=result?.totals;
 const receipts=result?.receipts;
 const accounts=(result?.accounts||[]).filter(row=>filter==='balance'?Number(row.balance)>0:
  filter==='credit'?Number(row.credit)>0:true);

 function values(entries){
  return <dl className="hotel-folio-totals">{entries.map(([label,value])=>
   <div key={label}><dt>{label}</dt><dd>{money(value)}</dd></div>)}</dl>;
 }
 function accountButton(row){
  return <button type="button" className="ghost-button"
   aria-label={`Ver conta de ${row.guest_name||'hóspede'} · ${row.room_name}`}
   onClick={()=>setDetail(row)}>Ver conta</button>;
 }

 return <section className="client-panel hotel-financial-review">
  <form className="hotel-guest-toolbar" onSubmit={e=>{e.preventDefault();setSuccess('');setRequested({...period});}}>
   <label>Unidade<select value={unit} onChange={e=>onUnitChange(e.target.value)}>
    <option value="">Selecione</option>
    {units.map(option=><option key={option.id} value={option.id}>{option.name}</option>)}
   </select></label>
   <label>Data inicial<input type="date" required value={period.from} onChange={e=>setPeriod({...period,from:e.target.value})}/></label>
   <label>Data final<input type="date" required min={period.from} value={period.to} onChange={e=>setPeriod({...period,to:e.target.value})}/></label>
   <button className="primary-button" disabled={!unit||loading}>Consultar</button>
  </form>
  {loading&&<p role="status">Consultando fechamento…</p>}
  {error&&<p role="alert">{error}</p>}
  {success&&<p role="status">{success}</p>}
  {result&&<>
   <p>Período consultado · {localDate(result.from)} a {localDate(result.to)}</p>
   <section aria-labelledby="hotel-review-receipts">
    <h2 id="hotel-review-receipts">Recebimentos do período</h2>
    {values([['Recebimentos',receipts.received],['Estornos',receipts.reversed],['Recebido líquido',receipts.net]])}
    {result.methods.length>0?<div className="hotel-table-scroll"><table>
     <thead><tr><th>Forma de pagamento</th><th>Recebido</th><th>Estornado</th><th>Líquido</th><th>Sem identificação</th></tr></thead>
     <tbody>{result.methods.map(method=><tr key={method.method}>
      <td>{method.label}</td><td>{money(method.received)}</td><td>{money(method.reversed)}</td>
      <td>{money(method.net)}</td><td>{method.missing_reference}</td>
     </tr>)}</tbody>
    </table></div>:<p>Nenhum recebimento ou estorno no período.</p>}
    {result.missing_reference_accounts.length>0&&<details className="hotel-stay-disclosure">
     <summary>Pagamentos sem identificação ({receipts.missing_reference})</summary>
     <div className="hotel-stay-disclosure-body"><ul>{result.missing_reference_accounts.map(row=>
      <li key={row.id}>{row.room_name} · {row.guest_name||'Hóspede titular'} {accountButton(row)}</li>)}</ul></div>
    </details>}
   </section>
   <section aria-labelledby="hotel-review-accounts">
    <h2 id="hotel-review-accounts">Contas das hospedagens com saída no período</h2>
    {values([['Diárias',totals.lodging],['Consumos e serviços líquidos',totals.services],
     ['Descontos sobre serviços',totals.discounts],['Acréscimos sobre serviços',totals.surcharges],
     ['Total das contas',totals.total],['Pago nessas contas',totals.paid],['Saldo a receber',totals.balance],['Crédito a devolver',totals.credit]])}
    <label>Pendências <select value={filter} onChange={e=>setFilter(e.target.value)}>
     <option value="all">Todas as contas</option><option value="balance">Com saldo devedor</option><option value="credit">Com crédito</option>
    </select></label>
    {accounts.length>0?<div className="hotel-table-scroll"><table>
     <thead><tr><th>Saída</th><th>Acomodação</th><th>Hóspede</th><th>Situação</th><th>Total</th><th>Pago</th><th>Saldo</th><th>Crédito</th><th>Conta</th></tr></thead>
     <tbody>{accounts.map(row=><tr key={row.id}><td>{localDate(row.exit_day)}</td><td>{row.room_name}</td>
      <td>{row.guest_name||'Hóspede titular'}</td><td>{stayStatus[row.status]}</td>
      <td>{money(row.total)}</td><td>{money(row.paid)}</td><td>{money(row.balance)}</td><td>{money(row.credit)}</td><td>{accountButton(row)}</td>
     </tr>)}</tbody>
    </table></div>:<p>Nenhuma conta corresponde aos filtros.</p>}
   </section>
   <section aria-labelledby="hotel-review-conferences">
    <div className="hotel-conference-heading">
     <h2 id="hotel-review-conferences">Conferências do período</h2>
     {result.can_record&&<button type="button" className="primary-button" onClick={()=>{
      setNotes('');setConferenceError('');setConferenceOpen(true);
     }}>Registrar conferência</button>}
    </div>
    {!result.conferences?.length&&<p>Nenhuma conferência registrada para este período.</p>}
    {(result.conferences||[]).map(entry=>{
     const snapshot=entry.snapshot;
     return <details className="hotel-stay-disclosure" key={entry.id}>
      <summary>{conferenceTime.format(new Date(entry.created_at))} · {entry.actor_name||'Responsável cadastrado'}{entry.actor===result.actor_id?' (você)':''}</summary>
      <div className="hotel-stay-disclosure-body">
       <p>Identificador do responsável · <code>{entry.actor}</code></p>
       {entry.notes&&<p className="hotel-conference-notes">{entry.notes}</p>}
       {values([['Recebido líquido',snapshot.receipts.net],['Estornos',snapshot.receipts.reversed],['Total das contas',snapshot.totals.total],
        ['Saldo a receber',snapshot.totals.balance],['Crédito a devolver',snapshot.totals.credit]])}
       <p>Pagamentos sem identificação · {snapshot.receipts.missing_reference}</p>
       {snapshot.pending_accounts.length>0&&<ul>{snapshot.pending_accounts.map(row=><li key={row.id}>
        Acomodação {row.room_name} · Saldo {money(row.balance)} · Crédito {money(row.credit)}
       </li>)}</ul>}
       {snapshot.unidentified_accounts.length>0&&<p>Acomodações com pagamentos sem identificação · {snapshot.unidentified_accounts.map(row=>row.room_name).join(', ')}</p>}
      </div>
     </details>;
    })}
    {result.history_truncated&&<p>Exibindo as 50 conferências mais recentes do período.</p>}
   </section>
  </>}
  {conferenceOpen&&result&&<HotelActionDialog title="Registrar conferência" busy={saving} onClose={()=>setConferenceOpen(false)}>
   <p>{localDate(result.from)} a {localDate(result.to)}</p>
   {values([['Recebido líquido',receipts.net],['Saldo a receber',totals.balance],['Crédito a devolver',totals.credit]])}
   <p>Pagamentos sem identificação · {receipts.missing_reference}</p>
   {conferenceError&&<p role="alert">{conferenceError}</p>}
   <form className="hotel-conference-form" onSubmit={recordConference}>
    <label>Observações<textarea rows={4} maxLength={1000} value={notes} disabled={saving} onChange={e=>setNotes(e.target.value)}/></label>
    <div className="hotel-actions">
     <button type="button" className="ghost-button" disabled={saving} onClick={()=>setConferenceOpen(false)}>Voltar</button>
     <button className="primary-button" disabled={saving}>Confirmar conferência</button>
    </div>
   </form>
  </HotelActionDialog>}
  {detail&&<HotelActionDialog title={`Conta · Acomodação ${detail.room_name}`} onClose={()=>setDetail(null)}>
   <StayAccount unit={unit} reservation={detail} guests={[{id:detail.guest_id,name:detail.guest_name}]}
    writable={false} manage={false} opened/>
  </HotelActionDialog>}
 </section>;
}
