'use client';
import {useEffect,useMemo,useState} from 'react';
import {precheckinLabel} from '../../lib/precheckin-status.mjs';
import {conflict} from './hotel-stay-policy.mjs';
import {addDay,localDay,calendarCell} from './hotel-calendar-model.mjs';
const labels={pending:'Pré-reserva',available:'Disponível',reserved:'Reservado',occupied:'Ocupado',maintenance:'Manutenção',cleaning:'Limpeza / inspeção',unverified:'Não apurada',past:'Data passada'};
export default function HotelCalendar({data,onCell,busy}){
 const zone=data?.policy?.timezone||'America/Bahia',today=data?.today||localDay(new Date(),zone);
 const [start,S]=useState(''),[length,L]=useState(15),[search,Q]=useState('');
 const [,tick]=useState(0);
 useEffect(()=>{
  const expiry=Math.min(...(data?.rooms||[]).flatMap(r=>(r.holds||[]).map(h=>Date.parse(h.until_at))).filter(t=>t>Date.now()));
  if(!Number.isFinite(expiry))return;
  const timer=setTimeout(()=>tick(v=>v+1),Math.min(2147483647,expiry-Date.now()+50));
  return()=>clearTimeout(timer);
 });
 const first=start||today,days=Array.from({length},(_,i)=>addDay(first,i));
 const grouped=useMemo(()=>{
  const groups=new Map(),term=search.trim().toLocaleLowerCase('pt-BR');
  for(const room of data?.rooms||[]){
   if(![room.name,room.category,room.floor].join(' ').toLocaleLowerCase('pt-BR').includes(term))continue;
   const key=room.category||'Sem categoria';
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(room);
  }
  return groups;
 },[data?.rooms,search]);
 const byRoom=useMemo(()=>{
  const rows=new Map();
  for(const b of data?.reservations||[]){
   if(!rows.has(b.room_id))rows.set(b.room_id,[]);
   rows.get(b.room_id).push(b);
  }
  return rows;
 },[data?.reservations]);
 const guests=useMemo(()=>new Map((data?.guests||[]).map(g=>[g.id,g.name])),[data?.guests]);
 const fmt=d=>d.split('-').reverse().join('/');
 return <section className="hotel-calendar"><div className="hotel-calendar-tools">
 <button type="button" onClick={()=>S(addDay(first,-length))} aria-label="Período anterior">‹</button><button type="button" onClick={()=>S(today)}>Hoje</button><button type="button" onClick={()=>S(addDay(first,length))} aria-label="Próximo período">›</button>
 <label>Início <input type="date" value={first} onChange={e=>S(e.target.value)}/></label><label>Visualização <select value={length} onChange={e=>L(Number(e.target.value))}>{[7,15,30].map(n=><option key={n} value={n}>{n} dias</option>)}</select></label><label>Pesquisar <input value={search} onChange={e=>Q(e.target.value)} placeholder="Acomodação ou categoria"/></label></div>
 <p>{fmt(first)} a {fmt(days.at(-1))} · Clique em uma data para reservar ou consultar.</p>
 <div className="hotel-calendar-legend">{Object.entries(labels).map(([k,v])=><span key={k}><i data-state={k} style={k==="pending"?{background:"#6941a5"}:undefined}/>{v}</span>)}</div>
 <div className="hotel-calendar-scroll" tabIndex={0} role="region" aria-label="Disponibilidade por acomodação e data"><table><thead><tr><th scope="col">Acomodação</th>{days.map(d=><th scope="col" key={d} data-today={d===today} data-weekend={[0,6].includes(new Date(d+'T00:00:00Z').getUTCDay())}><small>{new Intl.DateTimeFormat('pt-BR',{weekday:'short',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'))}</small><br/>{d.slice(8)}/{d.slice(5,7)}</th>)}</tr></thead><tbody>
 {[...grouped].map(([cat,rooms])=><Category key={cat} {...{cat,rooms,days,today,zone,byRoom,guests,onCell,busy,data}}/>)}
 </tbody></table></div>{!grouped.size&&<p>Nenhuma acomodação encontrada.</p>}<small>Disponibilidade indicativa; a confirmação é validada pelo motor de reservas. A saída não ocupa a noite seguinte.</small></section>;
}
function Category({cat,rooms,days,today,zone,byRoom,guests,onCell,busy,data}){
 return <><tr className="hotel-calendar-category"><th scope="row">{cat}</th>{days.map(d=><td key={d}/>)}</tr>{rooms.map(room=>{
 const cells=days.map(d=>calendarCell(room,byRoom.get(room.id)||[],d,today,zone));
 return <tr key={room.id}><th scope="row">{room.name}<small>{room.floor}</small></th>{cells.map((cell,i)=>{
 const b=cell.booking,previous=cells[i-1],next=cells[i+1],same=c=>b&&c?.booking?.id===b.id;
 const times=b&&[b.planned_checkin_at,b.planned_checkout_at].map(t=>t?new Date(t).toLocaleTimeString('pt-BR',{timeZone:zone,hour:'2-digit',minute:'2-digit'}):'—').join(' → ');
 const insufficient=b&&byRoom.get(room.id)?.some(x=>x.id!==b.id&&((x.departure===b.arrival&&conflict(x,b))||(b.departure===x.arrival&&conflict(b,x))));
 const hold=cell.state==='pending'&&room.holds?.find(h=>h.arrival<=days[i]&&days[i]<h.departure&&Date.parse(h.until_at)>Date.now());
 const precheckin=data?.canPrecheckin&&b?.status==='reserved'?precheckinLabel(b.precheckin_state):null;
 const detail=hold?.online?['Online',hold.online.guest,hold.online.variant,'Consultar em Pré-reservas'].filter(Boolean).join(' · '):b&&[b.originLabel,insufficient&&'Preparo insuficiente',b.guest_name||guests.get(b.guest_id)||'Hóspede',times,precheckin&&'Pré-check-in: '+precheckin,b.lodging_policy?.cleaning_minutes!=null&&'Preparo '+b.lodging_policy.cleaning_minutes+' min'].filter(Boolean).join(' · ');
 const name=b&&(b.guest_name||guests.get(b.guest_id)||'Hóspede');
 return <td key={days[i]} data-today={days[i]===today}><button type="button" data-state={cell.state} data-conflict={cell.blocked||insufficient||undefined} data-join-left={!!same(previous)} data-join-right={!!same(next)} style={cell.state==='pending'?{background:'#6941a5',color:'white',opacity:1}:undefined} disabled={busy||cell.state==='pending'||cell.state==='past'||cell.state==='available'&&!data?.writable} title={`${room.name} · ${days[i]} · ${labels[cell.state]}${detail?' · '+detail:''}${cell.blocked?' · conflito de manutenção':''}`} aria-label={`${room.name}, ${days[i]}, ${labels[cell.state]}${detail?', '+detail:''}${cell.blocked?', conflito de manutenção':''}`} onClick={()=>onCell(room,days[i],cell)}>{b?!same(previous)?(<>{cell.blocked?'! '+name:name}{b.originLabel&&<small style={{display:'block'}}>{b.originLabel}</small>}{b.registration_state==='pre'&&<mark style={{display:'block'}}>Pré-cadastro</mark>}{precheckin&&<small style={{display:'block',fontSize:10}}>Pré-check-in: {precheckin}</small>}</>):cell.blocked?'!':'':cell.state==='pending'?hold?.online?<span style={{display:'block',lineHeight:1.2,fontSize:11}}>{hold.online.selecting?"Seleção online":"Pré online"}{hold.online.pre&&<mark> Pré-cadastro</mark>}<br/>{hold.online.guest?.split(' ')[0]||'…'}</span>:'Pré':cell.state==='available'?'+':cell.state==='maintenance'?'M':cell.state==='past'?'—':'•'}</button></td>;
 })}</tr>})}</>;
}
