// Explicit commercial codes; never infer a license from the organization segment.
const families = {RESERVAS:'Reservas',GESTAO:'Gestão',HOTELARIA:'Hotelaria',RESTAURANTE:'Restaurante',SAUDE:'Saúde',EDUCACAO:'Educação',VAREJO:'Varejo',JURIDICO:'Jurídico',IMOBILIARIO:'Imobiliário',SALAO:'Salão',PET:'Pet',PROFISSAO:'Profissão',DELIVERY:'Delivery',ECOMMERCE:'E-commerce',IA:'Inteligência & IA'};
export function operationalLicenses(products) {
 const result = new Map();
 for (const p of products || []) {
  const match = /^([A-Z]+)_(?:(AGREGADO)_)?(CORE|ECO|INTEGRA)$/.exec((p.code || '').replace(/^(RESERVAS_(?:CORE|ECO|INTEGRA))_CONS$/,'$1'));
  if (!match || !Object.hasOwn(families,match[1])) continue;
  const [,family,addon,plan] = match;
  if (addon && !['DELIVERY','ECOMMERCE','IA'].includes(family)) continue;
  const rank = ['CORE','ECO','INTEGRA'].indexOf(plan);
  const previous = result.get(family);
  if (!previous || rank > previous.rank) result.set(family,{family,name:families[family],plan,rank});
 }
 return [...result.values()].map(({rank,...p})=>p);
}
export function hasProduct(licenses,family) { return licenses.some(p=>p.family===family); }
