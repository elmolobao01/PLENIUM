import {pix,validLink} from '../../../../lib/direct-payment.mjs';
import {createHmac,createHash} from 'node:crypto';
const response=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const text=x=>typeof x==='string'?x.trim():'';
const messages={limit:'Muitas tentativas. Aguarde alguns minutos.',active:'Já existe uma seleção em andamento. Retome ou aguarde a expiração.',changed:'Disponibilidade ou condições alteradas. Consulte novamente.',missing:'Solicitação não encontrada.',closed:'Página indisponível.'};
function guest(input){
 const passport=text(input?.passport).toUpperCase();
 const name=text(input?.name),email=text(input?.email),phone=text(input?.phone).replace(/\D/g,''),cpf=text(input?.cpf).replace(/\D/g,'');
 if(!/^\S+\s+\S/.test(name)||name.length>140||!/^\S+@[^@\s]+\.\S+$/.test(email)||email.length>254||!/^\d{10,15}$/.test(phone)|| (passport?!!cpf||!/^[A-Z0-9-]{5,25}$/.test(passport):!/^\d{11}$/.test(cpf)||/^(\d)\1+$/.test(cpf)||[9,10].some(n=>{let sum=0;for(let i=0;i<n;i++)sum+=Number(cpf[i])*(n+1-i);return ((sum*10)%11)%10!==Number(cpf[n])})))return null;
 return {name,email,phone,cpf,passport};
}
function summary(q){
 return {arrival:q.arrival,departure:q.departure,entry:q.planned_checkin_at,exit:q.planned_checkout_at,zone:q.lodging_policy?.timezone,
 adults:q.occupancy?.adults,children:q.occupancy?.children,total:q.grand_total??q.total,prep:q.preparation,discount:q.online_discount,
 nights:(q.nights||[]).map(n=>({date:n.date,amount:n.amount,base:n.base,rules:(n.rules||[]).map(i=>({name:i.name,amount:i.amount})),packageAdjustment:n.package_adjustment,tariff:n.tariff_name||n.daily_name,includes:[...(n.services||[]),...(n.package_services||[])].map(i=>i.name).filter(Boolean)})),
 extras:(q.service_lines||[]).map(l=>({name:l.name,qty:l.charged_quantity??l.quantity,total:l.total}))};
}
const terms=({name,contacts,cancel,payment,label,manualHold,auto,direct,card})=>({name,contacts,cancel,payment,label,manualHold,auto,direct,card});
export async function POST(request,{params}){
 const {slug}=await params,base=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const fail=(message='Confira os dados e consulte novamente.',code=400)=>response({message},code);
 if(!base||!key)return fail('Serviço indisponível.',503);
 if(!/^[a-z0-9][a-z0-9-]{2,62}$/.test(slug)||request.headers.get('origin')!==new URL(request.url).protocol+'//'+request.headers.get('host')||!request.headers.get('content-type')?.startsWith('application/json')||Number(request.headers.get('content-length'))>630000)return fail();
 const sign=x=>createHmac('sha256',process.env.ONLINE_SIGNING_KEY||key).update('online113/'+JSON.stringify(x)).digest('hex');
 const ip=request.headers.get('x-vercel-forwarded-for')||request.headers.get('x-real-ip')||'shared';
 const client=sign(['ip',ip]);
 try{
 const raw=await request.text();if(raw.length>630000)return fail();
 const b=JSON.parse(raw),op=b.op,d={op};
 if(!['open','calendar','search','hold','submit','report','status','cancel'].includes(op)||Object.keys(b).some(k=>!['op','search','ticket','token','accepted','ack','person','fraction','mode','proof','overview'].includes(k)))return fail();
 if(['calendar','search','hold'].includes(op)){
 const {arrival,departure,adults,children,category,extras=[]}=b.search;
 if(![arrival,departure].every(v=>/^\d{4}-\d\d-\d\d$/.test(v))||![adults,children].every(Number.isInteger)||!text(category)||!Array.isArray(extras)||extras.length>10||extras.some(i=>!/^[-a-f0-9]{36}$/.test(i.id)||!Number.isInteger(i.qty))||new Set(extras.map(i=>i.id)).size!==extras.length)return fail();
 d.search={arrival,departure,adults,children,category,extras:extras.map(({id,qty})=>({id,qty}))};
 }
 if(['hold','submit','report','cancel','status'].includes(op)){
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(b.token))return fail();
 d.secret=createHash('sha256').update('online113/'+slug+'/'+b.token).digest('hex');
 }
 const ticket=(id,expiry)=>sign(['quote',slug,id,expiry,d.search]);
 if(op==='hold'){
 const {id,expiry,signature}=b.ticket;
 if(!Number.isSafeInteger(expiry)||expiry<Date.now()||signature!==ticket(id,expiry))return fail('Cotação expirada ou alterada. Consulte novamente.');
 d.key=id;
 }
 if(op==='calendar')d.overview=b.overview===true;
 if(op==='report'){
 const proof=b.proof||'';
 if(typeof proof!=='string')return fail();
 if(proof){
 const match=/^data:(application\/pdf|image\/(?:jpeg|png));base64,([A-Za-z0-9+/]+={0,2})$/.exec(proof);
 if(!match)return fail('Escolha um comprovante PDF, JPG ou PNG.');
 const bytes=Buffer.from(match[2],'base64');
 if(bytes.length>450000||bytes.toString('base64')!==match[2])return fail('Envie um arquivo válido de até 450 KB.');
 const valid=match[1]==='application/pdf'
 ? bytes.subarray(0,5).toString('latin1')==='%PDF-'&&bytes.toString('latin1').trimEnd().endsWith('%%EOF')
 : match[1]==='image/jpeg'?bytes.subarray(0,3).toString('hex')==='ffd8ff':bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a';
 if(!valid)return fail('Comprovante inválido. Confira o arquivo PDF, JPG ou PNG.');
 }
 d.proof=proof;
 }
 if(op==='submit'){
 d.mode=b.mode;d.fraction=b.fraction;
 d.person=guest(b.person);d.accepted=b.accepted===true;d.ack=b.ack===true;
 if(!d.person||!d.accepted)return fail('Confira nome completo, CPF, e-mail, WhatsApp e aceite das condições.');
 }
 const r=await fetch(base+'/rest/v1/rpc/nexus_hotel_online',{method:'POST',cache:'no-store',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({p_actor:null,p_unit:null,p_slug:slug,p_data:d,p_client:client})});
 if(!r.ok)return fail('Não foi possível concluir. Atualize a situação antes de tentar novamente.',409);
 const x=await r.json();
 if(x.error)return fail(messages[x.error],x.error==='limit'?429:409);
 if(op==='open'){
 const c=x.config;
 return response({...terms(c),today:x.today,logo:x.logo,color:c.color,minStay:c.minStay,maxStay:c.maxStay,discount:c.discount,
 categories:c.categories.flatMap(({name,description,photo,gallery})=>{const cat=x.catalog.categories.find(v=>v.name===name);return cat?[{name,description,photo,gallery,capacity:cat.capacity}]:[]}),
 services:x.catalog.services.filter(i=>c.services.includes(i.id))});
 }
 if(op==='calendar')return response({days:x.days});
 if(op==='search'){
 const expiry=Date.now()+300000;
 return response({state:x.state,count:x.count,offers:x.offers.map(({key:id,label,quote})=>({label,...summary(quote),ticket:{id,expiry,signature:ticket(id,expiry)}}))});
 }
 const v=x.voucher,c=x.terms;
 const direct=c.direct===true;
 const pay=direct&&x.state==='pending'?{amount:x.due,mode:x.method,reported:x.reported,
 payload:x.method==='pix'?pix(c,x.due,x.reference):null,beneficiary:c.beneficiary,
 url:validLink(x.link)?x.link:null}:null;
 return response({state:x.state,expires:x.expires,pay,terms:terms(x.terms),category:x.category,quote:summary(x.quote),voucher:v?{name:x.name,code:v.code,bookingCode:v.bookingCode,entry:v.entry,exit:v.exit,zone:v.zone,amount:v.total??v.amount,paid:v.paid,balance:v.balance,credit:v.credit,category:v.room?.category,extras:v.service_lines?.map(({name,quantity,total})=>({name,qty:quantity,total}))}:null});
 }catch{return fail('Não foi possível concluir a consulta. Verifique os dados e tente novamente.',409)}
}
