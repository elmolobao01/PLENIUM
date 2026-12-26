const eligible=/^(GESTAO|HOTELARIA|RESTAURANTE|SAUDE|EDUCACAO|VAREJO|JURIDICO|IMOBILIARIO|SALAO|PET|PROFISSAO)_(CORE|ECO|INTEGRA)$/;
export const moduleCode=/^(RESERVAS_(CORE|ECO|INTEGRA)|WEBSITE_(BASIC|PRO))$/;
export function priced(items,active=[]){
 const base=[...items,...active].some(x=>eligible.test(x.code)&&x.standalone!==false);
 return items.map(x=>base&&moduleCode.test(x.code)?{...x,consortium:true,original:Number(x.monthly_price??x.price),price:49.9,monthly_price:49.9,annual_price:598.8}:x);
}
export function currentPlans(contracts,id,day){
 return contracts.filter(c=>c.client_id===id&&c.status==='active'&&c.start_date<=day&&(!c.end_date||c.end_date>=day))
 .flatMap(c=>c.nexus_contract_items||[]).map(i=>i.nexus_products).filter(Boolean)
}
