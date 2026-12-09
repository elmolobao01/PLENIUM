"use client";
import {useEffect,useState} from 'react';
import HotelActionDialog from './hotel-action-dialog';
import {hotelMoney as money} from './hotel-tariff-fields';
import {localDate} from './hotel-map-board';

const fallbackMethods={cash:'Dinheiro',pix:'Pix',debit:'Cartão de débito',credit:'Cartão de crédito',transfer:'Transferência'};

export default function HotelPaymentReferences({unit,report,onIdentify,onAccount}){
 const [open,setOpen]=useState(false);
 const [data,setData]=useState(null);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState('');
 const [selection,select]=useState(null);
 const [reference,setReference]=useState('');
 const [saving,setSaving]=useState(false);
 const [saveError,setSaveError]=useState('');
 const url=`/api/portal/hotelaria?kind=finance&unit=${encodeURIComponent(unit)}`;
 const {from,to}=report;

 useEffect(()=>{
  if(!open)return;
  const controller=new AbortController();
  setLoading(true);setError('');
  fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
   signal:controller.signal,body:JSON.stringify({action:'payment_references',from,to})})
   .then(async response=>{
    const result=await response.json();
    if(!response.ok)throw Error(result.message);
    if(!controller.signal.aborted)setData(result);
   }).catch(e=>{if(!controller.signal.aborted)setError(e.message||'Não foi possível consultar os pagamentos.');})
   .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return()=>controller.abort();
 },[open,url,from,to,report.fingerprint]);

 function method(code){return report.methods.find(item=>item.method===code)?.label||fallbackMethods[code]||code;}

 async function identify(event){
  event.preventDefault();
  if(saving||!selection||!reference.trim())return;
  setSaving(true);setSaveError('');
  try{
   const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
    body:JSON.stringify({action:'identify_payment',payment:selection.id,reference:reference.trim()})});
   const result=await response.json();
   if(!response.ok)throw Error(result.message);
   select(null);
   onIdentify();
  }catch(e){setSaveError(e.message||'Não foi possível registrar a identificação.');}finally{setSaving(false);}
 }

 return <>
  <details className="hotel-stay-disclosure" onToggle={e=>setOpen(e.currentTarget.open)}>
   <summary>Identificação de pagamentos · {report.receipts.missing_reference} pendente(s)</summary>
   <div className="hotel-stay-disclosure-body">
    {loading&&<p role="status">Consultando pagamentos…</p>}
    {error&&<p role="alert">{error}</p>}
    {data&&!loading&&!error&&<>
     {!data.pending.length?<p>Nenhum pagamento sem identificação no período.</p>:<div className="hotel-table-scroll"><table>
      <thead><tr><th>Data</th><th>Acomodação</th><th>Forma</th><th>Valor</th><th>Ações</th></tr></thead>
      <tbody>{data.pending.map(payment=>{
       const account=report.missing_reference_accounts.find(row=>row.id===payment.reservation_id);
       return <tr key={payment.id}>
        <td>{localDate(payment.payment_date)}</td><td>{payment.room_name||'—'}{payment.guest_name&&` · ${payment.guest_name}`}</td>
        <td>{method(payment.method)}</td><td>{money(payment.amount)}</td>
        <td><div className="hotel-actions">
         {account&&<button type="button" className="ghost-button" onClick={()=>onAccount(account)}>Ver conta</button>}
         {data.can_identify&&<button type="button" className="primary-button" onClick={()=>{setReference('');setSaveError('');select(payment);}}>Identificar pagamento</button>}
        </div></td>
       </tr>;
      })}</tbody>
     </table></div>}
     {!!data.identified.length&&<>
      <h3>Últimas referências registradas</h3>
      <div className="hotel-table-scroll"><table>
       <thead><tr><th>Pagamento</th><th>Valor</th><th>Referência</th><th>Responsável</th><th>Registro</th></tr></thead>
       <tbody>{data.identified.map(payment=><tr key={payment.payment_id}>
        <td>{localDate(payment.payment_date)} · {method(payment.method)}</td><td>{money(payment.amount)}</td>
        <td>{payment.transaction_ref}</td><td>{payment.actor_name|| (payment.actor===report.actor_id?'Você':'Responsável registrado')}</td>
        <td>{new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:report.timezone||'America/Bahia'}).format(new Date(payment.identified_at))}</td>
       </tr>)}</tbody>
      </table></div>
     </>}
    </>}
   </div>
  </details>
  {selection&&<HotelActionDialog title="Identificar pagamento" busy={saving} onClose={()=>select(null)}>
   <p>{localDate(selection.payment_date)} · {method(selection.method)} · {money(selection.amount)}
    {selection.room_name&&` · Acomodação ${selection.room_name}`}</p>
   {saveError&&<p role="alert">{saveError}</p>}
   <form className="hotel-conference-form" onSubmit={identify}>
    <label>Identificação da transação<input required maxLength={150} value={reference} disabled={saving}
     onChange={e=>setReference(e.target.value)}/></label>
    <div className="hotel-actions">
     <button type="submit" className="primary-button" disabled={saving||!reference.trim()}>Salvar identificação</button>
    </div>
   </form>
  </HotelActionDialog>}
 </>;
}
