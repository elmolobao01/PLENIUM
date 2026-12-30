import {NextResponse} from 'next/server';
import {validateMediaPolicy} from '@/lib/chatbot/media-admin.mjs';
const base=process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service=process.env.SUPABASE_SERVICE_ROLE_KEY;
const json=(data,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}});
async function root(req){
 const token=req.cookies.get('nexus_admin_access_token')?.value;
 if(!token||!base||!anon||!service)return null;
 const auth=await fetch(`${base}/auth/v1/user`,{headers:{apikey:anon,Authorization:`Bearer ${token}`},cache:'no-store'});
 if(!auth.ok)return null;
 const user=await auth.json();if(!user.id)return null;
 const res=await fetch(`${base}/rest/v1/nexus_user_profiles?user_id=eq.${encodeURIComponent(user.id)}&active=eq.true&select=profile&limit=2`,{headers:{apikey:service,Authorization:`Bearer ${service}`},cache:'no-store'});
 if(!res.ok)return null;const rows=await res.json();return rows.length===1&&rows[0].profile==='NEXUS_ROOT'?user.id:null;
}
async function rpc(body){const res=await fetch(`${base}/rest/v1/rpc/nexus_chatbot_media_admin`,{method:'POST',headers:{apikey:service,Authorization:`Bearer ${service}`,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});if(!res.ok)throw Error('rpc');return res.json();}
export async function GET(req){try{const actor=await root(req);if(!actor)return json({message:'Acesso exclusivo ROOT.'},403);return json({rows:await rpc({p_actor:actor}),ready:process.env.CHATBOT_TENANT_MEDIA_ENABLED==='true'&&!!process.env.GEMINI_API_KEY&&/^gemini-[\w.-]+$/.test(process.env.GEMINI_MODEL||'')});}catch{return json({message:'Controle de IA indisponível.'},503);}}
export async function PATCH(req){try{const actor=await root(req);if(!actor)return json({message:'Acesso exclusivo ROOT.'},403);if(req.headers.get('origin')!==new URL(req.url).origin)return json({message:'Origem inválida.'},403);const policy=validateMediaPolicy(await req.json());if(!policy)return json({message:'Política inválida.'},400);return json({rows:await rpc({p_actor:actor,p_org:policy.org,p_enabled:policy.enabled,p_limit:policy.limit,p_rate:policy.rate})});}catch{return json({message:'Não foi possível salvar. Verifique o contrato Standard.'},409);}}
