'use client';
import {useState,useEffect} from 'react';
import qr from 'qrcode-generator';
const iso=d=>d.toISOString().slice(0,10);
const shift=(day,n)=>iso(new Date(Date.parse(day)+n*86400000));
export function Code({value}){
 const code=qr(0,'M');code.addData(value);code.make();
 return <img alt="QR Code" style={{maxWidth:'100%',width:224,imageRendering:'pixelated'}} src={code.createDataURL(5,20)}/>
}
export function Month({page,api,choose}){
 const [first,set]=useState(page.today.slice(0,8)+'01'),[arrival,start]=useState(''),[status,mark]=useState({});
 const month=n=>iso(new Date(Date.UTC(+first.slice(0,4),+first.slice(5,7)-1+n,1)));
 const end=month(1),cells=Array.from({length:(Date.parse(end)-Date.parse(first))/86400000},(_,i)=>shift(first,i));
 useEffect(()=>{
 let stop=false;mark({});
 (async()=>{for(let i=0;i<cells.length&&!stop;i+=7){
 const date=cells[i];if(shift(date,6)<page.today)continue;
 try{const {days}=await api('calendar',{search:{arrival:date,departure:shift(date,page.minStay),adults:1,children:0,category:page.categories[0].name,extras:[]},overview:true});
 if(!stop)mark(s=>({...s,...Object.fromEntries(days.map((v,j)=>[shift(date,j),v]))}))}catch{break}
 }})();return()=>{stop=true}
 },[first,page]);
 return <section className="box113"><div className="nav114"><button aria-label="Mês anterior" disabled={first<=page.today.slice(0,8)+'01'} onClick={()=>set(month(-1))}>‹</button><b>{new Date(first).toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'})}</b><button aria-label="Próximo mês" onClick={()=>set(month(1))}>›</button></div>
 <h2>{arrival?'Escolha a saída':'Escolha a entrada'}</h2>
 {arrival&&<button onClick={()=>start('')}>Entrada em {arrival.split('-').reverse().join('/')} · Alterar</button>}
 <div className="month114">{'DSTQQSS'.split('').map((x,i)=><b key={i}>{x}</b>)}
 {cells.map((d,i)=>{const state=status[d],picked=d===arrival;return <button key={d} style={!i?{gridColumnStart:new Date(d).getUTCDay()+1}:undefined} className={picked?'picked':arrival?'':state} disabled={d<page.today||!!arrival&&(d<shift(arrival,page.minStay)||d>shift(arrival,page.maxStay))} onClick={()=>arrival?choose(arrival,d):start(d)}>{i+1}</button>})}</div>
 <small>Verde indica opção para 1 adulto por {page.minStay} noite(s). Cinza indica outra condição ou consulta pendente. Confirme o período e a ocupação na próxima etapa.</small></section>
}
export function Receipt({send}){
 const [proof,set]=useState(''),[error,msg]=useState('');
 return <><label>Comprovante opcional (JPG ou PNG, até 450 KB)<input type="file" accept="image/png,image/jpeg" onChange={e=>{
 const f=e.target.files[0];set('');msg('');if(!f)return;
 if(f.size>450000)return msg('Escolha uma imagem menor.');
 const r=new FileReader();r.onload=()=>set(r.result);r.readAsDataURL(f)
 }}/></label>{error}<button className="go113" onClick={()=>send(proof)}>Já realizei o pagamento</button></>
}
