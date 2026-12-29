import {createHash,randomBytes,createHmac} from 'node:crypto';
export const newToken=()=>randomBytes(32).toString('hex');
export const tokenHash=t=>typeof t==='string'&&/^[a-f0-9]{64}$/.test(t)?createHash('sha256').update(t).digest('hex'):null;
export function submission(b){
 const field=(v,max)=>typeof v==='string'&&v.trim().length<=max?v.trim():null;
 const name=field(b?.name,140),phone=field(b?.phone,30),email=field(b?.email,254),arrival=field(b?.arrival,5),notes=field(b?.notes,500),companions=Array.isArray(b?.companions)?b.companions.map(c=>({name:field(c?.name,140),type:c?.type})):b?.companions===''?[]:null;
 if(!companions||companions.length>80||companions.some(c=>!c.name||c.name.length<2||!['adult','child'].includes(c.type)))return null;
 if(!name||!phone||!email||!/^\S+@[^\s@]+\.\S+$/.test(email)||!/^\+?[\d ()-]{10,30}$/.test(phone)||arrival===null||(arrival&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(arrival))||notes===null||companions===null||b.accepted!==true)return null;
 return {name,phone,email,arrival,notes,companions,accepted:true};
}

export function automaticLink(job,secret=process.env.CRON_SECRET){
 if(!secret||!job.nonce||!job.org||!job.reservation)throw Error('config');
 const token=createHmac('sha256',secret).update(JSON.stringify(['precheckin-v1',job.org,job.reservation,job.nonce])).digest('hex');
 return {url:'https://www.pleniumgestao.com.br/pre-checkin#'+token,hash:tokenHash(token)};
}
