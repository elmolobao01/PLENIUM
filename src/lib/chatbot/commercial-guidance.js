import {portfolio,offers,money} from '../commercial/portfolio.js';

const labels={unidades:'estabelecimentos',quartos:'acomodações',usuarios:'pessoas que usarão o sistema',profissionais:'profissionais',alunos:'alunos',contratos:'contratos',pdvs:'pontos de venda',pets:'pets',mensagens:'mensagens'};
export const asksOffers=q=>/^(pl offers|consultar ofertas|ver ofertas|ofertas|quais (?:sao )?as ofertas|qual plano (?:voces )?recomendam)$/.test(q);
export const businessNeed=q=>/\b(fluxo de caixa empresarial|gestao empresarial|contas a pagar|contas a receber|tesouraria|conciliacao bancaria)\b/.test(q)||(/\bdespesas\b/.test(q)&&/\bfornecedores\b/.test(q));
export const businessNote='O PLENIUM Gestão é o produto empresarial previsto para contas a pagar, despesas, fornecedores e fluxo de caixa empresarial. Esses controles estão em planejamento, sem oferta de implantação imediata. O caixa operacional da Hotelaria é separado.';
export function rememberedProfile(state){
 const known=state.profile||{};
 if(portfolio.some(p=>p.id===known.family))return known;
 const selected=state.codes.map(c=>offers.find(o=>o.code===c)).filter(Boolean);
 const sectors=selected.filter(o=>!['GESTAO','CHATBOT','WEBSITE','IA'].includes(o.family));
 const single=sectors.length===1?sectors[0]:selected.length===1?selected[0]:null;
 return single?{family:single.family}:null;
}
export function guidance(profile,live,showAll=false){
 const p=portfolio.find(x=>x.id===profile?.family);
 if(!p)return {reply:'Qual é o segmento do seu negócio? Se preferir, já informe o porte e os recursos que procura.'};
 if(p.id==='GESTAO')return {reply:businessNote};
 const qty=profile.quantities||{},keys=Object.keys(p.limits);
 const known=keys.filter(k=>Number.isSafeInteger(Number(qty[k]))&&Number(qty[k])>0);
 const missing=keys.filter(k=>!known.includes(k));
 const features=p.features.flat();
 const needs=Array.isArray(profile.needs)?profile.needs:[];
 const available=needs.filter(n=>features.includes(n));
 const pending=needs.filter(n=>!features.includes(n));
 const lines=[];
 for(const [tier,list] of Object.entries(p.planned||{})){
  const matches=list.filter(n=>pending.includes(n));
  if(matches.length)lines.push('Em planejamento para '+(tier==='ECO'?'ECO e INTEGRA':tier)+', sem disponibilidade imediata — '+matches.slice(0,3).join(', ' )+'.');
 }
 if(pending.some(n=>!Object.values(p.planned||{}).flat().includes(n)))lines.push('Há requisitos anteriores sem disponibilidade confirmada. A indicação considera somente os recursos atuais.');
 if(known.length)lines.push('Perfil informado — '+known.map(k=>qty[k]+' '+(k==='unidades'&&+qty[k]===1?'estabelecimento':labels[k]||k)).join(', ')+'.');
 const matches=live.filter(o=>o.family===p.id&&o.standalone&&Number.isFinite(o.price)&&known.every(k=>p.limits[k][o.index]==null||qty[k]<=p.limits[k][o.index])&&available.every(n=>p.features.slice(0,o.index+1).flat().includes(n)));
 const options=matches.filter(o=>known.every(k=>p.limits[k][o.index]!=null));
 const uncertain=!options.length&&matches.length>0;
 const offer=options[0]||matches[0];
 if(offer){
  lines.push((missing.length||uncertain?'Opção preliminar':pending.length?'Alternativa disponível':'Recomendação')+' — *'+offer.name+'* · '+money(offer.price)+'/mês.');
  const limits=keys.map(k=>{const v=p.limits[k][offer.index];return (k==='usuarios'?'usuários':labels[k]||k)+' '+(v==null?'a confirmar':v===Infinity?'sem limite':v)});
  if(limits.length)lines.push('Limites — '+limits.join(', ')+'.');
  if(uncertain)lines.push('A equipe comercial precisa validar o limite sem definição.');
  if(p.id==='HOTELARIA'){
   lines.push('Reservas, mapas, check-in na recepção, check-out, conta da hospedagem e caixa. Em Fluxo do período, consulte recebimentos, estornos e valor líquido por forma de pagamento.');
   if(offer.index>0)lines.push('A capacidade contratada inclui os recursos do CORE e a duplicação individual de cadastros. O painel dedicado de fluxo de caixa operacional ainda está planejado.');
   if(offer.index===2)lines.push('O INTEGRA permite lote, modelos compartilhados, numeração automática e replicação tarifária entre unidades.');
  }else lines.push([...new Set([...available,...p.features.slice(0,offer.index+1).flat()])].slice(0,5).join(' · '));
  if(showAll)for(const other of options.slice(1)){
   const caps=keys.map(k=>[labels[k]||k,p.limits[k][other.index]===Infinity?'sem limite':p.limits[k][other.index]??'a confirmar'].join(' '));
   const line=[other.name,money(other.price)+'/mês',...caps,...p.features[other.index].slice(0,3)].join(' · ');
   if(lines.join('\n\n').length+line.length<890)lines.push(line);
  }
 }else lines.push('Não encontrei uma oferta ativa com limites confirmados para esses dados. Posso encaminhar uma avaliação personalizada à equipe comercial.');
 if(missing.length&&offer)lines.push('Para confirmar o plano, informe apenas a quantidade de '+missing.map(k=>labels[k]||k).join(' e ')+'.');
 return {reply:lines.join('\n\n'),offer:uncertain||missing.length||pending.length?null:offer};
}
