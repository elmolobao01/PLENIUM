export function billingContext(rows,client,date){
 const matches=rows.filter(c=>client&&String(c.client_id)===String(client)&&['active','ended','suspended'].includes(c.status)&&c.start_date<=date&&!c.billing_exempt)
 .sort((a,b)=>a.start_date.localeCompare(b.start_date)||String(a.created_at||'').localeCompare(String(b.created_at||''))||String(a.id).localeCompare(String(b.id)));
 const first=matches[0],day=Number(first?.payment_due_day);
 const active=rows.filter(c=>client&&String(c.client_id)===String(client)&&c.status==='active'&&c.start_date<=date&&(!c.end_date||c.end_date>=date));
 return {active,first,days:Number.isInteger(day)&&day>=1&&day<=28?[day]:[]};
}
export function resolveDay(days,input){
 const day=Number(input);
 if(days.length===1&&!input)return days[0];
 if(!days.length&&!input)return null;
 if(!Number.isInteger(day)||day<1||day>28||days.length&&!days.includes(day))throw Error('Confira o vencimento do primeiro contrato.');
 return day;
}
