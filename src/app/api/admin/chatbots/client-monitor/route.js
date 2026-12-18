import {displayStates} from "../../../../../lib/chatbot/automation-state.mjs";
import {trace,describe,dispatchLabel} from "../../../../../lib/chatbot/message-trace.mjs";
import {dispatchState} from "../../../../../lib/chatbot/meta-commercial.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const respond = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request) {
  const url = new URL(request.url);
  const org = url.searchParams.get("organization_id");
  if (!org || !uuid.test(org)) return respond({ error: "Invalid organization_id" }, 400);
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const token = request.cookies.get("nexus_admin_access_token")?.value;
  if (!base || !pub || !service) return respond({ error: "Service unavailable" }, 503);
  if (!token) return respond({ error: "Unauthorized" }, 401);
  const admin = { apikey: service, Authorization: `Bearer ${service}` };
  const user = { apikey: pub, Authorization: `Bearer ${token}` };
  try {
    const identity = await fetch(`${base}/auth/v1/user`, { headers: user, cache: "no-store" });
    if (!identity.ok) return respond({error:"Authentication"},[401,403].includes(identity.status)?401:503);
    const who = await identity.json();
    if (!who?.id) return respond({ error: "Unauthorized" }, 401);
    const p = await fetch(`${base}/rest/v1/nexus_user_profiles?select=profile,active&user_id=eq.${encodeURIComponent(who.id)}&active=eq.true`, { headers: admin, cache: "no-store" });
    if (!p.ok) return respond({ error: "Authorization unavailable" }, 503);
    const profiles = await p.json();
    if (!Array.isArray(profiles) || !profiles.some(x => x.profile === "NEXUS_ROOT" && x.active === true))
      return respond({ error: "Forbidden" }, 403);

    const enc = encodeURIComponent(org);
    const query = (table, select, extra = "") => `${base}/rest/v1/${table}?organization_id=eq.${enc}&select=${select}${extra}`;
    const endpoints = [
      query("nexus_meta_whatsapp_connections", "phone_number_id,connection_status,credential_reference"),
      query("nexus_chatbot_configs", "active,faq", "&limit=1"),
      query("nexus_chatbot_message_wallets", "plan_code,cycle_start,cycle_end,included_remaining,prepaid_remaining", "&limit=1"),
      query("nexus_chatbot_outbound_operations", "status", "&limit=1000"),
      query("nexus_chatbot_human_pauses", "pause_until", "&limit=1000"),
      query("nexus_whatsapp_webhook_events", "processing_status,received_at", "&order=received_at.desc&limit=100")
    ];
    const parts=await Promise.all(endpoints.map(async endpoint=>{
      try{const r=await fetch(endpoint,{headers:admin,cache:"no-store",signal:AbortSignal.timeout(6000)});
       if(r.ok){const data=await r.json();if(Array.isArray(data))return data}
      }catch{}
      return null;
    }));
    const [connections,configs,wallets,ops,pauses,events]=parts.map(p=>p||[]);
    const missing=["Conexões","Configuração","Carteira","Operações","Pausas","Eventos"].filter((_,i)=>!parts[i]);
    if(missing.length===parts.length)return respond({error:"Monitoring unavailable"},503);
    if(ops.length>=1000||pauses.length>=1000)missing.push("Amostra limitada a 1.000 registros");
    const now = Date.now();
    const today = new Date().toISOString().slice(0, 10);
    const wallet = wallets[0] || null;
    const config = configs[0] || null;
    const statusCounts = ops.reduce((acc, x) => { acc[x.status] = (acc[x.status] || 0) + 1; return acc; }, {});
    const eventCounts = events.reduce((acc, x) => { const k = x.processing_status || "unknown"; acc[k] = (acc[k] || 0) + 1; return acc; }, {});
    const alerts = [];
    if (!connections.some(x => x.connection_status === "active" && Boolean(x.credential_reference))) alerts.push("connection_not_active");
    if (config?.active !== true) alerts.push("chatbot_inactive");
    const faq = Array.isArray(config?.faq) ? config.faq : [];
    const validFaq = faq.filter(item => item && typeof item.question === "string" && item.question.trim() && typeof item.answer === "string" && item.answer.trim());
    if (config?.active === true && validFaq.length === 0) alerts.push("active_chatbot_without_faq");
    if (faq.length !== validFaq.length) alerts.push("faq_entries_invalid");
    if (!wallet) alerts.push("wallet_missing");
    else {
      if (!(wallet.cycle_start <= today && today < wallet.cycle_end)) alerts.push("wallet_cycle_inactive");
      if ((wallet.included_remaining || 0) + (wallet.prepaid_remaining || 0) <= 0) alerts.push("wallet_empty");
    }
    if(wallet && (wallet.included_remaining||0)+(wallet.prepaid_remaining||0)>0 && (wallet.included_remaining||0)+(wallet.prepaid_remaining||0)<=100) alerts.push("wallet_low");
    if ((statusCounts.failed||0)>0) alerts.push("outbound_failed");
    if ((statusCounts.uncertain || 0) > 0) alerts.push("outbound_uncertain_requires_reconciliation");
    if ((statusCounts.reserved || 0) > 0) alerts.push("outbound_reserved_review");
    let contract = { status: "unknown" };
    if (["CHATBOT_BASIC", "CHATBOT_AI"].includes(wallet?.plan_code)) {
      try {
        const check = await fetch(`${base}/rest/v1/rpc/nexus_chatbot_has_active_contract`, {method:"POST",headers:{...admin,"Content-Type":"application/json"},body:JSON.stringify({p_organization_id:org,p_plan_code:wallet.plan_code}),cache:"no-store"});
        if(check.ok) { const value=await check.json(); if(typeof value==="boolean") contract={status:value?"active":"inactive"}; }
      } catch { /* unavailable is not inactive */ }
    }
    if(contract.status==="inactive")alerts.push("contract_inactive");
    if(contract.status==="unknown")alerts.push("contract_unknown");
    const [activePauses,rows]=await Promise.all([
      fetch(base+"/rest/v1/rpc/nexus_chatbot_active_pause_count",{method:"POST",headers:{...admin,"Content-Type":"application/json"},cache:"no-store",body:JSON.stringify({p_org:org}),signal:AbortSignal.timeout(4500)}).then(r=>r.ok?r.json():null).catch(()=>null),
      trace({base,headers:admin,organizationId:org,actor:who.id}).catch(()=>null)
    ]);
    if(!Number.isInteger(activePauses))missing.push("Pausas ativas");
    const states=await displayStates({base,headers:admin,organizationId:org},(rows||[]).map(r=>({channel:r.channel_id,mid:r.mid})));
    if(states.some(s=>s.code==='unknown'))missing.push('Estado atual da automação');
    if(!rows)missing.push("Rastreamento individual");
    return respond({
      missing,trace:rows?.map((row,i)=>({...describe(row),job:row.job,automation:states[i]})),
      contract,
      mode: "root_client_monitor_read_only", organization_id: org,
      connections: await Promise.all(connections.map(async x => ({ phone_number_id: x.phone_number_id, status: x.connection_status, dispatch:dispatchLabel(await dispatchState(org,x.phone_number_id)), credential_linked: Boolean(x.credential_reference) }))),
      chatbot: { configured: Boolean(config), active: config?.active === true, faq_entries: faq.length, valid_faq_entries: validFaq.length, faq_ready: validFaq.length > 0 },
      wallet: wallet ? { plan_code: wallet.plan_code, cycle_start: wallet.cycle_start, cycle_end: wallet.cycle_end, included_remaining: wallet.included_remaining, prepaid_remaining: wallet.prepaid_remaining } : { exists: false },
      outbound_operations: statusCounts,
      human_pauses: { total: pauses.length, active: Number.isInteger(activePauses)?activePauses:null },
      recent_webhooks: { sampled: events.length, by_processing_status: eventCounts, last_received_at: events[0]?.received_at || null },
      alerts:alerts.filter(k=>!((!parts[0]&&k.startsWith("connection"))||(!parts[1]&&k.startsWith("chatbot"))||(!parts[2]&&k.startsWith("wallet")))),
      diagnostics_complete: false,
      diagnostics_limitations: ["No Meta delivery verification", "Last 100 webhook events only", "Contract check limited to wallet plan", "No automatic remediation"],
      sending_enabled: false, database_modified: false, credits_debited: false, meta_called: false
    });
  } catch (e) {
    console.error("client_monitor_failed", e?.message || "unknown");
    return respond({ error: "Monitoring unavailable" }, 503);
  }
}
