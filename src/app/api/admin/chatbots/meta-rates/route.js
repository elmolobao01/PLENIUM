import {db} from '@/lib/chatbot/meta-commercial.mjs';
export const dynamic='force-dynamic';
export const runtime='nodejs';
const respond=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
async function actor(req){
 const base=process.env.NEXT_PUBLIC_SUPABASE_URL,pub=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 const token=req.cookies.get('nexus_admin_access_token')?.value;
 if(!base||!pub||!token)return null;
 const r=await fetch(base+'/auth/v1/user',{headers:{apikey:pub,Authorization:'Bearer '+token},cache:'no-store'});
 if(!r.ok)return null;
 const u=await r.json(); if(!u.id)return null;
 const profiles=await db('nexus_user_profiles?select=profile,organization_id,active&user_id=eq.'+encodeURIComponent(u.id)+'&active=eq.true',undefined,'GET');
 return profiles.some(p=>p.profile==='NEXUS_ROOT'&&p.active===true&&p.organization_id==='7ca2ee92-6b12-4f54-ba7b-986bab2f9434')?u.id:null;
}
import {parseRates,instant} from '@/lib/chatbot/meta-cost142.mjs';
import {resolveWhatsAppToken} from '@/lib/chatbot/human-transport.mjs';
const get=path=>db(path,undefined,'GET');
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export async function GET(req){try{
 if(!await actor(req))return respond({},403);
 const p=new URL(req.url).searchParams;
 const page=Math.min(100000,Math.max(0,parseInt(p.get('page'))||0));
 const suffix='&limit=201&offset='+(page*200);
 let filter='';
 for(const key of ['organization_id','currency','market','category','waba','portfolio','phone']){
 const val=p.get(key);if(!val)continue;
 if(!/^[A-Za-z0-9_-]{1,64}$/.test(val)||key==='organization_id'&&!uuid.test(val))return respond({},400);
 filter+='&'+key+'=eq.'+val;
 }
 const month=p.get('month');
 if(month&&!/^\d{4}-(0[1-9]|1[012])$/.test(month))return respond({},400);
 const [rates,costs,summary,audit,accounts]=await Promise.all([
 get('plenium_meta_rate_cards?select=*&order=id.desc'+suffix),
 get('plenium_meta_historical_costs?select=*&order=created_at.desc,operation_id'+filter+(month?'&period=eq.'+month+'-01':'')+suffix),
 get('plenium_meta_finance142?select=*'+filter+(month?'&period=eq.'+month+'-01':'')+'&order=period.desc,organization_id,waba,phone,portfolio,market,currency,category,calendar'+suffix),
 get('plenium_meta_audit142?select=id,actor,action,operation_id,recorded_at,details&order=id.desc'+suffix),
 get('plenium_meta_accounts142?select=*&order=since_at.desc,org,waba,phone'+suffix)]);
 const result={page,truncated:false};
 for(const [key,list] of Object.entries({rates,costs,summary,audit,accounts})){
 result[key]=list.slice(0,200);result.truncated||=list.length>200;
 }
 return respond(result)
}catch{return respond({error:'Confira a instalação do SQL META 1.4.2.'},503)}}
export async function POST(req){try{
 if(req.headers.get('origin')!==new URL(req.url).origin||!req.headers.get('content-type')?.startsWith('application/json'))return respond({},403);
 const a=await actor(req);if(!a)return respond({},403);
 const raw=await req.text();if(raw.length>220000)return respond({},413);
 const d=JSON.parse(raw);
 const run=body=>db('rpc/plenium_meta_manage142',{a,d:body});
 if(d.action==='capture')return respond(await run({action:'capture'}));
 if(['rate','publish','preview'].includes(d.action)){
 const rows=parseRates(d.action==='rate'?[d]:d.rows);
 if(d.action==='preview')return respond({rows});
 if(d.action==='publish'&&d.confirm!==true)return respond({},400);
 const result=await run({action:'publish',rows});return respond({...result,id:result.ids[0]});
 }
 const source=d.source?.trim();
 if(['lookup','account'].includes(d.action)){
 if(!uuid.test(d.org)||!/^\d{5,30}$/.test(d.waba)||!/^\d{5,30}$/.test(d.phone))return respond({},400);
 const [c,...more]=await get('nexus_meta_whatsapp_connections?organization_id=eq.'+d.org+'&phone_number_id=eq.'+d.phone+'&waba_id=eq.'+d.waba+'&connection_status=eq.active&select=id,portal_mode&limit=2');
 if(!c||more.length||c.portal_mode==='detached')return respond({},409);
 if(d.action==='lookup'){
 const v=process.env.META_GRAPH_API_VERSION||'v26.0';
 if(!/^v\d+\.\d+$/.test(v))return respond({},503);
 const token=await resolveWhatsAppToken(d.org,d.phone,{id:c.id,waba:d.waba});
 const graph=async fields=>{
 const r=await fetch('https://graph.facebook.com/'+v+'/'+d.waba+'?fields='+fields,{headers:{Authorization:'Bearer '+token},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6000)});
 return r.ok?await r.json():null;
 };
 const x=await graph('id,currency,timezone_id,owner_business_info')||await graph('id,currency,timezone_id');
 if(x?.id!==d.waba)return respond({error:'Confira a autorização da conta Meta.'},409);
 return respond({currency:/^[A-Z]{3}$/.test(x.currency)?x.currency:null,portfolio:/^\d{5,30}$/.test(x.owner_business_info?.id)?x.owner_business_info.id:null,zoneId:x.timezone_id||null});
 }
 if(!/^\d{5,30}$/.test(d.portfolio)||!/^[A-Z]{3}$/.test(d.currency)||!source)return respond({},400);
 return respond(await run({action:'account',org:d.org,waba:d.waba,phone:d.phone,portfolio:d.portfolio,zone:d.zone,from:instant(d.from),currency:d.currency,source}));
 }
 if(!source||!uuid.test(d.operation)||!/^[A-Z]{3}$/.test(d.currency))return respond({},400);
 const common={operation:d.operation,currency:d.currency,source,action:d.action};
 if(d.action==='proof')return respond(await run({...common,amount:d.amount}));
 if(d.action==='context'&&/^[A-Z]{2}$/.test(d.market))return respond(await run({...common,market:d.market,at:instant(d.at)}));
 return respond({},400)
}catch{return respond({error:'Operação não confirmada. Confira a vigência, o canal, a evidência e os dados já registrados.'},409)}}
