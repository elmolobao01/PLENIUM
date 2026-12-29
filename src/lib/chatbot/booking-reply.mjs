import {events,render} from './notifications.mjs';

export function contactKey(input){
 const raw=String(input??'').trim();
 if(!/^\+?[\d ()-]+$/.test(raw))return '';
 const digits=raw.replace(/\D/g,'');
 if(!raw.startsWith('+')&&/^\d{10,11}$/.test(digits))return '55'+digits;
 return /^[1-9]\d{10,14}$/.test(digits)?digits:'';
}

export function findConversation(rows,phone){
 const key=contactKey(phone);
 if(!key)throw Error('Confira o WhatsApp do hóspede, incluindo o DDD.');
 const matches=rows.filter(t=>t.channel&&String(t.contact)===key);
 if(matches.length>1||rows.length>30)throw Error('A busca não identificou uma conversa única. Confira o canal em Meu Chatbot.');
 if(!matches.length)throw Error('Nenhuma conversa encontrada para este número. Peça ao hóspede que envie uma mensagem ao WhatsApp conectado.');
 return matches[0];
}

export function bookingReply(row,config,event,now=Date.now()){
 if(!config?.active||!config.notifications?.enabled)throw Error('Ative o chatbot e as notificações em Configurações → Chatbot.');
 const valid=['confirmed','expired','cancelled','rejected'].includes(row.state)?[row.state]:[];
 if(row.state==='pending'&&Date.parse(row.expires)>now){
  valid.push('received');
  if(Number(row.due)>0&&!row.reported&&(row.method==='pix'||(row.method==='card'&&row.link)))valid.push('payment');
 }
 if(!valid.includes(event))throw Error('A situação ou o prazo mudou. Atualize as pré-reservas.');
 const template=config.notifications.items?.[event];
 const label=events.find(([key])=>key===event)[1];
 if(!template?.enabled||!template.text?.trim())throw Error('Ative “'+label+'” em Notificações automáticas.');
 const date=v=>String(v).slice(0,10).split('-').reverse().join('/');
 const money=v=>v==null?'Não informado':Number(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
 const fields={entrada:date(row.arrival),saida:date(row.departure),total:money(row.amount),sinal:money(row.due),link:row.link||'Consulte a página da pré-reserva'};
 if(['received','payment'].includes(event))fields.prazo=new Date(row.expires).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'})+' (Brasília)';
 return {label,text:render(template.text,fields),fingerprint:JSON.stringify([row.id,row.state,row.person.name,contactKey(row.person.phone),row.arrival,row.departure,row.amount,row.due,row.method,row.expires,row.reported,!!row.link,event,template.text])};
}
