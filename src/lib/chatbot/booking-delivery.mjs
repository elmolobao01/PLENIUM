import {validLink} from '../direct-payment.mjs';
export function payload(job,templates){
 const {template:name,text}=job.item;
 const model=templates?.find(x=>x.name===name&&x.language==='pt_BR'&&x.status==='APPROVED'&&x.category==='UTILITY');
 const fields=[],date=v=>v.split('-').reverse().join('/'),money=v=>v==null?'Não informado':Number(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}).replace(/\s/g,' ');
 const data={entrada:date(job.arrival),saida:date(job.departure),total:money(job.amount),sinal:money(job.due),
 prazo:new Date(job.expires).toLocaleString('pt-BR',{timeZone:'America/Bahia',dateStyle:'short',timeStyle:'short'})+' (Brasília)',
 link:validLink(job.link)?job.link:'Consulte a página da pré-reserva'};
 const expected=text.replace(/\{([a-z]+)\}/g,(_,key)=>{
  if(!Object.hasOwn(data,key))throw Error('field');
  fields.push({type:'text',text:data[key]});return '{{'+fields.length+'}}';
 });
 if(model?.components?.length!==1||model.components[0].type!=='BODY'||model.components[0].text!==expected)throw Error('template');
 return {messaging_product:'whatsapp',to:job.contact,type:'template',template:{name,language:{code:'pt_BR'},...(fields.length?{components:[{type:'body',parameters:fields}]}:{})}};
}
export async function deliver(id,{rpc,ready,credentials,models,send}){
 const claim=(extra={})=>rpc('plenium_booking_claim',{jid:id,...extra});
 const job=await claim();
 if(!job)return 'skipped';
 const block=async reason=>{await claim({expected:job.version,block_reason:reason});return 'blocked'};
 if(!/^[0-9]{5,30}$/.test(job.channel)||!await ready(job))return block('channel');
 let token,body;
 try{token=await credentials(job)}catch{return block('credential')}
 try{body=payload(job,await models(job,token))}catch{return block('template')}
 const live=await claim({expected:job.version});
 if(!live)return 'skipped';
 let outcome='uncertain',mid=null,err='transport';
 try{
  const response=await send(job,token,body);
  const data=await response.json();
  if(response.ok&&typeof data?.messages?.[0]?.id==='string'&&data.messages[0].id){
   outcome='accepted';mid=data.messages[0].id;err=null;
  }else if(response.status>=400&&response.status<500&&data?.error){
   outcome='rejected';err='meta_'+(Number(data.error.code)||response.status);
  }
 }catch{}
 if(!await rpc('plenium_booking_finish',{jid:id,mid,err,outcome}))throw Error('finish');
 return outcome;
}
