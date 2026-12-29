'use client';
import {useEffect,useState} from 'react';
export default function Precheckin(){
 const [people,change]=useState([]);
 const [info,setInfo]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function call(op,data){setBusy(true);setError('');try{const r=await fetch('/api/pre-checkin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,token:location.hash.slice(1),data})});const d=await r.json();if(!r.ok)throw Error(d.message);setInfo(d)}catch(e){setError(e.message)}finally{setBusy(false)}}
 useEffect(()=>{call('open')},[]);
 return <main style={{maxWidth:600,margin:'40px auto',padding:20}}><h1>Pré-check-in digital</h1>{error&&<p role="alert">{error}</p>}{busy&&<p>Processando…</p>}{info?.state==='submitted'?<p>Dados recebidos. A recepção confirmará sua chegada presencialmente.</p>:info&&<form onSubmit={e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.currentTarget));call('submit',{...d,companions:people,accepted:d.accepted==='on'})}} style={{display:'grid',gap:12}}><p>Entrada: {info.arrival} · Saída: {info.departure}</p>{[['name','Nome completo','text',140],['phone','Telefone','tel',30],['email','E-mail','email',254],['arrival','Previsão de chegada','time',5]].map(([name,label,type,max])=><label key={name}>{label}<input style={{display:'block',width:'100%'}} name={name} type={type} maxLength={max} required={name!=='arrival'}/></label>)}<fieldset><legend>Acompanhantes · {people.length} de {info.max}</legend>
 <p>Informe somente os nomes e a faixa de cada pessoa. Um responsável deve informar os dados dos menores.</p>
 {people.map((x,i)=><div key={i}><label>Nome completo {i+1}<input required minLength={2} maxLength={140} value={x.name} onChange={e=>change(people.map((v,j)=>j===i?{...v,name:e.target.value}:v))}/></label>
 <strong>{x.type==='child'?' Menor':' Adulto'}</strong> <button type="button" onClick={()=>change(people.filter((_,j)=>j!==i))}>Remover</button></div>)}
 {['adult','child'].map(type=><button type="button" key={type} disabled={people.length>=info.max||people.filter(x=>x.type===type).length>=(type==='child'?info.kids:info.adults)} onClick={()=>change([...people,{name:'',type}])}>{type==='child'?'+ Menor':'+ Adulto'}</button>)}
 </fieldset><label>Solicitações especiais<textarea name="notes" maxLength={500}/></label><p>{info.conditions?info.conditions:'Confirme as condições com a recepção.'}</p><label><input type="checkbox" name="accepted" required/> Li as condições apresentadas e autorizo o uso dos dados para esta hospedagem.</label><button disabled={busy}>Enviar pré-check-in</button></form>}</main>
}
