import {db,diagnosis} from "@/lib/chatbot/meta-commercial.mjs";
import { validLease } from "@/lib/auth/portal-lease";
import { master, OPERATION, PLATFORM, sameOrigin } from "@/lib/auth/master-context";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const reply = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export function GET(request){return handle(request,false)}
export function POST(request){
  if(!sameOrigin(request)||request.headers.get("X-Plenium-Context")==="operation")return reply({message:"Origem inválida."},403);
  return handle(request,true);
}
async function handle(request,write) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !anon || !service) return reply({ message: "Integração não configurada." }, 503);
  const token = request.cookies.get(request.headers.get("X-Plenium-Context") === "operation" ? "nexus_admin_access_token" : "nexus_portal_access_token")?.value;
  if (token && token === request.cookies.get("nexus_portal_access_token")?.value && !await validLease(token).catch(()=>false)) return Response.json({message:"Sessão encerrada."},{status:401});
  if (!token) return reply({ message: "Faça login no Portal." }, 401);
  const userHeaders = { apikey: anon, Authorization: `Bearer ${token}` };
  const adminHeaders = { apikey: service, Authorization: `Bearer ${service}` };
  try {
    const identity = await fetch(`${base}/auth/v1/user`, { headers: userHeaders, cache: "no-store" });
    if (!identity.ok) return reply({ message: "Sessão inválida." }, 401);
    const user = await identity.json();
    if (!user?.id) return reply({ message: "Sessão inválida." }, 401);
    const membershipsResponse = await fetch(`${base}/rest/v1/nexus_user_profiles?select=organization_id,profile,active&user_id=eq.${encodeURIComponent(user.id)}&active=eq.true`, { headers: adminHeaders, cache: "no-store" });
    if (!membershipsResponse.ok) return reply({ message: "Falha ao verificar organização." }, 503);
    const memberships = await membershipsResponse.json();
    const allowed = Array.isArray(memberships) ? memberships.filter(p => p.active === true && p.organization_id && ["MANAGER", "CLIENT_ADMIN", "NEXUS_ROOT"].includes(p.profile)) : [];
    const organizations = [...new Set(allowed.map(p => p.organization_id))];
    if (!organizations.length) return reply({ message: "Acesso não autorizado." }, 403);
    if (organizations.length !== 1) return reply({ message: "Múltiplas organizações: seleção explícita necessária antes de consultar a conexão." }, 409);
    const institutional = request.headers.get("X-Plenium-Context") === "operation";
    const ctx = institutional ? await master(request.cookies) : null;
    if (institutional && (!ctx || ctx.organizationId !== OPERATION)) return reply({message:"Acesso negado."},403);
    const organizationId = institutional ? OPERATION : organizations[0];
    const orgResponse = await fetch(`${base}/rest/v1/nexus_organizations?select=id,status&id=eq.${encodeURIComponent(organizationId)}&limit=1`, { headers: adminHeaders, cache: "no-store" });
    if (!orgResponse.ok) return reply({ message: "Falha ao validar organização." }, 503);
    const org = (await orgResponse.json())?.[0];
    if (!org || org.status !== "active") return reply({ message: "Organização inativa ou inexistente." }, 403);
    if(!institutional&&(memberships.length!==1||!["MANAGER","CLIENT_ADMIN"].includes(allowed[0]?.profile)))return reply({message:"Vínculo de gestão inválido ou ambíguo."},403);
    const manage=!institutional&&![OPERATION,PLATFORM].includes(organizationId)&&memberships.length===1&&["MANAGER","CLIENT_ADMIN"].includes(allowed[0]?.profile);
    if(write){
      if(!manage)return reply({message:"Acesso restrito à gestão da empresa."},403);
      const body=await request.json().catch(()=>null);
      const uuid=x=>typeof x==="string"&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
      if(!uuid(body?.id)||!uuid(body.version)||!["pause","resume","detach","restore","replace"].includes(body.action))return reply({message:"Ação inválida."},400);
      const replace=body.action==="replace";
      if(replace){
        if(!uuid(body.target)||!uuid(body.targetVersion)||body.target===body.id)return reply({message:"Escolha outro número."},400);
        const [next]=await db("nexus_meta_whatsapp_connections?select=phone_number_id&organization_id=eq."+organizationId+"&id=eq."+body.target,undefined,"GET");
        if(!next||!(await diagnosis(organizationId,next.phone_number_id)).sending_enabled)return reply({message:"O novo número precisa estar operacional."},409);
      }
      const ok=await db("rpc/plenium_portal_channel",{p_org:organizationId,p_actor:user.id,p_id:body.id,p_version:body.version,p_op:body.action,p_target:replace?body.target:null,p_target_version:replace?body.targetVersion:null});
      return ok===true?reply({ok:true}):reply({message:"A conexão mudou ou a ação não está disponível. Atualize o status."},409);
    }
    const history=manage?await db("nexus_wa_portal_history?select=created_at,operation,number_label,replacement&org=eq."+organizationId+"&order=created_at.desc&limit=30",undefined,"GET"):[];
    const connectionResponse = await fetch(`${base}/rest/v1/nexus_meta_whatsapp_connections?select=id,portal_version,portal_mode,phone_number_id,display_phone_number,connection_status,connected_at,updated_at&organization_id=eq.${encodeURIComponent(organizationId)}&order=updated_at.desc&limit=100`, { headers: adminHeaders, cache: "no-store" });
    if (!connectionResponse.ok) return reply({ message: "Não foi possível consultar conexões." }, 503);
    const connections = await connectionResponse.json();
    if (!Array.isArray(connections)) return reply({ message: "Resposta inválida." }, 503);
    const list=await Promise.all(connections.map(async ({phone_number_id,id,portal_version,portal_mode,...row})=>{
      const {state,sending_enabled,mode}=await diagnosis(organizationId,phone_number_id);
      return {...row,state,sending_enabled:portal_mode==="normal"&&sending_enabled,mode,...(manage?{id,version:portal_version,local:portal_mode}:{})};
    }));
    const commercial = process.env.META_COMMERCIAL_SIGNUP_ENABLED === "true";
    const controlled = process.env.META_OAUTH_CONTROLLED_TEST_ENABLED === "true";
    const authorization_mode = institutional ? "disabled" : commercial ? "commercial" : controlled ? "controlled_test" : "disabled";
    const configured = authorization_mode !== "disabled" && !!process.env.META_APP_ID && !!process.env.META_APP_SECRET &&
      !!process.env.META_OAUTH_STATE_SECRET && /^[a-f0-9]{64}$/i.test(process.env.META_CREDENTIAL_ENCRYPTION_KEY || "");
    const standard = configured && !!process.env.META_EMBEDDED_SIGNUP_CONFIG_ID;
    const coexistence = configured && (!!process.env.META_COEXISTENCE_CONFIG_ID || (!commercial && standard));
    return reply({history,manage,connections:list, authorization_mode, available:{standard,coexistence}, sending_enabled:list.some(x=>x.sending_enabled)});
  } catch { return reply({ message: "Falha ao consultar conexão." }, 500); }
}
