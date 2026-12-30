export const events = [
 ['received','Pré-reserva recebida','Recebemos sua pré-reserva de {entrada} a {saida}. A hospedagem só estará garantida após a confirmação do estabelecimento.'],
 ['payment','Pagamento pendente','Consulte as instruções de pagamento na página da pré-reserva. Pague até {prazo}. Se já pagou, aguarde a conferência e não pague novamente.'],
 ['confirmed','Reserva confirmada','Sua reserva de {entrada} a {saida} está confirmada. Esperamos você!'],
 ['expired','Pré-reserva expirada','O prazo da pré-reserva terminou sem confirmação. Se você pagou, entre em contato para conferir o recebimento.'],
 ['rejected','Pré-reserva recusada','Não foi possível confirmar sua hospedagem. Se houve pagamento, entre em contato com a recepção para conferir os valores.'],
 ['cancelled','Pré-reserva cancelada','Sua pré-reserva foi cancelada. Se você pagou, fale com a equipe para acompanhar o reembolso.'],
 ['checkin','Lembrete de check-in','Sua chegada está prevista para {entrada}. Até breve!',false],
 ['checkout','Agradecimento após check-out','Agradecemos sua estadia. Esperamos receber você novamente!',false],
 ['reminder','Prazo próximo','O prazo da sua pré-reserva termina em {prazo}. Se já pagou, fale com a recepção e não pague novamente.',false],
 ['proof','Pagamento informado','Recebemos seu aviso de pagamento. Aguarde a conferência da equipe.',false],
 ['paid','Pagamento conferido','O recebimento de {sinal} foi confirmado para a hospedagem de {entrada} a {saida}.',false],
 ['changed','Datas alteradas','Sua reserva foi atualizada. Entrada em {entrada} e saída em {saida}.',false],
 ['cancel_stay','Reserva cancelada','Sua reserva de {entrada} a {saida} foi cancelada. Consulte a equipe sobre o acerto financeiro.',false],
 ['late','Check-in pendente','Sua chegada estava prevista para {entrada}. Pode nos informar sua previsão de chegada?',false],
 ['arrival','Check-in realizado','Boas-vindas! Seu check-in foi registrado. Fale com a recepção se precisar de ajuda.',false],
 ['departure','Véspera do check-out','Sua saída está prevista para {saida}. Fale com a recepção para conferir a conta.',false],
 ['review','Pós-hospedagem','Como foi sua hospedagem de {entrada} a {saida}? Agradecemos sua avaliação.',false],
 ['pre_invite','Convite ao pré-check-in','Olá, {hospede}. Antecipe os dados da sua chegada em {entrada} pelo link {precheckin} e confirme a entrada na recepção.',false],
 ['pre_remind','Lembrete de pré-check-in','Seu pré-check-in para {entrada} está pendente. Acesse {precheckin} antes da chegada.',false],
 ['pre_received','Pré-check-in recebido','Recebemos os dados da reserva {reserva}. A recepção confirmará seu check-in presencialmente.',false]
];
export const timingDefaults={pre_invite:1440,pre_remind:180,checkin:840,departure:360,review:1440};
export const timeUnits={minutes:1,hours:60,days:1440};
export function displayUnit(minutes,preferred){
 if(Object.hasOwn(timeUnits,preferred))return preferred;
 return minutes%1440===0?'days':minutes%60===0?'hours':'minutes';
}
export function parseTime(raw,unit,max=10080){
 const n=Number(raw)*timeUnits[unit];
 if(!String(raw).trim()||!Number.isFinite(n)||n<1||n>max||Math.abs(n-Math.round(n))>1e-7)throw Error('Informe um intervalo válido de 1 a '+max+' minutos, sem frações de minuto.');
 return Math.round(n);
}
export function formatTime(minutes,unit){
 const u=displayUnit(minutes,unit),n=minutes/timeUnits[u];
 return new Intl.NumberFormat('pt-BR',{maximumFractionDigits:8}).format(n)+' '+({minutes:n===1?'minuto':'minutos',hours:n===1?'hora':'horas',days:n===1?'dia':'dias'}[u]);
}
export function defaults(){
 return {enabled:false,live:false,lead:15,delay:60,items:Object.fromEntries(events.map(([key,,text,enabled=true])=>[key,{text,enabled}]))};
}
export function validate(input){
 if(typeof input?.enabled!=='boolean')throw Error('Escolha se deseja ativar as notificações.');
 const out=defaults();
 out.enabled=input.enabled;
 out.live=input.live===true;
 for(const field of ['lead','delay']){
  const n=input[field]??out[field];
  if(!Number.isInteger(n)||n<1||n>1440)throw Error('Escolha um intervalo de 1 a 1440 minutos.');
  out[field]=n;
 }
 for(const [key,title] of events){
  const item=input.items?.[key]??out.items[key];
  const text=typeof item?.text==='string'?item.text.trim():'';
  if(!text||text.length>900||typeof item.enabled!=='boolean')throw Error('Confira o texto de “'+title+'”. Use de 1 a 900 caracteres.');
  if(/[{}]/.test(text.replace(/\{(entrada|saida|prazo|total|sinal|link|hospede|hotel|reserva|chegada|partida|precheckin)\}/g,'')))throw Error('Confira os campos entre chaves em “'+title+'”.');
  if(text.includes('{precheckin}')!==['pre_invite','pre_remind'].includes(key))throw Error('Use o link {precheckin} apenas no convite e no lembrete, obrigatório em ambos.');
  const template=String(item.template??'').trim();
  if(template&&!/^[a-z0-9_]{1,128}$/.test(template))throw Error('Confira o nome do modelo de '+title);
  if(out.enabled&&out.live&&item.enabled&&!template)throw Error('Informe o modelo aprovado de '+title+' ou desative o evento.');
  if((text.includes('{link}')||text.includes('{prazo}'))&&!['received','payment','reminder'].includes(key))throw Error('Prazo e link são exclusivos de pré-reservas.');
  const timing=timingDefaults[key];
  const minutes=item.minutes??timing;
  if(timing!==undefined&&(!Number.isInteger(minutes)||minutes<1||minutes>10080))throw Error("Informe um intervalo de 1 a 10080 minutos em "+title);
  out.items[key]={enabled:item.enabled,text,template,...(timing!==undefined?{minutes,timeUnit:displayUnit(minutes,item.timeUnit)}:{})};
 }
 if(out.items.pre_remind.enabled&&out.items.pre_invite.enabled&&out.items.pre_remind.minutes>=out.items.pre_invite.minutes)throw Error('O convite deve anteceder o lembrete.');
 return out;
}
export function render(text,data){
 return text.replace(/\{(entrada|saida|prazo|total|sinal|link|hospede|hotel|reserva|chegada|partida|precheckin)\}/g,(_,k)=>data[k]??'—');
}
