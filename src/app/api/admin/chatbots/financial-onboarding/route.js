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
 if(!await actor(req))return respond({error:'Acesso restrito ao ROOT'},403);
 const rows=await db('plenium_meta_financial_onboarding_status?select=*&order=connection_id&limit=201',undefined,'GET');
 return respond({rows:rows.slice(0,200),truncated:rows.length>200});
}catch{return respond({error:'Consulta indisponível'},503)}}
export async function POST(req){try{
 if(req.headers.get('origin')!==new URL(req.url).origin||!req.headers.get('content-type')?.startsWith('application/json'))return respond({},403);
 const user=await actor(req);if(!user)return respond({},403);
 const {id,payment,permissions,note}=await req.json();
 if(typeof id!=='string'||! /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)||typeof payment!=='boolean'||typeof permissions!=='boolean'||typeof note!=='string'||note.trim().length<10||note.length>1000)return respond({error:'Revisão inválida'},400);
 const ok=await db('rpc/plenium_meta_review_financial_onboarding',{p_connection:id,p_payment:payment,p_permissions:permissions,p_note:note,p_actor:user});
 return respond({ok},ok===true?200:409);
}catch{return respond({error:'Revisão indisponível'},503)}}
