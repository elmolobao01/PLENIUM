"use client";
import {Duplicate,Origin,useDuplicate,confirmLabel} from './hotel-duplicate';

import {useEffect,useState} from 'react';
import HotelActionDialog from './hotel-action-dialog';

export const catalogLabels={
 procedure:'Procedimentos e checklists',material:'Materiais e produtos',linen:'Enxoval',
 inspection:'Critérios de inspeção',maintenance_category:'Categorias',equipment:'Equipamentos'
};

const singular={procedure:'procedimento',material:'material ou produto',linen:'item de enxoval',inspection:'critério de inspeção',maintenance_category:'categoria',equipment:'equipamento'};

export async function workRequest(unit,{catalog=false,area,body,signal}={}){
 const query=new URLSearchParams({kind:'work',unit:unit||'',...(catalog?{catalog:'1'}:{area})});
 const response=await fetch('/api/portal/hotelaria?'+query,body?{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal
 }:{signal});
 const data=await response.json();
 if(!response.ok)throw new Error(data.message||'Operação indisponível.');
 return data;
}

export function CatalogList({unit,kind,items,rooms,onChange,area,copyTier}){
 const duplicate=useDuplicate();
 const [notice,notify]=useState('');
 const [search,setSearch]=useState('');
 const [status,setStatus]=useState('active');
 const [editing,setEditing]=useState(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const rows=items.filter(item=>item.kind===kind&&(status==='all'||item.active===(status==='active'))&&
  item.name.toLocaleLowerCase('pt-BR').includes(search.trim().toLocaleLowerCase('pt-BR')));
 const categories=items.filter(item=>item.kind==='maintenance_category'&&item.active);
 async function save(action,payload){
  if(editing?.copy)return duplicate.submit({area,kind,unit,row:editing.copy,draft:payload,busy:setBusy,error:setError,
   success:msg=>{setEditing(null);notify(msg);onChange()}});
  setBusy(true);setError('');
  try{await workRequest(unit,{catalog:true,body:{...payload,action}});await onChange();setEditing(null);}
  catch(e){setError(e.message);}finally{setBusy(false);}
 }
 function edit(row){notify('');setEditing(row);setError('');}
 return <>
  <div className="hotel-work-toolbar">
   <label>Pesquisar<input value={search} onChange={e=>setSearch(e.target.value)}/></label>
   <label>Situação<select value={status} onChange={e=>setStatus(e.target.value)}>
    <option value="active">Ativos</option><option value="inactive">Inativos</option><option value="all">Todos</option>
   </select></label>
   <button className="primary-button" onClick={()=>edit({})}>{kind==='maintenance_category'?'Nova categoria':`Novo ${singular[kind]}`}</button>
  </div>
  {notice&&<p role="status">{notice}</p>}{error&&!editing&&<p role="alert">{error}</p>}
  {!rows.length&&<p>Nenhum cadastro corresponde à pesquisa.</p>}
  <div className="hotel-catalog-list">{rows.map(row=><div key={row.id}>
   <div><strong>{row.name}</strong><small>{items.find(i=>i.id===row.parent_id)?.name||row.config?.group||''} {row.active?'· Ativo':'· Inativo'}</small></div>
   <div className="hotel-catalog-actions"><button onClick={()=>edit(row)}>Editar</button>{copyTier&&row.active&&<Duplicate label={row.name} disabled={busy} onClick={()=>{duplicate.reset();edit({...row,id:undefined,copy:row})}}/>}{' '}
    <button disabled={busy} onClick={()=>save(row.active?'deactivate':'activate',{id:row.id})}>{row.active?'Desativar':'Reativar'}</button>{' '}
    <button onClick={()=>edit({...row,remove:true})}>Excluir</button></div>
  </div>)}</div>
  {editing&&<HotelActionDialog title={editing.copy?'Duplicar '+singular[kind]:editing.remove?'Excluir cadastro':editing.id?'Editar cadastro':'Novo cadastro'}
   busy={busy} wide onClose={()=>setEditing(null)}>
   {editing.copy&&<Origin row={editing.copy}/>}<form className="hotel-work-dialog" onSubmit={e=>{
    e.preventDefault();
    const form=Object.fromEntries(new FormData(e.currentTarget));
    const config={...editing.config,description:form.description,group:form.group,position:Number(form.position)||0,
     required:form.required==='on',allow_na:form.allow_na==='on',measure:form.measure};
    if(kind==='equipment'){delete config.room_id;if(form.room)config.room_id=form.room;}
    save(editing.remove?'delete':'save',{kind,id:editing.id,name:form.name,parent_id:form.parent,config});
   }}>
    {editing.remove?<p>Confirma a exclusão de {editing.name}?</p>:<div className="hotel-work-form-grid">
     <label>{editing.copy?singular[kind][0].toUpperCase()+singular[kind].slice(1):'Nome'}<input name="name" required maxLength={editing.copy?100:200} defaultValue={editing.name}/></label>
     <label>Descrição<input name="description" maxLength={500} defaultValue={editing.config?.description}/></label>
     <label>Grupo<input name="group" maxLength={100} defaultValue={editing.config?.group}/></label>
     <label>Ordem<input name="position" type="number" min="0" max="10000" defaultValue={editing.config?.position||0}/></label>
     {['material','linen'].includes(kind)&&<label>Unidade de medida<input name="measure" maxLength={30} defaultValue={editing.config?.measure}/></label>}
     {['procedure','inspection'].includes(kind)&&<label><input name="required" type="checkbox" defaultChecked={editing.config?.required??true}/> Obrigatório</label>}
     {kind==='procedure'&&<label><input name="allow_na" type="checkbox" defaultChecked={editing.config?.allow_na}/> Permitir não aplicável</label>}
     {kind==='equipment'&&<>
      <label>Categoria<select name="parent" required defaultValue={editing.parent_id||''}><option value="">Selecione</option>
       {categories.map(category=><option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
      <label>Acomodação<select name="room" defaultValue={editing.config?.room_id||''}><option value="">Qualquer acomodação</option>
       {rooms.map(room=><option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
     </>}
    </div>}
    {error&&<p role="alert">{error}</p>}
    <div className="hotel-action-footer"><button type="button" disabled={busy} onClick={()=>setEditing(null)}>{editing.copy?"Cancelar":"Voltar"}</button>
     <button className="primary-button" disabled={busy}>{editing.copy?confirmLabel(busy):editing.remove?'Confirmar exclusão':'Salvar'}</button></div>
   </form>
  </HotelActionDialog>}
 </>;
}

export function CatalogWorkspace({area,unit,onUnitChange,children}){
 const [tab,setTab]=useState('types');
 const [data,setData]=useState(null);
 const [error,setError]=useState('');
 const [revision,setRevision]=useState(0);
 const keys=area==='cleaning'?['procedure','material','linen','inspection']:['maintenance_category','equipment'];
 useEffect(()=>{
  const controller=new AbortController();
  workRequest(unit,{catalog:true,signal:controller.signal}).then(async result=>{
   const work=result.unit?await workRequest(result.unit,{area,signal:controller.signal}):{};
   if(result.unit&&result.manageCatalog&&!result.seeded){
    await workRequest(result.unit,{catalog:true,body:{action:'seed'},signal:controller.signal});
    result=await workRequest(result.unit,{catalog:true,signal:controller.signal});
   }
   if(result.unit&&!unit&&!controller.signal.aborted)onUnitChange(result.unit);
   if(!controller.signal.aborted){setData({...result,rooms:work.rooms||[]});setError('');}
  }).catch(e=>{if(!controller.signal.aborted)setError(e.message);});
  return()=>controller.abort();
 },[unit,area,revision]);
 function reload(){setRevision(n=>n+1);}
 return <section className="client-panel hotel-work-panel hotel-catalog-panel">
  <nav className="hotel-inner-tabs" aria-label="Cadastros operacionais">
   {['types',...keys].map(key=><button key={key} aria-pressed={key===tab} onClick={()=>setTab(key)}>
    {key==='types'?(area==='cleaning'?'Tipos de limpeza':'Tipos'):catalogLabels[key]}</button>)}
  </nav>
  {error&&<p role="alert">{error}</p>}
  {error&&<button type="button" onClick={reload}>Tentar novamente</button>}
  {tab==='types'?children(data?.items||[],revision):<>
   <div className="hotel-work-toolbar"><label>Unidade<select value={unit||data?.unit||''} onChange={e=>{setData(null);onUnitChange(e.target.value);}}>
    <option value="">Selecione</option>{data?.units?.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
   </select></label></div>
   {data?.unit&&data.manageCatalog&&<CatalogList copyTier={data.copyTier} area={area} key={tab+data.unit} unit={data.unit} kind={tab}
    items={data.items} rooms={data.rooms} onChange={reload}/>}
  </>}
 </section>;
}
