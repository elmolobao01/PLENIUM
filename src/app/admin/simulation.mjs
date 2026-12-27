import {menuReply,recommendedMenu} from '../../lib/chatbot/service-menu.mjs';
import {basicReply} from '../api/portal/chatbot/basic-engine.js';
import {defaults,render} from '../../lib/chatbot/notifications.mjs';
export const sectors={HOTELARIA:'Hotelaria',RESERVAS:'Reservas',RESTAURANTE:'Restaurante',SAUDE:'Saúde',EDUCACAO:'Educação',JURIDICO:'Jurídico',IMOBILIARIO:'Imobiliário',VAREJO:'Varejo',PET:'Pet',PROFISSAO:'Profissão',ECOMMERCE:'E-commerce',FINANCEIRO:'Financeiro'};
export const transitions={start:['received'],received:['payment','confirmed','expired','rejected','cancelled'],payment:['confirmed','expired','rejected','cancelled'],confirmed:['checkin','checkout'],checkin:['checkout']};
export function create(segment='HOTELARIA',limit=1000){
 return {segment,limit,balance:limit,connected:false,paused:false,history:[],stage:'start',seq:1,items:defaults().items,enabled:true};
}
export function tick(s,a){
 const note=(text,patch={})=>({...s,...patch,history:[...s.history,{type:'Sistema',text}].slice(-100)});
 if(a.type==='connect')return note(s.connected?'Canal desconectado.':'Conexão de teste ativa.',{connected:!s.connected});
 if(a.type==='resume')return note('Atendimento automático retomado.',{paused:false});
 if(a.type==='new')return note('Nova solicitação fictícia.',{stage:'start',seq:s.seq+1});
 if(a.type==='toggle')return a.key?{...s,items:{...s.items,[a.key]:{...s.items[a.key],enabled:!s.items[a.key].enabled}}}:{...s,enabled:!s.enabled};
 if(!s.connected)return note('Conecte o canal simulado primeiro.');
 const send=(type,text,patch={})=>({...s,...patch,balance:s.balance-1,history:[...s.history,{type,text}].slice(-100)});
 if(a.type==='event'){
  if(!['HOTELARIA','RESERVAS'].includes(s.segment)||!transitions[s.stage]?.includes(a.key))return note('Evento repetido ou fora de sequência.');
  const patch={stage:a.key};
  const item=s.items[a.key];
  if(!s.enabled||!item.enabled)return note('Aviso desativado. Evento registrado sem consumo.',patch);
  if(!s.balance)return note('Saldo esgotado. Evento registrado sem envio.',patch);
  return send('Reserva #'+s.seq,render(item.text,{entrada:'12/03/2027',saida:'14/03/2027',prazo:'10/03/2027 às 16h'}),patch);
 }
 if(a.type!=='input'||!a.text?.trim())return s;
 const text=a.text.trim().slice(0,500);
 s={...s,history:[...s.history,{type:'Cliente',text}]};
 if(s.paused)return note('Robô pausado para atendimento humano.');
 if(!s.balance)return note('Saldo esgotado. Nenhuma resposta gerada.');
 const config={active:true,welcome_message:'Olá! Você está em '+sectors[s.segment]+' — empresa de teste.',service_menu:recommendedMenu(s.segment)};
 const reply=menuReply(config,text)||basicReply(config,text);
 const paused=reply.type==='human_requested';
 return send('Assistente',paused?'Encaminhamento simulado · '+(reply.subject||'Atendente'):reply.reply,{paused});
}
