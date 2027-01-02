"use client";
import {useEffect,useState,useRef} from 'react';
import {categories,parseRates} from '../../lib/chatbot/meta-cost142.mjs';
const url='/api/admin/chatbots/meta-rates';
const fields={organization_id:'Organização',org:'Organização',waba:'WABA',phone:'ID do número',portfolio:'Portfólio',market:'Mercado',category:'Categoria',currency:'Moeda',month:'Mês',period:'Mês',calendar:'Referência',operations:'Operações',free_messages:'Grátis',billable_messages:'Tarifáveis',failed:'Falhas',refunded:'Créditos devolvidos',pending:'Pendentes',divergences:'Divergências',estimated_total:'Estimado conhecido',proved_total:'Comprovado',proved_count:'Com evidência',operation_id:'Operação',historical_status:'Histórico',cost_status:'Cálculo',pricing_at:'Data tarifária',pricing_model:'Modelo',billing_status:'Tarifação',delivery_status:'Entrega',estimated_cost:'Recálculo',frozen_cost:'Original',proved:'Cobrança documentada',position_month:'Posição mensal',unit_cost:'Tarifa base',valid_from:'Início',valid_until:'Fim exclusivo',tiers:'Faixas',source_reference:'Fonte',reviewed_by:'Responsável',reviewed_at:'Atualização',recorded_at:'Registro',actor:'Responsável',action:'Ação',details:'Detalhes',since_at:'Desde',zone:'Fuso IANA',source:'Referência documental',operation:'Operação UUID',at:'Data tarifária ISO',from:'Início ISO com fuso',until:'Fim exclusivo ISO',cost:'Valor unitário',amount:'Valor comprovado',proof_source:'Documento',original_source:'Fonte original',subtype:'Subtipo',settlement_status:'Liquidação na Meta'};
const tabs={summary:'Consolidado',costs:'Operações',rates:'Tarifas',accounts:'Contas',audit:'Auditoria'};
const columns={
 summary:'period calendar organization_id portfolio waba phone market currency category operations free_messages billable_messages failed refunded pending divergences estimated_total proved_total proved_count',
 costs:'operation_id historical_status delivery_status billing_status category pricing_model subtype market currency pricing_at organization_id waba phone portfolio position_month unit_cost frozen_cost estimated_cost cost_status refunded proved proof_source settlement_status original_source',
 rates:'market currency category unit_cost tiers valid_from valid_until source_reference reviewed_by reviewed_at',
 accounts:'org waba phone portfolio currency zone since_at source actor',audit:'recorded_at actor action operation_id details'};
const actions={rate:'Nova tarifa',import:'Importar JSON',account:'Conferir conta',context:'Conferir operação',proof:'Registrar comprovante'};
const combos={rate:'market currency category cost from until source',context:'operation market currency at source',proof:'operation currency amount source',account:'org waba phone portfolio currency zone from source'};
const hints={from:'2027-01-01T00:00:00-03:00',at:'2027-01-01T15:00:00Z',zone:'Ex. America/Sao_Paulo',cost:'Decimal com ponto',market:'ISO 2',currency:'ISO 3'};
const display=v=>v==null?'—':typeof v==='object'?JSON.stringify(v):String(v);
async function post(body){
 const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const d=await r.json();if(!r.ok)throw Error(d.error||'Verifique os campos e as permissões.');return d
}
export default function MetaRates(){
 const [data,setData]=useState(),[tab,setTab]=useState('summary'),[mode,setMode]=useState(''),[msg,say]=useState(''),[busy,lock]=useState(false),[preview,review]=useState(null),[page,go]=useState(0),[filter,apply]=useState(''),[tick,reload]=useState(0);
 const dialog=useRef(),form=useRef();
 useEffect(()=>{if(mode)dialog.current.showModal()},[mode]);
 useEffect(()=>{
 const c=new AbortController();setData(null);
 fetch(url+'?page='+page+'&'+filter,{cache:'no-store',signal:c.signal}).then(async r=>{if(r.status===403)return setData(false);if(!r.ok)throw Error();const d=await r.json();if(!c.signal.aborted)setData(d)}).catch(()=>{if(!c.signal.aborted)say('Consulta indisponível. Verifique o SQL 1.4.2.')});return()=>c.abort()
 },[page,filter,tick]);
 function open(key){review(null);say('');setMode(key)}
 async function handle(action){
 if(busy)return;lock(true);say('');
 try{
 const inputs=form.current?Object.fromEntries(new FormData(form.current)):{};
 if(action==='lookup'){
 const res=await post({...inputs,action});
 for(const k of ['currency','portfolio'])form.current.elements[k].value=res[k]||'';
 say('ID de fuso Meta '+(res.zoneId||'indisponível')+'. Confira o fuso IANA e preencha os dados ausentes conforme documento da conta.');return
 }
 if(!preview&&['import','rate'].includes(action)){
 const rows=parseRates(action==='import'?JSON.parse(inputs.rows):[{...inputs,tiers:JSON.parse(inputs.tiers||'[]')}]);
 review((await post({action:'preview',rows})).rows);return
 }
 const res=await post(preview?{action:'publish',rows:preview,confirm:true}:{action,...inputs});
 setMode('');review(null);say(action==='capture'?res.captured+' novas estimativas preservadas.':'Registro salvo. Confira o histórico e reprocesse as pendências.');go(0);reload(n=>n+1);
 }catch(e){say(e instanceof SyntaxError?'Confira a estrutura JSON.':e.message)}finally{lock(false)}
 }
 if(data===false)return null;
 const rows=data?.[tab]||[],keys=columns[tab].split(' ');
 return <section className="root-panel">
 <h3>Tarifas e custos Meta</h3>
 <p>Totais parciais por moeda. O traço indica ausência de valor. A estimativa usa o histórico preservado e o volume observado. A comprovação exige documento.</p>
 <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{Object.entries(actions).map(([k,label])=><button key={k} disabled={busy} onClick={()=>open(k)}>{label}</button>)}<button disabled={busy} onClick={()=>handle('capture')}>Reprocessar pendências</button><button onClick={()=>reload(n=>n+1)}>Atualizar</button></div>
 <p role="status">{!mode&&msg}</p>
 {Object.entries(tabs).map(([k,v])=><button key={k} aria-pressed={tab===k} style={tab===k?{background:'#123954',color:'white'}:{}} onClick={()=>{go(0);setTab(k)}}>{v}</button>)}
 <form hidden={!['summary','costs'].includes(tab)} onSubmit={e=>{e.preventDefault();apply(new URLSearchParams(new FormData(e.currentTarget)).toString());go(0)}}>
 {'organization_id portfolio waba phone market category currency month'.split(' ').map(k=><input key={k} type={k==='month'?'month':'text'} aria-label={fields[k]} placeholder={fields[k]} name={k} style={{maxWidth:165,margin:'12px 4px'}}/>)}<button>Filtrar</button><button type="reset" onClick={()=>{go(0);apply('')}}>Limpar</button></form>
 <div className="root-table-wrap" style={{overflow:'auto',maxHeight:510}}><table className="root-table"><thead><tr>{keys.map(k=><th key={k}>{fields[k]}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{keys.map(k=><td key={k} style={{minWidth:105,maxWidth:310,whiteSpace:'normal',overflowWrap:'anywhere'}}>{display(r[k])}</td>)}</tr>)}</tbody></table></div>
 {!rows.length&&data&&<p>Nenhum registro nesta página.</p>}
 <button disabled={!page} onClick={()=>go(page-1)}>Anterior</button> Página {page+1} <button disabled={!data?.truncated} onClick={()=>go(page+1)}>Próxima</button>
 {mode&&<dialog ref={dialog} aria-label={actions[mode]} style={{width:'min(660px,90vw)',border:0,borderRadius:16,padding:24,color:'#14324b',maxHeight:'86vh'}} onCancel={e=>{e.preventDefault();if(!busy)open('')}}>
 <h3>{actions[mode]}</h3>
 <form ref={form} onSubmit={e=>{e.preventDefault();handle(mode)}}>
 <fieldset disabled={busy||!!preview} style={{border:0,display:'grid',gap:10}}>
 {mode==='import'?<label>Lista JSON com market, currency, category, cost (texto), from, until opcional, source e tiers. Máximo de 100 linhas.<textarea name="rows" required rows={8} style={{width:'100%'}}/></label>:combos[mode].split(' ').map(k=><label key={k} style={{display:'grid',gap:4}}>{fields[k]}{k==='category'?<select name={k}>{categories.map(x=><option key={x}>{x}</option>)}</select>:<input name={k} placeholder={k==='source'&&mode==='rate'?'URL oficial da Meta':hints[k]} required={k!=='until'}/>}</label>)}
 {mode==='rate'&&<label>Faixas JSON opcionais, com start inteiro e cost decimal em texto<input name="tiers" defaultValue="[]"/></label>}
 {mode==='account'&&<button type="button" onClick={()=>handle('lookup')}>Consultar moeda e proprietário na Meta</button>}
 </fieldset>
 {mode==='proof'&&<p>Apenas conferência documental. O registro anterior permanecerá na auditoria. Nenhum valor será movimentado.</p>}
 {preview&&<><p>Revise a fonte, o início de cada faixa e a moeda. A publicação encerra a vigência anterior no início da nova.</p><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify(preview,null,2)}</pre><button type="button" onClick={()=>review(null)}>Voltar</button></>}
 <p role="alert">{msg}</p><button disabled={busy}>{preview?'Confirmar publicação':['rate','import'].includes(mode)?'Validar e revisar':'Registrar'}</button> <button disabled={busy} type="button" onClick={()=>open('')}>Cancelar</button>
 </form></dialog>}
 </section>
}
