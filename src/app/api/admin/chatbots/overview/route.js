export const dynamic = 'force-dynamic';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(request){
 const base=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, service=process.env.SUPABASE_SERVICE_ROLE_KEY, token=request.cookies.get('nexus_admin_access_token')?.value;
 if(!token)return reply({},401);if(!base||!key||!service)return reply({},503);
 const headers={apikey:service,Authorization:`Bearer ${service}`};
 try{
 const identity=await fetch(`${base}/auth/v1/user`,{headers:{apikey:key,Authorization:`Bearer ${token}`},cache:'no-store'});if(!identity.ok)return reply({},401);
 const user=await identity.json();if(!user.id)return reply({},401);
 const p=await fetch(`${base}/rest/v1/nexus_user_profiles?select=profile,active&user_id=eq.${encodeURIComponent(user.id)}&active=eq.true`,{headers,cache:'no-store'});if(!p.ok)return reply({},503);
 if(!(await p.json()).some(x=>x.profile==='NEXUS_ROOT'&&x.active===true))return reply({},403);
 async function count(table,filter=''){
 const r=await fetch(`${base}/rest/v1/${table}?select=organization_id${filter}`,{method:'HEAD',headers:{...headers,Prefer:'count=exact',Range:'0-0'},cache:'no-store'});
 const n=r.headers.get('content-range')?.split('/').pop();if(!r.ok||!/^\d+$/.test(n||''))throw Error('count unavailable');return Number(n);
 }
 const [wallets,configs,active,connections,connected]=await Promise.all([count('nexus_chatbot_message_wallets'),count('nexus_chatbot_configs'),count('nexus_chatbot_configs','&active=eq.true'),count('nexus_meta_whatsapp_connections'),count('nexus_meta_whatsapp_connections','&connection_status=eq.active')]);
 return reply({metrics:{'Carteiras cadastradas':wallets,'Chatbots configurados':configs,'Configurações ativas':active,'Conexões cadastradas':connections,'Conexões ativas':connected,'Demais conexões':connections-connected}});
 }catch{return reply({},503);}
}
