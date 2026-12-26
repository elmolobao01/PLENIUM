'use client';
import {useState,useEffect} from 'react';
import '../reservas/online.css';
const defaults={slug:'',enabled:false,published:false,auto:false,manualHold:true,showCount:false,minutes:20,discount:0,minLead:0,maxLead:365,minStay:1,maxStay:30,paymentMode:'none',plans:[],categories:[],variants:[],services:[],blocked:[],color:'#18554c'};
const states={pending:'Para análise',confirmed:'Confirmada',expired:'Expirada',cancelled:'Cancelada',rejected:'Recusada'};
export default function Online({unit,onUnitChange,onSaved}){
 const [offset,paginate]=useState(0);
 const [data,set]=useState({}),[c,edit]=useState(defaults),[busy,wait]=useState(false),[msg,say]=useState(''),[reason,note]=useState({});
 const patch=x=>edit({...c,...x});
 async function run(body,start=0){
 wait(true);say('');
 const get=async payload=>{
 const r=await fetch('/api/portal/hotelaria?kind=online&unit='+(unit||'')+'&offset='+start,payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{cache:'no-store'});
 const d=await r.json();if(!r.ok)throw Error(d.message);return d};
 try{
 if(body){await get(body);onSaved?.()}
 const x=await get();set(x);paginate(start);if(!unit&&x.units?.length===1)onUnitChange(x.units[0].id);
 edit({...defaults,name:x.name,...x.config});if(body)say('Alteração registrada.');
 }catch(e){say(e.message)}finally{wait(false)}
 }
 useEffect(()=>{run()},[unit]);
 const field=(k,l,type='text')=><label key={k}>{l}<input type={type} value={c[k]??''} onChange={e=>patch({[k]:type==='number'?e.target.valueAsNumber:e.target.value})}/></label>;
 const check=(k,l)=><label key={k}><input type="checkbox" checked={!!c[k]} onChange={()=>patch({[k]:!c[k]})}/>{l}</label>;
 return <section className="on113"><div className="box113"><h2>Reservas Online</h2>
 <div className="grid113"><label>Unidade<select value={unit||''} onChange={e=>onUnitChange(e.target.value)} disabled={busy}><option value="">Selecione</option>{data.units?.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
 <button disabled={busy} onClick={()=>run()}>Atualizar solicitações</button></div>
 {msg&&<p role="alert">{msg}</p>}
 {data.config?.published&&data.config.enabled&&<a target="_blank" rel="noreferrer" href={'/reservas/'+data.config.slug}>{location.origin}/reservas/{data.config.slug}</a>}</div>
 {unit&&data.catalog&&<fieldset disabled={busy}>
 <div className="box113"><h3>Solicitações da página pública</h3>
 {!data.history?.length&&'Nenhuma solicitação.'}
 {data.history?.map(x=><details key={x.id}><summary>{states[x.state]} · {x.person.name} · {x.arrival} · {x.category}</summary>
 <p>{x.arrival} a {x.departure} · R$ {x.amount} · Prazo até {new Date(x.expires).toLocaleString('pt-BR')}</p>
 <p>{x.person.email} · {x.person.phone} · {x.person.passport?'Passaporte':'CPF'} {x.person.passport||x.person.cpf}</p>
 {x.prep&&<p>Preparação prioritária · modalidade {x.prep}</p>}
 {x.note}{x.state==='pending'&&<><label>Justificativa {x.prep==='C'&&'obrigatória para autorizar a preparação'}<input value={reason[x.id]||''} onChange={e=>note({...reason,[x.id]:e.target.value})}/></label>
 {['approve','reject'].map((op,i)=><button key={op} onClick={()=>{if(confirm(i?'Recusar solicitação?':'Autorizar e efetivar esta reserva?'))run({op,id:x.id,reason:reason[x.id]})}}>{i?'Recusar':'Aprovar e reservar'}</button>)}</>}
 </details>)}
 {offset>0&&<button onClick={()=>run(null,offset-50)}>Anteriores</button>}{data.history?.length===50&&<button onClick={()=>run(null,offset+50)}>Próximas</button>}
 {data.stats&&<><h3>Reservas por canal · histórico</h3>{data.stats.map(x=><div key={x.unit_id+x.channel}>{data.units.find(y=>y.id===x.unit_id)?.name} · {x.channel} · {x.qty}</div>)}</>}</div>
 <div className="box113"><h3>Publicação e atendimento</h3><div className="grid113">
 {check('enabled','Ativar vendas online')}{check('published','Publicar página')}{check('auto','Confirmação automática')}{check('manualHold','Reter vaga durante a análise')}{check('showCount','Mostrar vagas restantes')}
 {field('name','Nome público')}{field('slug','Endereço após /reservas/ (letras minúsculas, números e hífen)')}{field('color','Cor principal','color')}{field('contacts','Contatos públicos')}</div>
 <p>A página usa a logomarca da unidade. A análise manual precisa terminar dentro do prazo de confirmação.</p>
 <div className="grid113">{[['minutes','Prazo de confirmação (min)'],['discount','Desconto direto nas diárias (%)'],['minLead','Antecedência mínima (dias)'],['maxLead','Antecedência máxima (dias)'],['minStay','Mínimo de noites'],['maxStay','Máximo de noites']].map(([k,l])=>field(k,l,'number'))}
 <label>Pagamento<select disabled><option>Sem antecipação</option><option disabled>Sinal percentual</option><option disabled>Sinal fixo</option><option disabled>Integral</option></select></label>
 {['payment','cancel'].map((k,i)=><label key={k}>{i?'Política de cancelamento':'Condições de pagamento'}<textarea value={c[k]||''} onChange={e=>patch({[k]:e.target.value})}/></label>)}</div>
 <p>PIX e cartão dependem da integração financeira própria do estabelecimento.</p></div>
 <div className="box113"><h3>Categorias e inventário</h3>
 {data.catalog.categories.map(x=>{
 const row=c.categories.find(i=>i.name===x.name),rest=c.categories.filter(i=>i!==row);
 const update=v=>patch({categories:[...rest,{...row,...v}]});
 return <div key={x.name}><label><input type="checkbox" checked={!!row} onChange={()=>row?patch({categories:rest}):update({name:x.name,quota:x.quota})}/>{x.name} · {x.quota} acomodações</label>
 {row&&<div className="grid113">{['quota','description','photo'].map((k,i)=><label key={k}>{['Quantidade online','Descrição','Foto pública (URL HTTPS)'][i]}<input type={i?'text':'number'} value={row[k]??''} onChange={e=>update({[k]:e.target.value})}/></label>)}</div>}</div>})}
 {['plans','variants','services'].map((k,i)=><section key={k}><h3>{['Tarifas','Modalidades','Adicionais disponíveis'][i]}</h3><div className="grid113">{data.catalog[k].map(x=><label key={x.id}><input type="checkbox" checked={c[k].includes(x.id)} onChange={e=>patch({[k]:e.target.checked?[...c[k],x.id]:c[k].filter(j=>j!==x.id)})}/>{x.name}</label>)}</div></section>)}
 <h3>Noites bloqueadas · datas inclusivas</h3>{c.blocked.map((b,i)=><div className="grid113" key={i}>{['start','end'].map(k=><label key={k}>{k==='start'?'De':'Até'}<input type="date" value={b[k]} onChange={e=>patch({blocked:c.blocked.map(y=>y===b?{...y,[k]:e.target.value}:y)})}/></label>)}<button onClick={()=>patch({blocked:c.blocked.filter(y=>y!==b)})}>Remover</button></div>)}
 <button onClick={()=>patch({blocked:[...c.blocked,{start:'',end:''}]})}>Adicionar bloqueio</button>
 <button className="go113" onClick={()=>run({op:'save',config:c,revision:data.revision})}>Salvar configuração</button>
 {msg&&<p role="alert">{msg}</p>}</div></fieldset>}</section>
}
