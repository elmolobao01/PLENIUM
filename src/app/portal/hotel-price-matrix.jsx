"use client";
import MatrixCopy from './hotel-matrix-copy.jsx';
import {Duplicate} from './hotel-duplicate';
import {useState} from 'react';

const keyOf=value=>String(value||'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR').trim();
const order=['individual','duplo','triplo','quadruplo','quintuplo','familiar','coletivo'];
const rank=row=>{const index=order.indexOf(keyOf(row.name));return index<0?order.length:index;};

export default function HotelPriceMatrix({duplicate,url,classes,settings,plans,services,editable,onSaved,onManageOccupancy,onManageCategories}){
 const [copy,show]=useState(null);
 const [tariff,T]=useState(''),[modality,M]=useState(''),[draft,D]=useState({});
 const [included,I]=useState([]),[busy,B]=useState(false),[feedback,F]=useState('');
 const [categoryFilter,setCategoryFilter]=useState('');
 const modes=settings.filter(x=>x.kind==='modality'&&x.active);
 const plan=plans.find(x=>x.id===tariff)||plans.find(x=>x.active&&!x.template_pending)||plans[0];
 const planId=plan?.id||'',modeId=modes.find(x=>x.id===modality)?.id||modes[0]?.id||'';
 const canEdit=editable&&plan?.active&&!plan.template_pending;
 const categories=classes.filter(x=>x.kind==='category'&&x.active);
 const categoryId=categories.some(x=>x.id===categoryFilter)?categoryFilter:'';
 const visibleCategories=categories.filter(x=>!categoryId||x.id===categoryId);
 const occupancy=classes.filter(x=>x.kind==='occupancy'&&x.active).sort((a,b)=>(a.position??0)-(b.position??0)||rank(a)-rank(b)||a.name.localeCompare(b.name,'pt-BR'));
 function resolve(kind,config){
  if(config[kind+'_id'])return config[kind+'_id'];
  const matches=classes.filter(x=>x.kind===kind&&keyOf(x.name)===keyOf(config[kind]));
  return matches.find(x=>x.name===config[kind])?.id||(matches.length===1?matches[0].id:null);
 }
 const cells=new Map();
 for(const item of settings){
  if(item.kind!=='price'||item.plan_id!==planId||item.config?.modality_id!==modeId)continue;
  const key=resolve('category',item.config)+':'+resolve('occupancy',item.config);
  cells.set(key,[...(cells.get(key)||[]),item]);
 }
 const changed=Object.entries(draft).filter(([key,value])=>{
  const [category,occupancyId]=key.split(':');
  if(!categories.some(row=>row.id===category)||!occupancy.some(row=>row.id===occupancyId))return false;
  const old=cells.get(key)?.[0];
  return value!==''&&(!old||Number(value)!==Number(old.config.value));
 });
 function change(set,value){
  if(Object.keys(draft).length&&!window.confirm('Descartar alterações ainda não salvas?'))return;
  set(value);D({});I([]);F('');
 }
 async function save(e){
  e.preventDefault();if(busy||!canEdit||!changed.length)return;B(true);F('');
  try{
   const payload=changed.map(([key,value])=>{
    const [category,occupancy]=key.split(':');const previous=cells.get(key)?.[0];
    return {category,occupancy,value,record_id:previous?.id,previous_value:previous?.config.value};
   });
   const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({tariffAction:'save_matrix',tariff:planId,modality:modeId,cells:payload,new_config:{service_ids:included}})});
   const result=await response.json();if(!response.ok)throw Error(result.message);
   D({});F(`${result.updated} valor(es) salvo(s).`);onSaved();
  }catch(e){F(e.message)}finally{B(false)}
 }
 return <><form className="hotel-rate-matrix" onSubmit={save}>
  <div className="hotel-rate-matrix-heading"><h3>Valores das diárias</h3>
   {editable&&<div className="hotel-actions">
    <button type="button" className="ghost-button" disabled={busy} onClick={onManageCategories}>Editar categorias</button>
    <button type="button" className="ghost-button" disabled={busy} onClick={onManageOccupancy}>Gerenciar ocupações</button>
    {duplicate&&<button type="button" className="ghost-button" disabled={busy||!canEdit||!modeId||!!changed.length} onClick={()=>show({})}>Duplicar diárias</button>}
   </div>}
  </div>
  <div className="hotel-guest-toolbar">
   <label>Tarifa<select value={planId} disabled={busy} onChange={e=>change(T,e.target.value)}>
    {!plans.length&&<option value="">Nenhuma tarifa cadastrada</option>}
    {plans.map(x=><option key={x.id} value={x.id}>{x.name}{x.template_pending?' (a configurar)':!x.active?' (inativa)':''}</option>)}
   </select></label>
   <label>Modalidade<select value={modeId} disabled={busy} onChange={e=>change(M,e.target.value)}>
    {!modes.length&&<option value="">Nenhuma modalidade ativa</option>}
    {modes.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}
   </select></label>
   <label>Categoria<select value={categoryId} onChange={e=>setCategoryFilter(e.target.value)}>
    <option value="">Todas as categorias</option>
    {categories.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}
   </select></label>
  </div>
  {plan&&(plan.template_pending||!plan.active)&&<p role="status">{plan.template_pending?'Configure esta tarifa na aba Tarifas para cadastrar preços.':'Reative esta tarifa na aba Tarifas para editar os preços.'}</p>}
  {planId&&modeId&&!!visibleCategories.length&&!!occupancy.length?<div className="hotel-table-scroll"><table>
   <thead><tr><th scope="col">Ocupação</th>{visibleCategories.map(x=><th scope="col" key={x.id}>{x.name}</th>)}</tr></thead>
   <tbody>{occupancy.map(row=><tr key={row.id}><th scope="row">{row.name}</th>{visibleCategories.map(col=>{
    const key=col.id+':'+row.id,records=cells.get(key)||[], record=records[0];
    return <td key={col.id}>{records.length>1?<small>Preços duplicados</small>:<><input aria-label={`${row.name} / ${col.name}`}
     type="number" min="0" max="99999999.99" step=".01" disabled={!canEdit||busy}
     placeholder="Sem preço" value={draft[key]??record?.config.value??''}
     onChange={e=>D({...draft,[key]:e.target.value})}/>
     {record?.active&&duplicate&&<Duplicate disabled={!canEdit||busy||!!changed.length} label={record.name} onClick={()=>show({category:col.id,occupancy:row.id})}/>}{record&&!record.active&&<small>Inativo</small>}</>}</td>;
   })}</tr>)}</tbody>
  </table></div>:<p>Para exibir a matriz, selecione uma tarifa e uma modalidade e confira as categorias e ocupações ativas.</p>}
  {canEdit&&planId&&modeId&&services.some(item=>item.active)&&<details><summary>Serviços inclusos nas novas células</summary>
   {services.filter(item=>item.active).map(item=><label key={item.id} className="hotel-inline-check">
    <input type="checkbox" checked={included.includes(item.id)} onChange={e=>I(e.target.checked?[...included,item.id]:included.filter(id=>id!==item.id))}/>{item.name}
   </label>)}
  </details>}
  {feedback&&<p role="status">{feedback}</p>}
  {canEdit&&<div className="hotel-actions"><button className="primary-button" disabled={busy||!changed.length}>Salvar valores</button></div>}
 </form>{copy&&<MatrixCopy {...{plans,modes,categories,occupancy,settings,planId,modeId,categoryId,url}} seed={copy} close={()=>show(null)} done={n=>{show(null);F(n+" diária(s) duplicada(s).");onSaved()}}/>}</>;
}
