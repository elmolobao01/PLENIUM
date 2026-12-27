import {menuReply} from "../../../../../lib/chatbot/service-menu.mjs";
import { validLease } from "@/lib/auth/portal-lease";
import { geminiCommercialSandbox } from "@/lib/chatbot/gemini-commercial.js";
import { geminiPreview } from "@/lib/chatbot/gemini-preview";
import { institutionalCatalogReply } from "@/lib/chatbot/institutional-catalog";
import { master, OPERATION, sameOrigin } from "@/lib/auth/master-context";
import { NextResponse } from "next/server";
import { basicReply } from "../basic-engine";

export const dynamic = "force-dynamic";
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export async function POST(request) {
  try {
    const institutional = request.headers.get("X-Plenium-Context") === "operation";
    const ctx = institutional ? await master(request.cookies) : null;
    if (institutional && (!ctx || ctx.organizationId !== OPERATION || !sameOrigin(request))) return NextResponse.json({message:"Acesso negado."},{status:403});
    const token = request.cookies.get(request.headers.get("X-Plenium-Context") === "operation" ? "nexus_admin_access_token" : "nexus_portal_access_token")?.value;
  if (token && token === request.cookies.get("nexus_portal_access_token")?.value && !await validLease(token).catch(()=>false)) return Response.json({message:"Sessão encerrada."},{status:401});
    if (!URL || !KEY || !token) return NextResponse.json({ message: "Não autorizado." }, { status: 401 });
    let headers = { apikey: KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
    const auth = await fetch(`${URL}/auth/v1/user`, { headers, cache: "no-store" });
    if (!auth.ok) return NextResponse.json({ message: "Sessão inválida." }, { status: 401 });
    const user = await auth.json();
    const p = await fetch(`${URL}/rest/v1/nexus_user_profiles?select=organization_id,active,profile&user_id=eq.${encodeURIComponent(user.id)}&active=eq.true&limit=2`, { headers, cache: "no-store" });
    if (!p.ok) return NextResponse.json({ message: "Perfil indisponível." }, { status: 503 });
    const profiles = institutional ? [] : await p.json();
    const member = Array.isArray(profiles) && profiles.length === 1 ? profiles[0] : null;
    if(!institutional&&!["CLIENT_ADMIN","MANAGER"].includes(member?.profile))return NextResponse.json({message:"Teste restrito à gestão."},{status:403});
    const org = institutional ? OPERATION : member?.organization_id;
    if (!org) return NextResponse.json({ message: "Organização não encontrada." }, { status: 403 });
    const e = await fetch(`${URL}/rest/v1/rpc/nexus_chatbot_entitlement`, { method: "POST", headers, body: JSON.stringify({ p_organization_id: org }), cache: "no-store" });
    if (!e.ok) return NextResponse.json({ message: "Não foi possível validar o contrato." }, { status: 503 });
    const plan = await e.json();
    if (!["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan)) return NextResponse.json({ message: "Chatbot não contratado." }, { status: 403 });
    if (institutional) headers = ctx.headers;
    const c = await fetch(`${URL}/rest/v1/nexus_chatbot_configs?organization_id=eq.${encodeURIComponent(org)}&select=active,welcome_message,closing_message,faq,tone,service_menu&limit=1`, { headers, cache: "no-store" });
    if (!c.ok) return NextResponse.json({ message: "Configuração indisponível." }, { status: 503 });
    const body = await request.json();
    if (typeof body.message !== "string" || body.message.length > 1000) return NextResponse.json({ message: "Mensagem inválida (máximo de 1.000 caracteres)." }, { status: 400 });
    const config = (await c.json())?.[0];
    if (Object.hasOwn(body, 'synthetic_case')) {
      if (!institutional || plan !== 'CHATBOT_AI' || !config?.active || body.public_preview !== true) return NextResponse.json({message:'Acesso negado.'},{status:403});
      const sandbox = await geminiCommercialSandbox({caseId:body.synthetic_case,organizationId:org,planCode:plan,config,base:URL,headers});
      const fallback = sandbox.ai_used ? null : await institutionalCatalogReply({organizationId:org,planCode:plan,config,message:'pl:home',base:URL,headers});
      return NextResponse.json({...fallback,...sandbox,plan,preview:true,sending_enabled:false,credits_debited:false,human_handoff_executed:false});
    }
    const catalog = institutional ? await institutionalCatalogReply({ organizationId: org, planCode: plan, config, message: body.message, base: URL, headers }) : null;
    const rules = catalog || (!institutional && menuReply(config,body.message)) || basicReply(config, body.message);
    const ai = institutional && plan === "CHATBOT_AI" && config?.active && rules.type === "fallback" ? await geminiPreview({ topic: body.message, publicApproved: body.public_preview === true, tone: config.tone, base: URL, headers }) : null;
    const result = ai?.type === "ai" ? ai : institutional && rules.type === "fallback" ? {...rules, reply:"Não encontrei uma resposta confirmada. Para atendimento humano, utilize contato@pleniumgestao.com.br."} : rules;
    const diagnostic = institutional ? ai?.diagnostic : undefined;
    return NextResponse.json({ ...result, plan, ai_used: ai?.type === "ai", ...(diagnostic ? { ai_diagnostic: diagnostic } : {}), preview: true,
      matched_faq: result.type === "faq", requires_human_review: ["fallback","human_requested"].includes(result.type),
      human_handoff_executed: false, sending_enabled: false, credits_debited: false });
  } catch { return NextResponse.json({ message: "Falha ao testar chatbot." }, { status: 500 }); }
}
