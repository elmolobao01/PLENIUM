import {portfolio,norm,requestedFeatures,managementQuery} from '../commercial/portfolio.js';
export const aliases={RESERVAS:/\b(?:plenium reservas|^reservas online|^reservas on line)\b/,HOTELARIA:/\b(hotelaria|hotel|hoteis|pousada|pousadas|hostel)\b/,SAUDE:/\b(saude|clinica|clinicas|consultorio)\b/,RESTAURANTE:/\b(restaurante|restaurantes|pizzaria|hamburgueria|lanchonete)\b/,DELIVERY:/\b(delivery|entregas)\b/,EDUCACAO:/\b(educacao|escola|escolas|creche)\b/,JURIDICO:/\b(juridico|advocacia|advogado)\b/,IMOBILIARIO:/\b(imobiliario|imobiliaria|corretor)\b/,VAREJO:/\b(varejo|loja fisica)\b/,PET:/\b(pet|petshop|pet shop)\b/,PROFISSAO:/\b(profissao|autonomo|autonoma)\b/,ECOMMERCE:/\b(e commerce|ecommerce|loja virtual)\b/,IA:/\b(ia|inteligencia artificial|inteligencia e ia)\b/,WEBSITE:/\b(website|site|sites)\b/,CHATBOT:/\b(chatbot|chat bot|chat boot)\b/,GESTAO:/\b(gestao administrativa|gestao empresarial|plenium gestao|gestao)\b/};
export const isPortalEntry=q=>/^(?:ola )?(?:vim pelo site (?:da )?plenium|conheci (?:o |a )?plenium pelo site)\b/.test(q);
const terms={unidades:'unidades?|filiais?|estabelecimentos?',quartos:'quartos?|uhs?|acomodacao|acomodacoes|apartamentos?|suites?',usuarios:'usuarios?|utilizadores?|acessos?',profissionais:'profissionais?',alunos:'alunos?',contratos:'contratos?',pdvs:'pdvs?',pets:'pets?',mensagens:'mensagens?'};
export function profileTurn(message,previous={}) {
 const q=norm(message).replace(/\b(um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|quinze|dezesseis|dezessete|dezoito|dezenove|vinte|trinta|quarenta|cinquenta|cem|duzentos|duzentas)\b/g,w=>({um:1,uma:1,dois:2,duas:2,tres:3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9,dez:10,onze:11,doze:12,treze:13,quatorze:14,quinze:15,dezesseis:16,dezessete:17,dezoito:18,dezenove:19,vinte:20,trinta:30,quarenta:40,cinquenta:50,cem:100,duzentos:200,duzentas:200 }[w])).replace(/\b(20|30|40|50|100|200) e ([1-9])\b/g,(_,a,b)=>String(+a + +b));
 if(message.startsWith('pl:')||isPortalEntry(q)||/\b(proposta|remover|trocar|substituir|excluir|retirar)\b/.test(q))return null;
 if(/\b(suporte|cancelar|reclamacao|atendente|humano|problema)\b/.test(q))return null;
 const detected=portfolio.filter(p=>aliases[p.id]?.test(q));
 const sectors=detected.filter(p=>!['GESTAO','CHATBOT','IA','WEBSITE'].includes(p.id));
 if(!sectors.length&&/\b(quartos?|acomodacoes|acomodacao|uhs?)\b/.test(q))sectors.push(portfolio.find(p=>p.id==='HOTELARIA'));
 const candidates=sectors.length?sectors:detected.filter(p=>p.id!=='GESTAO'&&(!previous.family||p.id===previous.family));
 const p=candidates.length===1?candidates[0]:candidates.length===0?portfolio.find(p=>p.id===previous.family):null;
 if(!p)return null;
 const quantities={...(previous.family===p.id?previous.quantities:{})};let found=false;
 if(previous.family===p.id&&/^(?:agora |na verdade )?(?:tenho |sao )?\d+ (?:usuarios?|acomodacoes|quartos?)$/.test(q))found=true;
 const keys=Object.keys(p.limits);
 for(const k of keys){
  const term=k==='unidades'?terms[k]+'|pousadas?|hoteis|hotel|lojas?|clinicas?|escolas?':k==='usuarios'?terms[k]+'|funcionarios? que (?:utilizarao|usarao) o sistema':terms[k];
  const matches=[...q.matchAll(new RegExp('\\b([0-9]{1,7}) (?:'+term+')\\b','g'))];
  const m=matches.at(-1)||q.match(new RegExp('\\b(?:'+term+') (?:agora |sao |para |passaram para )?([0-9]{1,7})(?:$| e | agora)'));
  if(m&&Number(m[1])>0){quantities[k]=Number(m[1]);found=true;}
 }
 const missing=keys.filter(k=>!quantities[k]);
 if(previous.family===p.id&&missing.length===1&&/^[1-9]\d{0,6}$/.test(q)){quantities[missing[0]]=Number(q);found=true;}
 if(p.id==='HOTELARIA'&&quantities.quartos&&!quantities.unidades&&!/\b(unidades|pousadas|hoteis|filiais)\b/.test(q))quantities.unidades=1;
 const requested=requestedFeatures(p,q.replace(/pre check ?in(?: digital| online)?/g,'pre check in digital'));
 if(previous.family===p.id&&requested.length)found=true;
 if(candidates.length===1&&/\b(recomendam|recomenda|indicam|ofertas|preciso de um sistema|tenho 1)\b/.test(q))found=true;
 if(!found&&!(candidates.length===1&&/\b(tenho|preciso|busco|gostaria|sistema|solucao)\b/.test(q)&&!/\b(nao|sem|suporte|cancelar|problema|atendente|humano|preco|valor|planos|plano|adicionar|contratar)\b/.test(q)))return null;
 const negative=/\b(sem|nao)\b/.test(q);
 const features=negative?[]:requested;
 const needs=[...new Set([...(previous.family===p.id?(previous.needs||[]).filter(n=>!negative||!requested.includes(n)):[]),...features])];
 const extras=new Set();
 if(!/\b(sem|nao)\b/.test(q)){if(p.id!=='CHATBOT'&&/\b(chatbot|whatsapp)\b/.test(q)){extras.delete('CHATBOT_BASIC');extras.delete('CHATBOT_AI');extras.add(/\b(standard|com ia|inteligencia artificial)\b/.test(q)?'CHATBOT_AI':'CHATBOT_BASIC');}if(p.id!=='WEBSITE'&&/\b(website|site)\b/.test(q))extras.add('WEBSITE_BASIC');if(/\b(gestao administrativa|fluxo de caixa)\b/.test(managementQuery(p,q)))extras.add('GESTAO_CORE');}
 return {family:p.id,quantities,needs,extras:[...extras]};
}
export const profileTerms=terms;
