import {reviewDiagnostics} from "@/lib/chatbot/meta-root-review.mjs";
import {db} from "@/lib/chatbot/meta-commercial.mjs";
import {humanAction,humanMedia} from "@/lib/chatbot/human-api.mjs";
import {readInbox,readOperationalCounts} from "@/lib/chatbot/inbox-api.mjs";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const reply = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

function messageBody(m) {
  const text = m.type === "text" ? m.text?.body : m.type === "interactive" ? (m.interactive?.list_reply?.title || m.interactive?.button_reply?.title || m.interactive?.list_reply?.id || m.interactive?.button_reply?.id) : m.type === "button" ? m.button?.text : m[m.type]?.caption;
  return typeof text === "string" && text.trim() ? text.slice(0,10000) : ({unsupported:"Conteúdo não disponibilizado pela Meta",image:"Imagem",audio:"Áudio",video:"Vídeo",document:"Documento",sticker:"Figurinha",location:"Localização",reaction:"Reação"}[m.type] || "Mensagem sem texto disponível");
}
async function handler(request) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !anon || !service) return reply({ message: "Serviço não configurado." }, 503);
  const token = request.cookies.get("nexus_admin_access_token")?.value;
  if (!token) return reply({ message: "Faça login na PLENIUM." }, 401);
  const userHeaders = { apikey: anon, Authorization: `Bearer ${token}` };
  try {
    const identity = await fetch(`${base}/auth/v1/user`, { headers: userHeaders, cache: "no-store" });
    if (!identity.ok) return reply({message:"Falha na autenticação."},[401,403].includes(identity.status)?401:503);
    const user = await identity.json();
    if (!user?.id) return reply({ message: "Sessão inválida." }, 401);
    const adminHeaders = { apikey: service, Authorization: `Bearer ${service}` };
    // The authenticated user ID, never an arbitrary browser-supplied user ID,
    // determines the authorization context. ROOT-only endpoint for ROOT console.
    const membership = await fetch(`${base}/rest/v1/nexus_user_profiles?select=profile,active&user_id=eq.${encodeURIComponent(user.id)}&active=eq.true`, { headers: adminHeaders, cache: "no-store" });
    if (!membership.ok) return reply({ message: "Não foi possível validar permissões." }, 503);
    const profiles = await membership.json();
    if (!Array.isArray(profiles) || !profiles.some((p) => p.profile === "NEXUS_ROOT" && p.active === true)) return reply({ message: "Acesso ROOT necessário." }, 403);
    const query = new URL(request.url).searchParams;
    if (request.method==="GET" && query.get("view")==="counts") {
      const result=await readOperationalCounts({base,headers:adminHeaders});
      return reply(result.data,result.status);
    }
    if (query.get("view") === "organizations") {
      const offset = Number(query.get("offset") || 0);
      if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100000)
        return reply({message:"Página inválida."},400);
      const params = new URLSearchParams({select:"id,name",order:"name.asc,id.asc",offset:String(offset),limit:"101"});
      const response = await fetch(`${base}/rest/v1/nexus_organizations?${params}`,{headers:adminHeaders,cache:"no-store"});
      if (!response.ok) return reply({message:"Não foi possível carregar as organizações."},503);
      const rows = await response.json();
      if (!Array.isArray(rows)) return reply({message:"Lista de organizações indisponível."},503);
      return reply({organizations:rows.slice(0,100),more:rows.length>100});
    }
    if (request.method==="POST" || ["center","media"].includes(query.get("view"))) {
      const organizationId = query.get("organization_id");
      if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(organizationId || ""))
        return reply({message:"Selecione uma organização válida."},400);
      const context={base,headers:adminHeaders,organizationId,actor:user.id};
      if(request.method==="POST")return await humanAction(request,context);
      if(query.get("view")==="media")return await humanMedia(request,context);
      const result=await readInbox(request,context);
      return reply(result.data,result.status);
    }
    const [connectionsResponse, organizationsResponse] = await Promise.all([
      fetch(`${base}/rest/v1/nexus_meta_whatsapp_connections?select=id,organization_id,waba_id,phone_number_id,display_phone_number,connection_status,connected_at,created_at,updated_at&order=created_at.desc`, { headers: adminHeaders, cache: "no-store" }),
      fetch(`${base}/rest/v1/nexus_organizations?select=id,name`, { headers: adminHeaders, cache: "no-store" }),
    ]);
    if (!connectionsResponse.ok || !organizationsResponse.ok) return reply({ message: "Falha ao consultar conexões." }, 503);
    const connections = await connectionsResponse.json();
    const organizations = await organizationsResponse.json();
    if (!Array.isArray(connections) || !Array.isArray(organizations)) return reply({ message: "Resposta inválida do banco." }, 503);
    const names = new Map(organizations.map((org) => [org.id, org.name]));
    const org = new URL(request.url).searchParams.get("organization_id");
    if (request.method==="GET" && !org && !query.has("view")) {
      const clients=await db("nexus_clients?select=organization_id,trade_name,legal_name",undefined,"GET");
      const namesByOrg=new Map(clients.map(x=>[x.organization_id,x.trade_name||x.legal_name]));
      const result=[];
      for(let i=0;i<connections.length;i+=8)result.push(...await Promise.all(connections.slice(i,i+8).map(async ({id,organization_id,waba_id,phone_number_id,display_phone_number,connection_status,connected_at})=>({
        client:namesByOrg.get(organization_id), diagnostic:await reviewDiagnostics(organization_id,phone_number_id),
        id,organization_id,organization_name:names.get(organization_id)||"Organização sem nome",waba_id,phone_number_id,display_phone_number,connection_status,connected_at
      }))));
      return reply({connections:result});
    }
    if (!org || !/^[0-9a-f-]{36}$/i.test(org)) return reply({message:"Selecione uma organização válida."},400);
    if (!names.has(org)) return reply({message:"Organização não encontrada."},404);
    const phones = new Set(connections.filter(c=>c.organization_id===org).map(c=>String(c.phone_number_id)));
    const r = await fetch(`${base}/rest/v1/nexus_whatsapp_webhook_events?organization_id=eq.${encodeURIComponent(org)}&select=event_payload,received_at,processing_status&order=received_at.desc&limit=100`,{headers:adminHeaders,cache:"no-store"});
    if(!r.ok)return reply({message:"Falha ao consultar eventos."},503);
    const rows=await r.json(); if(!Array.isArray(rows))return reply({},503);
    const messages=new Map();
    for(const row of rows) for(const entry of row.event_payload?.entry||[]) for(const change of entry.changes||[]){
      const v=change.value||{}; if(!phones.has(String(v.metadata?.phone_number_id)))continue;
      for(const [direction,items] of [["inbound",v.messages],["echo",v.message_echoes]]) for(const m of Array.isArray(items)?items:[]){
        if(!m.id||messages.has(m.id))continue;
        messages.set(m.id,{id:m.id,channel:String(v.metadata.phone_number_id),type:m.type||"unknown",direction,from:direction==="echo"?m.to:m.from,name:v.contacts?.find(c=>c.wa_id===m.from)?.profile?.name,timestamp:Number(m.timestamp)||Date.parse(row.received_at)/1000,body:messageBody(m),processing_status:row.processing_status});
      }
    }
    return reply({organization_id:org,messages:[...messages.values()],event_count:rows.length,limited:rows.length===100});
  } catch {return reply({message:"Não foi possível consultar mensagens."},503);}
}

export const GET=handler;
export const POST=handler;
