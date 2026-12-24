import {useState} from 'react';
import {publicText,central,day,clock,money,status,statuses} from './hotel-sales.mjs';

export function Center({list,now,open,pin}){
 const [opts,set]=useState({tab:'Ativos',query:'',filter:'',sort:'updated',pin,page:0});
 const update=v=>set({...opts,page:0,pin:null,...v});
 const {rows,counts}=central(list.items,now,opts);
 const last=Math.max(0,Math.ceil(rows.length/20)-1),page=Math.min(last,opts.page);
 return <>
 <div className="bar">{Object.entries(counts).map(([tab,n])=><button key={tab} aria-pressed={opts.tab===tab} onClick={()=>update({tab,filter:''})}>{tab} ({n})</button>)}</div>
 <div className="sales-grid">
 <label>Pesquisar<input type="search" placeholder="Número, cliente, WhatsApp, e-mail ou reserva" value={opts.query} onChange={e=>update({query:e.target.value})}/></label>
 <label>Situação<select value={opts.filter} onChange={e=>update({filter:e.target.value})}><option value="">Todas</option>{Object.entries(statuses).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 <label>Ordenar por<select value={opts.sort} onChange={e=>update({sort:e.target.value})}><option value="updated">Última atualização</option><option value="created">Criação mais recente</option><option value="expires">Próximo vencimento</option></select></label></div>
 {!rows.length&&<p>Nenhum orçamento encontrado.</p>}
 {rows.slice(page*20,page*20+20).map(r=><article key={r.number}>
 <div className="bar"><strong>{r.code} · {r.name}</strong><b>{r.pendingUntil&&status(r,now)==='approved'?'Pré-reserva · '+money(r.advance)+' recebidos · prazo '+clock(r.pendingUntil,list.zone):statuses[status(r,now)]}</b><button onClick={()=>open(r.number)}>Abrir</button></div>
 <div className="sales-grid"><span>Criação · {clock(r.created,list.zone)}<br/>{publicText(r.author)||'Autoria histórica indisponível'}</span>
 <span>Hospedagem<br/>{day(r.arrival)} a {day(r.departure)}</span>
 <span>Validade<br/>{r.state==='draft'?'A partir da emissão':clock(r.expires,list.zone)}</span>
 <strong>{money(r.value)}{r.maximum>r.value?' a '+money(r.maximum):''}</strong></div>
 {r.reservation&&<span>Reserva · {r.bookingCode||'Vinculada'}</span>}</article>)}
 {last>0&&<div className="bar"><button disabled={!page} onClick={()=>set({...opts,page:page-1})}>Anterior</button>{page+1} / {last+1}<button disabled={page===last} onClick={()=>set({...opts,page:page+1})}>Próxima</button></div>}
 </>;
}
export function Settings({data,save}){
 const [c,set]=useState(()=>data.config?{...data.config,accepted:data.config.accepted.filter(k=>Object.hasOwn(data.methods||{},k))}:{scale:'hours',deposit:'none',accepted:[]});
 const change=patch=>set({...c,...patch});
 const field=(k,title,required=false)=><label>{title}<textarea required={required} maxLength={1000} value={c[k]||''} onChange={e=>change({[k]:e.target.value})}/></label>;
 return <form onSubmit={e=>{e.preventDefault();save(c)}}>
 <fieldset><legend>Condições da unidade · {data.zone}</legend>
 <p>{[data.brand?.name,data.brand?.address,data.brand?.phone,data.brand?.whatsapp,data.brand?.email,data.brand?.website,data.policy.checkin,data.policy.checkout].filter(Boolean).join(' · ')}</p>
 <div className="sales-grid"><label>Prazo após emissão<input type="number" required min="1" max="99999" value={c.duration||''} onChange={e=>change({duration:e.target.value})}/></label>
 <label>Contagem<select value={c.scale} onChange={e=>change({scale:e.target.value})}><option value="hours">Horas</option><option value="days">Dias (24 horas)</option></select></label></div>
 <small>A validade termina, no máximo, no horário de entrada.</small>
 {field('cancel','Política de cancelamento',true)}
 <strong>Formas de pagamento aceitas</strong>
 <div className="bar">{Object.entries(data.methods||{}).map(([k,v])=><label key={k}><span><input type="checkbox" checked={c.accepted.includes(k)} onChange={e=>change({accepted:e.target.checked?[...c.accepted,k]:c.accepted.filter(x=>x!==k)})}/> {v}</span></label>)}</div>
 {!Object.keys(data.methods||{}).length&&<p>Confira as formas de pagamento cadastradas na Hotelaria.</p>}
 <div className="sales-grid">
 {c.deposit!=='none'&&<><label>Prazo para pagamento em horas<input type="number" min="1" max="9999" placeholder="Até o vencimento" value={c.payHours||''} onChange={e=>change({payHours:e.target.value})}/><small>Conta da pré-reserva até, no máximo, a validade ou a entrada.</small></label>
 <label><span><input type="checkbox" checked={!!c.hold} onChange={e=>change({hold:e.target.checked})}/> Bloquear temporariamente a acomodação até o prazo de pagamento</span></label></>}
 <label>Sinal<select value={c.deposit} onChange={e=>change({deposit:e.target.value})}><option value="none">Sem sinal</option><option value="percent">Percentual</option><option value="fixed">Valor em reais</option></select></label>
 {c.deposit!=='none'&&<label>{c.deposit==='percent'?'Percentual (%)':'Valor (R$)'}<input required type="number" min=".01" step=".01" max={c.deposit==='percent'?100:999999999} value={c.amount||''} onChange={e=>change({amount:e.target.value})}/></label>}</div>
 {field('confirmation','Condições de confirmação',true)}{field('balance','Pagamento do saldo')}{field('instructions','Orientações complementares')}
 <button className="main">Salvar configurações comerciais</button></fieldset></form>
}
