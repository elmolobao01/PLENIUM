import {teamAction} from "@/lib/chatbot/team-api.mjs";
import {humanAction,humanMedia} from "@/lib/chatbot/human-api.mjs";
import {readInbox,readOperationalCounts} from "@/lib/chatbot/inbox-api.mjs";
import {validLease} from '@/lib/auth/portal-lease';
export const dynamic='force-dynamic';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
async function handler(request){
 const base=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,service=process.env.SUPABASE_SERVICE_ROLE_KEY,token=request.cookies.get('nexus_portal_access_token')?.value;
 if(!base||!key||!service)return reply({},503);
 try{
  if(!token||!await validLease(token))return reply({},401);
  const headers={apikey:key,Authorization:`Bearer ${token}`,'Content-Type':'application/json'};
  const auth=await fetch(`${base}/auth/v1/user`,{headers,cache:'no-store'});if(!auth.ok)return reply({},401);const user=await auth.json();if(!user.id)return reply({},401);
  const admin={apikey:service,Authorization:`Bearer ${service}`};
  async function read(path){const r=await fetch(`${base}/rest/v1/${path}`,{headers:admin,cache:'no-store'});if(!r.ok)throw Error();return r.json();}
  const profiles=await read(`nexus_user_profiles?select=organization_id,profile&user_id=eq.${encodeURIComponent(user.id)}&active=eq.true&limit=2`);
  if(profiles.length!==1||!profiles[0].organization_id||!['CLIENT_ADMIN','MANAGER','SUPERVISOR','OPERATOR'].includes(profiles[0].profile))return reply({},403);
  const org=profiles[0].organization_id;
  const entitlement=await fetch(`${base}/rest/v1/rpc/nexus_chatbot_entitlement`,{method:'POST',headers,body:JSON.stringify({p_organization_id:org}),cache:'no-store'});
  if(!entitlement.ok)return reply({},503);if(!['CHATBOT_BASIC','CHATBOT_AI'].includes(await entitlement.json()))return reply({},403);
  const context={base,headers:admin,organizationId:org,actor:user.id};
  if(request.method==="GET"&&new URL(request.url).searchParams.get("view")==="counts"){
   const result=await readOperationalCounts(context);
   return reply(result.data,result.status);
  }
  if(new URL(request.url).searchParams.get("view")==="teams")return await teamAction(request,{...context,operationalOnly:!["CLIENT_ADMIN","MANAGER"].includes(profiles[0].profile)});
  if(request.method==="POST")return await humanAction(request,context);
  if(new URL(request.url).searchParams.get("view")==="media")return await humanMedia(request,context);
  if(new URL(request.url).searchParams.get("view")==="center"){
   const result=await readInbox(request,context);
   return reply(result.data,result.status);
  }
  const rows=await read(`nexus_whatsapp_webhook_events?organization_id=eq.${encodeURIComponent(org)}&select=received_at,event_payload&order=received_at.desc&limit=100`);
  const messages=new Map();
  for(const row of rows) for(const entry of row.event_payload?.entry||[]) for(const change of entry.changes||[]) {
   const value=change.value||{};
   for(const m of value.messages||[]) {
    if(!m.id||!m.from||messages.has(m.id))continue;
    messages.set(m.id,{id:m.id,contact:String(m.from),channel:String(value.metadata?.phone_number_id||''),name:String(value.contacts?.find(c=>c.wa_id===m.from)?.profile?.name||m.from),text:m.type==='text'?String(m.text?.body||'').slice(0,10000):`[${m.type||'mensagem'}]`,at:row.received_at});
   }
  }
  const keys=[...new Map([...messages.values()].map(m=>[JSON.stringify([m.channel,m.contact]),[m.channel,m.contact]])).values()];
  const access=await fetch(`${base}/rest/v1/rpc/nexus_chatbot_team_inbox_visible`,{
   method:"POST",cache:"no-store",headers:{...admin,"Content-Type":"application/json"},
   body:JSON.stringify({o:org,a:user.id,keys}),
  });
  if(!access.ok)return reply({},503);
  const allowed=new Set((await access.json()).map(key=>JSON.stringify(key)));
  const visible=[...messages.values()].filter(m=>allowed.has(JSON.stringify([m.channel,m.contact])));
  return reply({latest:visible[0]?.at||null,messages:visible,limited:rows.length===100});
 }catch{return reply({},503);}
}

export const GET=handler;
export const POST=handler;
