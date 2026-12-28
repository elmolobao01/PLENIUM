"use client";
import {useState,useEffect} from 'react';
import {plans,packs} from '../../lib/chatbot/wallet-orders.mjs';
import css from './chatbot-wallet.module.css';
const money=v=>(v/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const end=v=>date(new Date(Date.parse(v+'T00:00:00Z')-86400000).toISOString());
const date=v=>v.slice(0,10).split('-').reverse().join('/');
const labels={paused:'Automação pausada',detached:'Desvinculado do PLENIUM',grant:'Crédito concedido',requested:'Em análise',scheduled:'Cobrança programada',completed:'Concluída',rejected:'Recusada',cancelled:'Cancelada',open:'Em aberto',overdue:'Vencida',paid:'Pago',confirmed:'Em confirmação',refunded:'Estorno',review:'Em revisão',issuing:'Em emissão',ready:'Operacional',pending:'Aguardando validação',invalid:'Credencial inválida',suspended:'Suspenso',reconnect:'Reconectar',empty:'Saldo esgotado',configuration:'Verificar configuração',wallet:'Verificar carteira',contract:'Contrato inativo',channel_disabled:'Canal desativado',production_disabled:'Automação desativada',admission_disabled:'Fila desativada',included:'Franquia',prepaid:'Adicional',debit:'Débito',credit:'Crédito',reserve:'Reserva',release:'Liberação',refund:'Estorno',consume:'Consumo'};
const label=s=>Object.hasOwn(labels,s)?labels[s]:String(s).replaceAll('_',' ');
export default function ChatbotWallet({root=false,onFinance,onSettings,connectionVersion=0}){
 const url=root?'/api/admin/chatbots/carteira':'/api/portal/chatbot/carteira';
 const [data,setData]=useState(null),[page,setPage]=useState(0),[reload,refresh]=useState(0),[busy,setBusy]=useState(false),[message,notify]=useState(''),[error,setError]=useState('');
 useEffect(()=>{
  const ac=new AbortController();setData(null);setError('');
  fetch(url+'?page='+page,{cache:'no-store',signal:ac.signal}).then(async r=>{
   const body=await r.json();if(!r.ok)throw Error(body.message);if(!ac.signal.aborted)setData(body)
  }).catch(e=>{if(!ac.signal.aborted)setError(e.message||'Consulta indisponível.')});
  return ()=>ac.abort();
 },[page,reload,url,connectionVersion]);
 async function act(action,description,o={},quantity){
  if(busy)return;
  const body={action,id:o.id||crypto.randomUUID(),quantity};
  if(action==='reject'){
   const reason=prompt("Motivo para o cliente (3 a 240 caracteres)");if(reason===null)return;
   if(reason.trim().length<3||reason.length>240)return notify('Confira o motivo da recusa.');body.reason=reason;
  }
  if(action==='complete'&&o.quantity===0){
   const credit=prompt("Informe em reais o crédito proporcional já lançado no contrato Standard, após conferir a quitação. Use 0 se não houver crédito.");
   if(credit===null)return;
   if(!/^\d{1,7}([,.]\d{1,2})?$/.test(credit))return notify('Valor inválido.');
   body.credit=Math.round(Number(credit.replace(',','.'))*100);
  }
  if(!confirm(description+'?'+(o.id?'\n'+(o.client||o.organization_id)+' • '+o.id.slice(0,8):'\nA solicitação passa por análise administrativa.')))return;
  setBusy(true);notify('');
  try{
   const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
   const result=await r.json();notify(r.ok?'Solicitação '+body.id.slice(0,8)+' • '+label(result.status):result.message);
  }catch{notify('Resultado incerto. Confira o histórico antes de repetir.')}
  finally{setBusy(false);setPage(0);refresh(x=>x+1)}
 }
 const w=data?.w,allow=data?.enabled&&data.active&&!data.open&&!busy;
 return <section className={css.wrap}>
  <header><div><small>PLENIUM CHATBOTS</small><h2>{root?'Solicitações comerciais':'Plano e consumo'}</h2></div>
   <div>{!root&&<button onClick={onFinance}>Meu Financeiro</button>}<button disabled={busy} onClick={()=>refresh(x=>x+1)}>Atualizar</button></div>
  </header>
  {message&&<p role="status">{message}</p>}
  {error?<p role="alert">{error}</p>:!data?<p>Consultando carteira…</p>:<>
  {!root&&<>
   {w?<><div className={css.grid}>
    <article><small>Plano atual</small><strong>{plans[w.plan_code]}</strong>De {date(w.cycle_start)} a {end(w.cycle_end)}</article>
    <article><small>Franquia utilizada</small><strong>{w.percent}%</strong><progress value={w.used} max={w.monthly_allowance}/>{w.used} de {w.monthly_allowance} mensagens</article>
    <article><small>Saldo registrado</small><strong>{w.total.toLocaleString('pt-BR')}</strong>{w.included_remaining} do plano + {w.prepaid_remaining} adicionais</article>
   </div>{w.warning&&<p className={css.warning} role="status">{w.warning}</p>}</>:<p>Carteira indisponível. Consulte a PLENIUM.</p>}
   <div><b>WhatsApp Business</b>{data.states.length?data.states.map((c,i)=><p key={i}>{c.number} · {label(c.state)}</p>):' · Nenhum número conectado'} <button onClick={onSettings}>Configurar WhatsApp</button></div>
   <h3>Recargas</h3>
   {!data.active?<p>Confira o contrato e o ciclo da carteira antes de solicitar.</p>:data.open?<p>Existe uma solicitação em andamento. Acompanhe abaixo.</p>:null}
   <div className={css.grid}>{packs.map(({n,c})=><article key={n}><small>{n.toLocaleString('pt-BR')} mensagens</small><strong>{money(c)}</strong><button disabled={!allow} onClick={()=>act('request','Solicitar '+n+' mensagens por '+money(c),{},n)}>Solicitar recarga</button></article>)}</div>
   {w?.plan_code==='CHATBOT_BASIC'&&<article><b>Standard com IA · 2.000 mensagens por mês</b><p>Referência mensal de R$ 99,90 para 12 meses. O crédito proporcional depende do período pago e das condições do contrato. Os créditos adicionais são preservados.</p><button disabled={!allow} onClick={()=>act('request','Solicitar análise de upgrade para Standard',{},0)}>Solicitar upgrade</button></article>}
  </>}
  {!data.enabled&&<p className={css.warning}>Solicitações desabilitadas neste ambiente. Consulta disponível.</p>}
  {root&&!data.billing&&<p>Agendamento financeiro desabilitado.</p>}
  <h3>Histórico de solicitações</h3>
  {!data.orders.length&&<p>Sem solicitações nesta página.</p>}
  {data.orders.map(o=><article key={o.id}>
   <small>{root&&(o.client||o.organization_id)+' · '}{date(o.created_at)} · {o.id.slice(0,8)}</small>
   <h4>{o.quantity?o.quantity+' mensagens · '+money(o.amount_cents):'Upgrade para Standard'}</h4>
   <b>{label(o.status)}</b>{o.payment&&' · '+label(o.payment)}
   {o.credit_cents!=null&&<p>Crédito contratual informado {money(o.credit_cents)}</p>}
   {o.reason&&<p>{o.reason}</p>}
   {o.status==='completed'&&o.quantity>0&&o.payment!=='paid'&&<p role="alert">Revisão financeira necessária após liberação.</p>}
   {root&&data.enabled&&<div>
    {o.status==='requested'&&<>
    {o.quantity?<button disabled={busy||!data.billing} onClick={()=>act('schedule','Programar cobrança PIX de '+money(o.amount_cents)+' para daqui a 3 dias',o)}>Programar PIX</button>:
    <><p>Confira o pagamento e aplique o crédito proporcional no contrato. Encerre o Básico e ative o Standard antes de concluir.</p><button disabled={busy} onClick={()=>act('complete','Confirmar contrato Standard e atualizar carteira',o)}>Concluir upgrade</button></>}
    <button disabled={busy} onClick={()=>act('reject','Recusar solicitação',o)}>Recusar</button></>}
    {o.status==='scheduled'&&o.payment==='paid'&&<button disabled={busy||!data.billing} onClick={()=>act('complete','Liberar '+o.quantity+' créditos pagos',o)}>Liberar créditos</button>}
    {o.status==='scheduled'&&['cancelled','refunded'].includes(o.payment)&&<button disabled={busy} onClick={()=>act('close','Encerrar sem crédito',o)}>Encerrar</button>}
   </div>}
  </article>)}
  {!root&&<><h3>Movimentações da carteira</h3><small>Inclui reservas e estornos. Recargas liberadas constam no histórico de solicitações.</small>
   {data.history.length?<table><thead><tr><th>Data</th><th>Evento</th><th>Origem</th><th>Quantidade</th></tr></thead><tbody>{data.history.map((h,i)=><tr key={i}><td>{date(h.created_at)}</td><td>{label(h.event_kind)}</td><td>{label(h.wallet_source)}</td><td>{h.quantity}</td></tr>)}</tbody></table>:<p>Sem movimentações nesta página.</p>}</>}
  <footer><button disabled={!page||busy} onClick={()=>setPage(page-1)}>Anterior</button>Página {page+1}<button disabled={!data.more||busy} onClick={()=>setPage(page+1)}>Próxima</button></footer>
  </>}
 </section>
}
