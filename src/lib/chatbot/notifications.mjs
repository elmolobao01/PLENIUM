export const events = [
 ['received','Pré-reserva recebida','Recebemos sua pré-reserva de {entrada} a {saida}. A hospedagem só estará garantida após a confirmação do estabelecimento.'],
 ['payment','Pagamento pendente','Consulte as instruções de pagamento na página da pré-reserva. Pague até {prazo}. Se já pagou, aguarde a conferência e não pague novamente.'],
 ['confirmed','Reserva confirmada','Sua reserva de {entrada} a {saida} está confirmada. Esperamos você!'],
 ['expired','Pré-reserva expirada','O prazo da pré-reserva terminou sem confirmação. Se você pagou, entre em contato para acompanhar o reembolso integral.'],
 ['rejected','Pré-reserva recusada','Não foi possível confirmar sua hospedagem. Se houve pagamento, o estabelecimento fará o reembolso integral.'],
 ['cancelled','Pré-reserva cancelada','Sua pré-reserva foi cancelada. Se você pagou, fale com a equipe para acompanhar o reembolso.'],
 ['checkin','Lembrete de check-in','Sua chegada está prevista para {entrada}. Até breve!',false],
 ['checkout','Agradecimento após check-out','Agradecemos sua estadia. Esperamos receber você novamente!',false]
];
export function defaults(){
 return {enabled:false,items:Object.fromEntries(events.map(([key,,text,enabled=true])=>[key,{text,enabled}]))};
}
export function validate(input){
 if(typeof input?.enabled!=='boolean')throw Error('Escolha se deseja ativar as notificações.');
 const out=defaults();
 out.enabled=input.enabled;
 for(const [key,title] of events){
  const item=input.items?.[key];
  const text=typeof item?.text==='string'?item.text.trim():'';
  if(!text||text.length>900||typeof item.enabled!=='boolean')throw Error('Confira o texto de “'+title+'”. Use de 1 a 900 caracteres.');
  if(/[{}]/.test(text.replace(key==='payment'?/\{(entrada|saida|prazo)\}/g:/\{(entrada|saida)\}/g,'')))throw Error('Confira os campos entre chaves em “'+title+'”.');
  out.items[key]={enabled:item.enabled,text};
 }
 return out;
}
export function render(text,data){
 return text.replace(/\{(entrada|saida|prazo)\}/g,(_,k)=>data[k]??'—');
}
