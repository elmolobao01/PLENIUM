"use client";
import {useRef,useState} from 'react';
import HotelActionDialog from './hotel-action-dialog';
import {matching,priced,buildCells} from './hotel-matrix-copy.mjs';

const money=v=>priced(v)?Number(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):'Sem preço';
function Select({label,items,value,set,all=false}){
 return <label>{label}<select value={value} onChange={e=>set(e.target.value)}>
 {all&&<option value="">Todas</option>}
 {items.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>;
}
export default function MatrixCopy({plans,modes,categories,occupancy,settings,planId,modeId,categoryId,seed,url,close,done}){
 const [from,A]=useState(planId),[mode,B]=useState(modeId),[cat,C]=useState(seed?.category||categoryId),[occ,O]=useState(seed?.occupancy||'');
 const [to,T]=useState(planId),[target,M]=useState(modeId),[edits,E]=useState({});
 const [busy,W]=useState(false),[error,F]=useState(''),lock=useRef({});
 const reset=set=>v=>{set(v);E({});F('')};
 const available=plans.filter(x=>x.active&&!x.template_pending);
 const rows=[];
 for(const c of categories.filter(x=>!cat||cat===x.id))for(const o of occupancy.filter(x=>!occ||occ===x.id)){
  const original=matching(settings,from,mode,c,o);
  if(!original.length)continue;
  const source=original[0],id=source.id,e=edits[id]||{};
  const dc=categories.find(x=>x.id===e.category)||c,doo=occupancy.find(x=>x.id===e.occupancy)||o;
  const matches=matching(settings,to,target,dc,doo),dest=matches[0];
  const conflict=original.length!==1||matches.length>1?'Ambiguidade':!source.active||!priced(source.config.value)?'Origem indisponível':
   dest?.id===id?'Mesma célula':dest&&(!dest.active||!priced(dest.config.value))?'Destino indisponível':'';
  rows.push({source,id,c,o,dest,conflict,category:dc.id,occupancy:doo.id,selected:e.selected,replace:e.replace,value:e.value??source.config.value??''});
 }
 const selected=rows.filter(r=>r.selected);
 const overlap=selected.some(r=>selected.some(x=>x!==r&&((x.category===r.category&&x.occupancy===r.occupancy)||x.id===r.dest?.id)));
 function change(id,patch){E(old=>({...old,[id]:{...old[id],...patch}}));F('')}
 async function submit(event){
  event.preventDefault();if(lock.current.busy)return;
  try{
   F('');
   const cells=buildCells(rows);
   if(cells.some(x=>cells.some(y=>x.record_id===y.source)))throw Error('Uma origem selecionada também é destino.');
   const count=cells.filter(x=>x.replace).length;
   if(count&&!window.confirm('Substituir '+count+' valor(es) existente(s) no destino?'))return;
   const body={tariffAction:'copy_matrix',from,mode,tariff:to,modality:target,cells};
   const key=JSON.stringify(body);
   if(lock.current.key!==key)lock.current={key,request:crypto.randomUUID()};
   lock.current.busy=true;W(true);
   const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,request:lock.current.request})});
   const data=await res.json();
   if(!res.ok||!data.ok)throw Error(data.message||'Falha ao gravar valores.');
   done(data.updated);
  }catch(e){F(e.message);lock.current.busy=false;W(false)}
 }
 return <HotelActionDialog title="Duplicar diárias" busy={busy} onClose={close} wide>
 <form className="matrix-copy" onSubmit={submit}>
 <fieldset disabled={busy}><legend>Origem</legend>
 <Select label="Tarifa" items={available} value={from} set={reset(A)}/>
 <Select label="Modalidade" items={modes} value={mode} set={reset(B)}/>
 <Select label="Categoria" items={categories} value={cat} set={reset(C)} all/>
 <Select label="Ocupação" items={occupancy} value={occ} set={reset(O)} all/>
 </fieldset>
 <fieldset disabled={busy}><legend>Destino</legend>
 <Select label="Tarifa" items={available} value={to} set={reset(T)}/>
 <Select label="Modalidade" items={modes} value={target} set={reset(M)}/>
 </fieldset>
 <p>Selecione as diárias e ajuste os destinos. A cópia transfere apenas preços. Os períodos e serviços seguem a tarifa de destino.</p>
 {!rows.length&&<p>Sem diárias para estes filtros.</p>}
 {rows.map(({id,c,o,source,dest,value,category,occupancy:oid,selected,conflict,replace})=>{
 const move=k=>v=>change(id,{[k]:v,replace:false,selected:false});
 return <fieldset key={id} disabled={busy}>
 <legend>{c.name} · {o.name} · {money(source.config.value)}</legend>
 <Select label="Categoria de destino" items={categories} value={category} set={move('category')}/>
 <Select label="Ocupação de destino" items={occupancy} value={oid} set={move('occupancy')}/>
 <label>Novo valor (R$)<input type="number" min="0" max="99999999.99" step="0.01" disabled={!!conflict||!selected} required value={value} onChange={e=>change(id,{value:e.target.value})}/></label>
 <div>Destino · {money(dest?.config.value)}
 {conflict?<strong> · {conflict}</strong>:<label><input type="checkbox" checked={!!selected} onChange={e=>change(id,{selected:e.target.checked,replace:!!dest&&e.target.checked})}/>{dest?'Substituir valor existente':'Copiar valor'}</label>}</div>
 </fieldset>})}
 {overlap&&<p role="alert">Há destinos repetidos ou uma origem selecionada como destino. Revise a seleção.</p>}
 {error&&<p role="alert">{error}</p>}
 <div className="hotel-actions"><button type="button" disabled={busy} onClick={close}>Cancelar</button>
 <button className="primary-button" disabled={busy||overlap||!selected.length}>{busy?'Duplicando…':'Confirmar duplicação'}</button></div>
 </form></HotelActionDialog>;
}
