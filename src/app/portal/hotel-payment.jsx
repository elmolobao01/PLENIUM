import {policyText} from './hotel-stay-policy.mjs';
import {useRef,useEffect,useState} from 'react';
import {money,day,clock,publicText} from './hotel-sales.mjs';

export function Ledger({items=[],refund,zone}){
 if(!items?.length)return null;
 return <section><h3>Histórico de adiantamentos</h3>{items.map(p=><p key={p.id}>
 {clock(p.at,zone)} · {publicText(p.operator)} · {({cash:'Dinheiro',pix:'Pix',credit:'Crédito',debit:'Débito',transfer:'Transferência'})[p.method]||'Outra modalidade'} · {money(p.amount)} · {p.kind!=='payment'?'Estorno':p.reversed?'Estornado':'Recebido'}
 {refund&&p.kind==='payment'&&!p.reversed&&<button type="button" onClick={()=>{
 const reason=prompt('Confirme a devolução efetiva e informe o motivo do estorno de '+money(p.amount));
 if(reason?.trim())refund({payment:p.id,reason});
 }}>Registrar estorno</button>}</p>)}</section>
}
export default function Payment({payment:p,row,execute,close,error,busy}){
 const dialog=useRef(),[method,M]=useState(''),[amount,A]=useState(''),[reference,R]=useState(''),[confirmed,C]=useState(false);
 useEffect(()=>{const el=dialog.current;el.showModal();return()=>el.close()},[]);
 const d=row.snapshot,o=d.options[row.approved],remaining=Math.max(0,Math.round((p.due-p.paid)*100)/100);
 return <dialog ref={dialog} aria-label="Efetivar reserva" onCancel={e=>{e.preventDefault();if(!busy)close()}} style={{width:'min(700px,94vw)',maxHeight:'90dvh',border:0,borderRadius:16,color:'inherit',padding:24,boxShadow:'0 0 0 100vmax #0f172a66'}}>
 <h2>{row.code} · {d.name}</h2><p>{o.room.name} · {day(d.arrival)} a {day(d.departure)}</p><p>{policyText(o.quote?.lodging_policy)}</p>
 <div className="sales-grid">{Object.entries({'Total aprovado':o.amount,['Sinal '+(p.kind==='percent'?p.basis+'%':'fixo')]:p.due,'Recebido':p.paid,'Falta para confirmar':remaining,'Saldo da hospedagem':o.amount-p.paid}).map(([k,v])=><div key={k}>{k}<br/><strong>{money(v)}</strong></div>)}</div>
 <p>Prazo de pagamento até {clock(p.deadline,d.zone)} · {p.hold?'Bloqueio temporário ao aguardar ou receber':'Sem bloqueio de disponibilidade'}</p>
 <Ledger items={p.history} zone={d.zone}/>
 <fieldset disabled={busy}>
 {remaining>0&&<><div className="sales-grid"><label>Forma de pagamento<select value={method} onChange={e=>M(e.target.value)}><option value="">Selecione</option>{Object.entries(p.methods).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>
 <label>Valor recebido (R$)<input type="number" min=".01" step=".01" value={amount} onChange={e=>{C(false);A(e.target.value)}}/></label>
 <label>Referência opcional<input maxLength={150} value={reference} onChange={e=>R(e.target.value)}/></label></div>
 <label><span><input type="checkbox" checked={confirmed} onChange={e=>C(e.target.checked)}/> Confirmo o recebimento efetivo de {money(+amount)} no caixa.</span></label>
 <button disabled={!method||!(+amount>0)||!confirmed} onClick={()=>execute('receive',{amount,method,reference})}>Registrar recebimento</button>
 {!row.pendingUntil&&<button onClick={()=>execute('wait')}>Aguardar pagamento</button>}</>}
 <div className="bar"><button className="main" disabled={remaining>0} onClick={()=>execute('convert')}>Efetivar reserva</button>
 <button onClick={close}>Cancelar operação</button></div></fieldset>
 {busy&&<p>Processando…</p>}{error&&<p role="alert">{error}</p>}
 </dialog>
}
