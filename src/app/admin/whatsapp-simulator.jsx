"use client";
import {useState,useEffect,useRef} from 'react';
import {create,sectors,tick,transitions} from './simulation.mjs';
import {events} from '../../lib/chatbot/notifications.mjs';
export default function Simulator(){
 const [s,set]=useState(()=>create()),[text,write]=useState('');
 const log=useRef(null);
 useEffect(()=>{log.current.scrollTop=log.current.scrollHeight},[s.history]);
 function act(type,key){set(old=>tick(old,{type,key}))}
 function ask(value){set(old=>tick(old,{type:'input',text:value}));write('')}
 function reset(segment=s.segment,limit=s.limit){
  if(s.history.length&&!confirm('Apagar o histórico e iniciar outro teste?'))return;
  set(create(segment,limit));write('');
 }
 return <div className="wa54">
 <style>{`.wa54{color:#173450;font-size:14px}.wa54 .bar{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin:12px 0}.wa54 :is(button,input,select){font:inherit;border:1px solid #bfcede;border-radius:9px;padding:10px;background:white;color:#153850}.wa54 button{cursor:pointer}.wa54 button:disabled{opacity:.5;cursor:default}.wa54 .main{background:#106059;color:white}.wa54 .cols{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(250px,1fr);gap:18px}.wa54 .log{height:330px;overflow:auto;background:#e7f1ee;padding:14px;border-radius:12px}.wa54 .log p{white-space:pre-wrap;overflow-wrap:anywhere;background:white;border-radius:10px;padding:12px;width:fit-content;max-width:85%;margin:8px 0}.wa54 .log p[data-kind=Cliente]{margin-left:auto;background:#c2ecd9}.wa54 .log p[data-kind=Sistema]{background:transparent;margin:auto;text-align:center;font-size:13px}.wa54 label{display:flex;gap:7px;align-items:center;flex-wrap:wrap}.wa54 input[type=checkbox]{width:18px;height:18px;accent-color:#106059}.wa54 .event{display:flex;align-items:center;gap:8px;border-bottom:1px solid #e1e9ef;padding:6px 0}.wa54 .event button{margin-left:auto}.wa54 aside{padding:12px;border:1px solid #dce5f2;border-radius:12px}@media(max-width:900px){.wa54 .cols{grid-template-columns:minmax(0,1fr)}}`}</style>
 <p>Teste local com empresa fictícia. Sem envio pela Meta ou desconto real. Ao sair desta aba, o histórico será apagado.</p>
 <div className="bar"><label>Segmento<select value={s.segment} onChange={e=>reset(e.target.value)}>{Object.entries(sectors).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 <label>Franquia<select value={s.limit} onChange={e=>reset(s.segment,Number(e.target.value))}><option value="1000">Básico · 1.000</option><option value="2000">Standard · 2.000</option><option value="3">Teste curto · 3</option></select></label>
 <button onClick={()=>reset()}>Reiniciar</button></div>
 <div className="bar"><button className="main" onClick={()=>act('connect')}>{s.connected?'Desconectar':'Simular conexão'}</button>
 <strong>{s.connected?'Conectado em teste':'Desconectado'} · Saldo {s.balance} · Consumo {s.limit-s.balance}</strong>
 {s.paused&&<button onClick={()=>act('resume')}>Retomar robô</button>}</div>
 <div className="cols"><div><div className="log" role="log" ref={log}>{!s.history.length&&'Simule a conexão e clique em “Olá” para iniciar.'}
 {s.history.map((m,i)=><p key={i} data-kind={m.type}><b>{m.type}</b><br/>{m.text}</p>)}</div>
 <div className="bar">{['Olá','1','1.1','Menu','Atendente'].map(t=><button key={t} disabled={!s.connected} onClick={()=>ask(t)}>{t}</button>)}</div>
 <form className="bar" onSubmit={e=>{e.preventDefault();if(s.connected)ask(text)}}><input style={{flex:1,minWidth:0}} aria-label="Mensagem fictícia" maxLength={500} value={text} onChange={e=>write(e.target.value)} placeholder="Mensagem fictícia"/><button className="main" disabled={!s.connected||!text.trim()}>Simular</button></form>
 <small>Cada resposta ou aviso gerado consome um crédito fictício. Últimos 100 registros. Sem IA.</small></div>
 <aside>{['HOTELARIA','RESERVAS'].includes(s.segment)?<>
 <strong>Reserva de teste #{s.seq}</strong><p>{events.find(([k])=>k===s.stage)?.[1]||'Aguardando pré-reserva'}</p>
 <label><input type="checkbox" checked={s.enabled} onChange={()=>act('toggle')}/>Ativar avisos de teste</label>
 <p>Marque os avisos desejados e simule cada etapa. Eventos sem aviso também avançam a reserva.</p>
 {events.map(([k,title])=><div className="event" key={k}><label><input type="checkbox" checked={s.items[k].enabled} onChange={()=>act('toggle',k)}/>{title}</label>
 <button disabled={!s.connected||!transitions[s.stage]?.includes(k)} onClick={()=>act('event',k)}>Simular</button></div>)}
 <button style={{marginTop:12}} onClick={()=>act('new')}>Nova pré-reserva</button></>:<><b>Teste o menu de {sectors[s.segment]}</b><p>Digite 1 para abrir os assuntos, 2 para consultar instruções ou 3 para simular atendimento humano.</p><p>Para testar avisos de hospedagem, escolha Hotelaria ou Reservas.</p></>}</aside></div></div>
}
