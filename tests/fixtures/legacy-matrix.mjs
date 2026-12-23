const norm=v=>String(v??'').normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase();
export const priced=x=>x!=null&&String(x).trim()!==''&&Number.isFinite(Number(x))&&Number(x)>=0;
export function matching(settings,plan,mode,cat,occ){
 const same=(c,k,r)=>c[k+'_id']?c[k+'_id']===r.id:norm(c[k])===norm(r.name);
 return settings.filter(x=>x.kind==='price'&&x.plan_id===plan&&x.config?.modality_id===mode&&same(x.config,'category',cat)&&same(x.config,'occupancy',occ));
}
export function buildCells(rows){
 const selected=rows.filter(x=>x.selected);
 if(!selected.length||selected.length>100)throw Error('Selecione de 1 a 100 valores.');
 const keys=new Set();
 return selected.map(({source,dest,category,occupancy,value,replace,conflict})=>{
  const key=category+':'+occupancy;
  if(conflict||keys.has(key)||!source?.active||!priced(source.config.value))throw Error('Confira as células em conflito.');
  keys.add(key);
  if(!priced(value)||!/^\d{1,8}(\.\d{1,2})?$/.test(String(value)))throw Error('Informe o novo valor com até duas casas decimais.');
  if(dest&&(!replace||!dest.active||!priced(dest.config.value)))throw Error('Confirme a substituição do valor existente.');
  return {source:source.id,original:source.config.value,category,occupancy,value:String(value),record_id:dest?.id,previous_value:dest?.config.value,replace:!!dest};
 });
}
