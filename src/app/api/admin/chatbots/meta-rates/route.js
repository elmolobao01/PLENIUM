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
export async function GET(req){try{
 if(!await actor(req))return respond({},403);
 const [rates,costs]=await Promise.all([db('plenium_meta_rate_cards?select=*&order=id.desc&limit=201',undefined,'GET'),db('plenium_meta_historical_costs?select=*&order=created_at.desc&limit=201',undefined,'GET')]);
 return respond({rates:rates.slice(0,200),costs:costs.slice(0,200),truncated:rates.length>200||costs.length>200});
}catch{return respond({error:'Consulta indisponível'},503)}}
export async function POST(req){try{
 if(req.headers.get('origin')!==new URL(req.url).origin||!req.headers.get('content-type')?.startsWith('application/json')||!await actor(req))return respond({},403);
 const d=await req.json();
 if(d.action==='capture')return respond({captured:await db('rpc/plenium_meta_capture_costs',{})});
 const source=typeof d.source==='string'&&d.source.trim().length>=10&&d.source.length<=1000;
 if(!source||! /^[A-Z]{2}$/.test(d.market)||! /^[A-Z]{3}$/.test(d.currency))return respond({error:'Contexto inválido'},400);
 if(d.action==='context'){
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(d.operation)||!Number.isFinite(Date.parse(d.at)))return respond({},400);
 const ok=await db('rpc/plenium_meta_set_cost_context',{p_operation:d.operation,p_market:d.market,p_currency:d.currency,p_at:d.at,p_source:d.source});return respond({ok},ok?200:409);
 }
 if(d.action!=='rate'||!['utility','marketing','authentication','authentication_international'].includes(d.category)||typeof d.cost!=='string'||! /^\d{1,10}(\.\d{1,8})?$/.test(d.cost)||!Number.isFinite(Date.parse(d.from))||(d.until&&!(Date.parse(d.until)>Date.parse(d.from))))return respond({error:'Tarifa inválida'},400);
 return respond({id:await db('rpc/plenium_meta_add_rate',{p_market:d.market,p_category:d.category,p_currency:d.currency,p_from:d.from,p_until:d.until||null,p_cost:d.cost,p_source:d.source})});
}catch{return respond({error:'Operação não confirmada. Verifique vigência e duplicidade.'},409)}}
