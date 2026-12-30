import {cleanMediaMessages} from "../../../../lib/chatbot/media-messages.mjs";
import {validate as validateNotifications} from "../../../../lib/chatbot/notifications.mjs";
import {cleanMenu,menuError} from "../../../../lib/chatbot/service-menu.mjs";
import { validLease } from "@/lib/auth/portal-lease";
import { master, OPERATION, sameOrigin } from "@/lib/auth/master-context";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const response = (message, status) => NextResponse.json({ message }, { status });
async function authorize(request) {
  if (request.headers.get("X-Plenium-Context") === "operation") {
    const ctx = await master(request.cookies);
    if (!ctx || ctx.organizationId !== OPERATION) return null;
    return { headers: ctx.headers, entitlementHeaders: { apikey: KEY, Authorization: `Bearer ${ctx.token}`, "Content-Type": "application/json" }, profile: { organization_id: OPERATION, profile: "NEXUS_ROOT" }, institutional: true };
  }
  const token = request.cookies.get("nexus_portal_access_token")?.value;
  if (!URL || !KEY || !token || !await validLease(token).catch(()=>false)) return null;
  const headers = { apikey: KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const auth = await fetch(`${URL}/auth/v1/user`, { headers, cache: "no-store" });
  if (!auth.ok) return null;
  const user = await auth.json();
  if (!user?.id) return null;
  const r = await fetch(`${URL}/rest/v1/nexus_user_profiles?select=organization_id,profile,active&user_id=eq.${encodeURIComponent(user.id)}&active=eq.true&limit=2`, { headers, cache: "no-store" });
  if (!r.ok) return null;
  const profiles = await r.json();
  const profile = Array.isArray(profiles) && profiles.length === 1 ? profiles[0] : null;
  if (!profile?.organization_id) return null;
  return { headers, profile, userId:user.id };
}
async function entitlement(ctx) {
  const r = await fetch(`${URL}/rest/v1/rpc/nexus_chatbot_entitlement`, {
    method: "POST", headers: ctx.entitlementHeaders || ctx.headers,
    body: JSON.stringify({ p_organization_id: ctx.profile.organization_id }), cache: "no-store"
  });
  if (!r.ok) return { error: true, plan: "NONE" };
  const plan = await r.json();
  return { error: false, plan: ["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan) ? plan : "NONE" };
}
async function hasDigital(ctx){
  try {
    const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
    const r=await fetch(URL+'/rest/v1/rpc/nexus_hotel_access_context',{method:'POST',cache:'no-store',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({p_user:ctx.userId})});
    if(!r.ok)return false;
    const c=await r.json();
    return c.organization_id===ctx.profile.organization_id&&c.products.some(p=>['HOTELARIA_ECO','HOTELARIA_INTEGRA'].includes(p.code));
  } catch{return false}
}
export async function GET(request) {
  try {
    const ctx = await authorize(request);
    if (!ctx) return response("Acesso não autorizado.", 401);
    if (!ctx.institutional && !["CLIENT_ADMIN","MANAGER"].includes(ctx.profile.profile)) return response("Configuração restrita à gestão.",403);
    const license = await entitlement(ctx);
    if (license.error) return response("Não foi possível verificar a contratação do chatbot.", 503);
    if (license.plan === "NONE") return NextResponse.json({ plan: "NONE", config: null });
    const org = encodeURIComponent(ctx.profile.organization_id);
    if(request.nextUrl?.searchParams.get("deliveries")==="1"){
      if(ctx.institutional||ctx.profile.organization_id===OPERATION)return response("Área exclusiva dos clientes.",403);
      const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
      const h=await fetch(URL+"/rest/v1/plenium_booking_jobs?org=eq."+org+"&select=event_key,state,reason,due_at&order=created_at.desc&limit=40",{headers:{apikey:key,Authorization:"Bearer "+key},cache:"no-store"});
      if(!h.ok)return response("Confira o SQL 11.6.1.",503);
      return NextResponse.json({history:await h.json()},{headers:{"Cache-Control":"private, no-store"}});
    }
    if(request.nextUrl?.searchParams.get("simulations")==="1"){
      if(ctx.institutional||ctx.profile.organization_id===OPERATION)return response("Área exclusiva dos clientes.",403);
      const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
      if(!key)return response("Histórico indisponível.",503);
      const history=await fetch(URL+"/rest/v1/nexus_notification_simulations?org=eq."+org+"&product=eq.HOTELARIA&select=event_key,created_at,due_at,invalidated_at&order=created_at.desc&limit=20",{
        headers:{apikey:key,Authorization:"Bearer "+key},cache:"no-store"
      });
      if(!history.ok)return response("Histórico indisponível. Confira o SQL 11.5.3.",503);
      return NextResponse.json({history:await history.json()},{headers:{"Cache-Control":"private, no-store"}});
    }
    const r = await fetch(`${URL}/rest/v1/nexus_chatbot_configs?organization_id=eq.${org}&select=*&limit=1`, { headers: ctx.headers, cache: "no-store" });
    if (!r.ok) return response("Não foi possível consultar a configuração. Verifique a migração do banco.", 502);
    return NextResponse.json({ digital:await hasDigital(ctx), plan: license.plan, config: (await r.json())?.[0] || null });
  } catch { return response("Falha ao consultar chatbot.", 500); }
}
export async function PUT(request) {
  try {
    const ctx = await authorize(request);
    if (!ctx) return response("Acesso não autorizado.", 401);
    if (!sameOrigin(request)) return response("Origem inválida.", 403);
    if (!ctx.institutional && !["MANAGER", "CLIENT_ADMIN"].includes(ctx.profile.profile)) return response("Somente o gestor ativo da organização pode configurar o chatbot.", 403);
    const license = await entitlement(ctx);
    if (license.error) return response("Não foi possível verificar a contratação do chatbot.", 503);
    if (license.plan === "NONE") return response("Chatbot não contratado ou contrato inativo.", 403);
    const body = await request.json();
    if(body?.noticeTest){
      if(ctx.institutional||ctx.profile.organization_id===OPERATION||!['CLIENT_ADMIN','MANAGER'].includes(ctx.profile.profile)||!/^\d{11,15}$/.test(body.phone)||body.confirm!==true)return response('Confira o número com DDI e a autorização.',400);
      const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
      const test=await fetch(URL+'/rest/v1/rpc/plenium_booking_test',{method:'POST',cache:'no-store',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({a:ctx.userId,o:ctx.profile.organization_id,k:body.noticeTest,phone:body.phone})});
      return test.ok&&await test.json()===true?NextResponse.json({ok:true}):response('Confira plano, modelo salvo e intervalo de um minuto.',409);
    }
    if(Object.hasOwn(body,"notificationsOnly")){
      const org=ctx.profile.organization_id;
      if(ctx.institutional||org===OPERATION)return response("Área exclusiva dos clientes.",403);
      let notifications;
      try{notifications=validateNotifications(body.notificationsOnly)}catch(e){return response(e.message,400)}
      if(Object.entries(notifications.items).some(([k,v])=>k.startsWith('pre_')&&v.enabled)&&!await hasDigital(ctx))return response('Pré-check-in exclusivo dos planos ECO e INTEGRA.',403);
      const result=await fetch(URL+"/rest/v1/nexus_chatbot_configs?organization_id=eq."+encodeURIComponent(org)+"&select=notifications",{
        method:"PATCH",headers:{...ctx.headers,Prefer:"return=representation"},
        body:JSON.stringify({notifications,updated_at:new Date().toISOString()}),cache:"no-store"
      });
      if(!result.ok)return response("Falha ao salvar. Confira a migração 11.5.3 e as permissões.",502);
      const rows=await result.json();
      if(rows.length!==1||!rows[0].notifications)return response("Salve a personalização antes de configurar notificações.",409);
      return NextResponse.json({notifications:rows[0].notifications});
    }
    const clean = (value, max) => String(value ?? "").trim().slice(0, max);
    const tone = ["acolhedor","profissional","descontraido"].includes(body.tone) ? body.tone : "acolhedor";
    const faq = Array.isArray(body.faq) ? body.faq.slice(0, 50).map(x => ({ question: clean(x.question, 250), answer: clean(x.answer, 1500) })).filter(x => x.question && x.answer) : [];
    const payload = { organization_id: ctx.profile.organization_id, assistant_name: clean(body.assistant_name, 120) || "Assistente PLENIUM", welcome_message: clean(body.welcome_message, 1500) || "Olá! Como posso ajudar?", closing_message: clean(body.closing_message, 1500), instructions: clean(body.instructions, 8000), tone, faq, active: body.active === true, updated_at: new Date().toISOString() };
    if(!ctx.institutional && Object.hasOwn(body,'media_messages')) {
      try { payload.media_messages=cleanMediaMessages(body.media_messages); } catch(e) { return response(e.message,400); }
    }
    if(!ctx.institutional && Object.hasOwn(body,'service_menu')){
      const problem=menuError(body.service_menu);
      if(problem)return response(problem,400);
      payload.service_menu=cleanMenu(body.service_menu);
    }
    const r = await fetch(`${URL}/rest/v1/nexus_chatbot_configs?on_conflict=organization_id`, { method: "POST", headers: { ...ctx.headers, Prefer: "resolution=merge-duplicates,return=representation" }, body: JSON.stringify(payload), cache: "no-store" });
    if (!r.ok) return response("Não foi possível salvar a configuração. Verifique permissões e migração.", 502);
    return NextResponse.json({ ok: true, plan: license.plan, config: (await r.json())?.[0] });
  } catch { return response("Falha ao salvar chatbot.", 500); }
}
