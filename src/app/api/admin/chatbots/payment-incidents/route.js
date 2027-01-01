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
 const rows=await db('plenium_meta_incident_review?select=operation_id,organization_id,phone_number_id,waba_id,evidence_at,refund_result,resolved_at,resolution_note,resolved_by,delivery_status,billing_status,conflicting_evidence&order=resolved_at.asc.nullsfirst,evidence_at.desc&limit=200',undefined,'GET');
 return respond({rows});
}catch{return respond({error:'Consulta indisponível'},503)}}
export async function POST(req){try{
 if(req.headers.get('origin')!==new URL(req.url).origin||!req.headers.get('content-type')?.startsWith('application/json'))return respond({},403);
 const user=await actor(req);if(!user)return respond({},403);
 const {id,note}=await req.json();
 if(typeof id!=='string'||! /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)||typeof note!=='string'||note.trim().length<10||note.length>1000)return respond({error:'Informe evidência da regularização'},400);
 const ok=await db('rpc/plenium_meta_resolve_payment_root',{p_operation:id,p_note:note,p_actor:user});
 return respond({ok},ok===true?200:409);
}catch{return respond({error:'Regularização indisponível'},503)}}
