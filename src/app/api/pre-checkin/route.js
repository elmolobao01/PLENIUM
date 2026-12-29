import {guestPolicy} from '../../portal/hotel-stay-policy.mjs';
import {tokenHash,submission} from '../../../lib/precheckin.mjs';
export const dynamic='force-dynamic';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
export async function POST(req){
 try{
 if(req.headers.get('origin')!==new URL(req.url).origin||!req.headers.get('content-type')?.startsWith('application/json'))return reply({message:'Origem inválida'},403);
 const raw=await req.text();if(raw.length>12000)return reply({message:'Dados inválidos'},400);
 const b=JSON.parse(raw),hash=tokenHash(b.token),data=b.op==='submit'?submission(b.data):{};
 if(!hash||!data||!['open','submit'].includes(b.op))return reply({message:'Confira os dados'},400);
 const base=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!base||!key)return reply({message:'Serviço indisponível'},503);
 const r=await fetch(base+'/rest/v1/rpc/plenium_precheckin_action',{method:'POST',cache:'no-store',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({p_actor:null,p_unit:null,p_reservation:null,p_hash:hash,p_op:b.op,p_data:data})});
 if(!r.ok)return reply({message:'Link indisponível. Consulte a recepção.'},409);
 const d=await r.json();if(b.op==='open'){const {policy,...rest}=d;return reply({...rest,conditions:policy?guestPolicy(policy):null});}return reply(d);
 }catch{return reply({message:'Não foi possível concluir'},400)}
}
