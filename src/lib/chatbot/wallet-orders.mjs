export const packs=[{n:500,c:2990},{n:1000,c:4990},{n:2000,c:8990}];
export const plans={CHATBOT_BASIC:"Básico",CHATBOT_AI:"Standard"};
export function usage(w,day=new Date().toISOString().slice(0,10)){
 if(!w||!Object.hasOwn(plans,w.plan_code)||![w.monthly_allowance,w.included_remaining,w.prepaid_remaining].every(n=>Number.isInteger(n)&&n>=0)||!w.monthly_allowance||w.included_remaining>w.monthly_allowance)return null;
 const used=w.monthly_allowance-w.included_remaining,ratio=used/w.monthly_allowance;
 return {...w,used,percent:Math.floor(100*ratio),total:w.included_remaining+w.prepaid_remaining,
 active:w.cycle_start<=day&&day<w.cycle_end,
 warning:!w.included_remaining?(w.prepaid_remaining?"Franquia esgotada. As próximas respostas usarão os créditos adicionais.":"Saldo esgotado. Solicite uma recarga para retomar as respostas automáticas."):ratio>=.8?"Restam 20% ou menos da franquia deste ciclo.":""};
}
export function parameters(body,user,org,root){
 const {id,action,quantity,reason,credit}=body||{};
 if(typeof id!=="string"||!/^([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/i.test(id))return null;
 if(root?!["complete","reject","schedule","close"].includes(action):action!=="request"||![0,...packs.map(x=>x.n)].includes(quantity))return null;
 if(action==="reject"&&(typeof reason!=="string"||reason.trim().length<3||reason.length>240))return null;
 if(credit!=null&&(!Number.isSafeInteger(credit)||credit<0||credit>2147483647))return null;
 return {p_id:id,p_actor:user,p_org:root?null:org,p_action:action,p_quantity:root?null:quantity,p_reason:action==="reject"?reason.trim():null,p_credit:root&&action==="complete"?credit??null:null};
}
