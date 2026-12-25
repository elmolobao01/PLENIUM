import {guestPolicy} from './hotel-stay-policy.mjs';
export const statuses={draft:'Rascunho',waiting:'Aguardando resposta',negotiating:'Em negociação',approved:'Aprovado',declined:'Recusado',expired:'Expirado',converted:'Convertido em reserva',cancelled:'Cancelado'};
export const actions={draft:['waiting','cancelled'],waiting:['negotiating','approved','declined','cancelled'],negotiating:['waiting','approved','declined','cancelled'],approved:['negotiating','cancelled']};
export const money=v=>v==null?'—':Number(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export const day=d=>d?.slice(0,10).split('-').reverse().join('/')||'—';
export const clock=(t,z)=>t?new Date(t).toLocaleString('pt-BR',{timeZone:z||'America/Bahia',dateStyle:'short',timeStyle:'short'}):'—';
export function status(row,now){return row.state!=='draft'&&actions[row.state]&&Date.parse(row.pendingUntil||row.expires)<=now?'expired':row.state}
export function summary(rows,now){
 const counts=Object.fromEntries(Object.keys(statuses).map(k=>[k,0]));
 let potential=0,booked=0,soon=0;
 for(const r of rows){
  const s=status(r,now);counts[s]++;
  if(s==='converted')booked+=Number(r.value);
  else if(actions[s]){potential+=Number(r.value);if(s!=='draft'&&Date.parse(r.pendingUntil||r.expires)-now<=48*3600000)soon++}
 }
 return {counts,potential,booked,soon,rate:rows.length?100*counts.converted/rows.length:0};
}
export function revise(s){
 const {name,guest,phone,email,arrival,departure,adults,children,payment,cancel,notes,contacts,valid}=s;
 return {name,guest:guest||'',phone,email,arrival,departure,adults,children,payment,cancel,notes,contacts,valid,
  options:s.options.map(o=>({room:o.input.room,early_at:o.input.early_at,late_at:o.input.late_at,schedule_reason:o.input.schedule_reason,daily_variant:o.variantId,service_items:o.input.service_items,terms:o.terms,manual:o.input.rate_override,nightly:o.input.nightly,reason:o.input.override_reason}))};
}
export const publicText=v=>String(v??'').replace(/(?:id:|row:)?[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi,'').replace(/Responsável sem nome cadastrado/g,'Autoria histórica indisponível').trim();
export function depositInfo(doc,amount){
 const value=Number(doc.depositAmount),total=Math.round(Number(amount)*100);
 if(!['percent','fixed'].includes(doc.deposit)||!(value>0)||!Number.isFinite(total))return null;
 const cents=doc.deposit==='percent'?Math.round(total*Math.round(value*100)/10000):Math.round(value*100);
 return {amount:cents/100,balance:(total-cents)/100,percent:doc.deposit==='percent'?value:total?100*cents/total:null};
}
const join=(...v)=>v.filter(Boolean).join(' · ');
export function lines(doc){
 const rows=[],add=(key,value)=>rows.push([publicText(key),publicText(value)||'—']);
 const voucher=!doc.snapshot,d=doc.snapshot||doc,brand=d.brand||{};
 if(voucher&&!['reserved','occupied'].includes(d.status))throw Error('Reserva inválida.');
 if(voucher){add('Reserva',d.bookingCode);add('Voucher',d.code)}
 else add('Orçamento',(doc.code||'Orçamento')+' · versão '+doc.rev);
 add('Estabelecimento',brand.name);
 add('Contato e endereço',d.contacts||join(brand.address,brand.phone,brand.email));
 add(voucher?'Hóspede':'Cliente',d.name);
 add('Hospedagem',day(d.arrival)+' a '+day(d.departure));
 const nights=(Date.parse(d.departure)-Date.parse(d.arrival))/86400000;
 if(nights>0)add('Diárias',nights);
 if(!voucher){
  if(doc.pendingUntil)add('Pré-reserva não confirmada','Prazo de pagamento · '+clock(doc.pendingUntil,d.zone));
  if(d.issued)add('Emissão',clock(d.issued,d.zone));add('Válido até',doc.state==='draft'?'Rascunho sem validade comercial':clock(doc.expires,d.zone));add('Situação',statuses[status(doc,Date.now())]);
  add('Ocupantes',d.adults+' adulto(s) · '+d.children+' criança(s)');
  add('Responsável',d.author);if(!d.options?.some(o=>o.quote?.lodging_policy)&&(d.checkin||d.checkout))add('Horários',join(d.checkin&&'Entrada '+d.checkin,d.checkout&&'Saída '+d.checkout));
 }else{
  if(d.adults)add('Ocupantes',d.adults+' adulto(s) · '+(d.children??0)+' criança(s)');
  add('Situação',d.status==='occupied'?'Em hospedagem':'Reservada');
  add('Entrada e saída',(d.entry?clock(d.entry,d.zone):d.policy?.checkin||'—')+' · '+(d.exit?clock(d.exit,d.zone):d.policy?.checkout||'—'));
 }
 for(const [i,o] of (voucher?[d]:d.options).entries()){
  const r=o.room,q=o.quote||o;
  add(voucher?'Acomodação':'Alternativa '+(i+1)+(doc.approved===i?' · aprovada':''),join(r.name,r.type,r.category,r.occupancy,o.variant||q.nights?.[0]?.daily_name,q.package_name));
  const policy=voucher?d.policy:q.lodging_policy;
  if(policy?.checkin)add('Condições da hospedagem',guestPolicy({...policy,checkin:o.input?.early_at||policy.checkin,checkout:o.input?.late_at||policy.checkout},!voucher));
  if(q.nights?.length)rows.push(['Data','Tarifa e período','Base','Ajustes','Diária']);
  for(const n of q.nights||[]){
   const adjustments=join(...(n.rules||[]).map(x=>join(x.name||x.config?.type,money(x.amount))),n.package_adjustment&&'Pacote '+money(n.package_adjustment));
   rows.push([day(n.date),publicText(join(n.tariff_name||n.daily_name,n.period_name))||'—',money(n.base??n.amount),publicText(adjustments)||'—',money(n.amount)]);
  }
  const nights=q.nights||[],included=new Map();
  for(const n of nights){
   for(const x of [...(n.services||[]),...(n.package_services||[])]){
    if(!x?.name)continue;
    const days=included.get(x.name)||new Set();days.add(n);included.set(x.name,days);
   }
  }
  for(const [name,days] of included)add('Incluídos',name+(days.size===nights.length?'':' · '+[...days].map(n=>day(n.date)).join(', ')));
  for(const l of q.service_lines||[])add(l.name,join('Quantidade '+(l.charged_quantity??l.quantity),money(l.total)));
  if(o.terms)add('Condições',o.terms);
  if(o.input?.rate_override){add('Hospedagem de referência',money(o.base));add('Diária autorizada',money(o.input.nightly));const diff=Number(q.total)-Number(o.base);if(diff)add(diff<0?'Desconto autorizado':'Acréscimo autorizado',money(Math.abs(diff)));}
  if(q.package_charge)add('Pacote',join(money(q.package_charge.total),'Desconto '+money(q.package_charge.discount),'Acréscimo '+money(q.package_charge.surcharge)));
  const signal=depositInfo(d,voucher?d.offerTotal??o.amount:o.amount);
  if(signal){
   add('Sinal previsto',join(signal.percent!=null?signal.percent.toLocaleString('pt-BR',{maximumFractionDigits:2})+'%':null,money(signal.amount)));
   if(!voucher&&signal.balance>=0)add('Saldo após sinal previsto',money(signal.balance));
   if(voucher)add('Sinal recebido',d.advancePaid!=null?money(d.advancePaid):'O sinal previsto não comprova recebimento. Consulte os pagamentos confirmados abaixo.');
  }
  add(voucher?'Hospedagem contratada':'Total da alternativa',money(o.amount));
 }
 if(voucher){
  for(const x of d.payments||[])add(x.kind==='reverse'?'Estorno':'Pagamento',join(day(x.date),money(x.amount)));
  add('Total da conta',money(d.total));add('Pagamentos líquidos',money(d.paid));add('Saldo pendente',money(d.balance));
  if(+d.credit)add('Crédito',money(d.credit));add('Posição em',clock(d.now,d.zone));
 }
 add('Pagamento',d.payment||'Consultar o estabelecimento');
 add('Cancelamento',d.cancel||d.policy?.cancellation_policy||'Consultar o estabelecimento');
 if(d.notes)add('Observações',d.notes);
 add('Importante',voucher?'Voucher de hospedagem. Não substitui documento fiscal ou comprovante de pagamento.':'Este orçamento não confirma reserva nem bloqueia acomodação. Disponibilidade sujeita à confirmação.');
 return rows;
}

export function group(row,now){
 const s=status(row,now);
 return s==='expired'?'Vencidos':actions[s]?'Ativos':'Encerrados';
}
export const localDate=(t,zone)=>new Intl.DateTimeFormat('sv-SE',{timeZone:zone}).format(new Date(t));
export function central(items,now,{tab='Ativos',query='',filter='',sort='updated',pin}={}){
 const counts={Ativos:0,Vencidos:0,Encerrados:0,Todos:items.length};
 const fold=s=>String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const term=fold(query.trim()),digits=term.replace(/\D/g,'');
 const rows=items.filter(r=>{
  const k=group(r,now);counts[k]++;
  return (tab==='Todos'||k===tab)&&(!filter||status(r,now)===filter)&&
   ([r.code,r.name,r.email,r.phone,r.bookingCode,r.reservation].some(v=>fold(v).includes(term))||
    (!!digits&&/^[+()\d .-]+$/.test(term)&&String(r.phone||'').replace(/\D/g,'').includes(digits)));
 });
 const time=r=>Date.parse(sort==='expires'&&r.pendingUntil||r[sort])||(sort==='expires'?Infinity:0);
 rows.sort((a,b)=>pin&&a.number===pin?-1:pin&&b.number===pin?1:(sort==='expires'?1:-1)*(time(a)-time(b)));
 return {rows,counts};
}
