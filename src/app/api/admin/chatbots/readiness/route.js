export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

// ROOT-only, strictly read-only. Never returns token material, changes status, or sends messages.
export async function GET(request) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const token = request.cookies.get("nexus_admin_access_token")?.value;
  if (!base || !pub || !service) return json({ error: "Service unavailable" }, 503);
  if (!token) return json({ error: "Unauthorized" }, 401);
  const userHeaders = { apikey: pub, Authorization: `Bearer ${token}` };
  const adminHeaders = { apikey: service, Authorization: `Bearer ${service}` };
  try {
    const identity = await fetch(`${base}/auth/v1/user`, { headers: userHeaders, cache: "no-store" });
    if (!identity.ok) return json({ error: "Unauthorized" }, 401);
    const user = await identity.json();
    if (!user?.id) return json({ error: "Unauthorized" }, 401);
    const profileRes = await fetch(`${base}/rest/v1/nexus_user_profiles?select=profile,active,organization_id&user_id=eq.${encodeURIComponent(user.id)}&active=eq.true`, { headers: adminHeaders, cache: "no-store" });
    if (!profileRes.ok) return json({ error: "Authorization unavailable" }, 503);
    const profiles = await profileRes.json();
    if (!Array.isArray(profiles) || !profiles.some(p => p.profile === "NEXUS_ROOT" && p.active === true && p.organization_id === "7ca2ee92-6b12-4f54-ba7b-986bab2f9434")) return json({ error: "Forbidden" }, 403);
    const org = new URL(request.url).searchParams.get("organization_id");
    if (!org || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(org)) return json({ error: "Invalid organization" }, 400);
    const encodedOrg = encodeURIComponent(org);
    const [connRes, configRes, walletRes, planRes] = await Promise.all([
      fetch(`${base}/rest/v1/nexus_meta_whatsapp_connections?organization_id=eq.${encodedOrg}&select=id,waba_id,phone_number_id,connection_status,credential_reference,connected_at`, { headers: adminHeaders, cache: "no-store" }),
      fetch(`${base}/rest/v1/nexus_chatbot_configs?organization_id=eq.${encodedOrg}&select=active&limit=2`, { headers: adminHeaders, cache: "no-store" }),
      fetch(`${base}/rest/v1/nexus_chatbot_message_wallets?organization_id=eq.${encodedOrg}&select=plan_code,cycle_start,cycle_end,included_remaining,prepaid_remaining&limit=2`, { headers: adminHeaders, cache: "no-store" }),
      fetch(`${base}/rest/v1/rpc/nexus_chatbot_entitlement`, { method: "POST", headers: { ...adminHeaders, "Content-Type": "application/json" }, body: JSON.stringify({ p_organization_id: org }), cache: "no-store" }),
    ]);
    if (![connRes, configRes, walletRes, planRes].every(r => r.ok)) return json({ error: "Readiness lookup unavailable" }, 503);
    const [connections, configs, wallets, plan] = await Promise.all([connRes.json(), configRes.json(), walletRes.json(), planRes.json()]);
    if (!Array.isArray(connections) || !Array.isArray(configs) || !Array.isArray(wallets)) return json({ error: "Unexpected database response" }, 503);
    if (wallets.length > 1 || configs.length > 1) return json({error:"Ambiguous configuration"},503);
    const wallet = wallets[0] || null;
    const institutional = org === "11de735a-4dfb-4b8d-b817-bda83d6df03a";
    let contractActive = false;
    if (["CHATBOT_BASIC", "CHATBOT_AI"].includes(wallet?.plan_code)) {
      const r = await fetch(`${base}/rest/v1/rpc/nexus_chatbot_has_active_contract`, {method:"POST",headers:{...adminHeaders,"Content-Type":"application/json"},body:JSON.stringify({p_organization_id:org,p_plan_code:wallet.plan_code}),cache:"no-store"});
      if (!r.ok) return json({error:"Contract verification unavailable"},503);
      const value = await r.json();
      if (typeof value !== "boolean") return json({error:"Invalid contract response"},503);
      contractActive = value;
    }
    const processorConfigured = institutional && connections.some(c=>c.phone_number_id === "1453993444467017" && c.connection_status === "active" && c.credential_reference) &&
      process.env.CHATBOT_PILOT_ORGANIZATION_ID === org && process.env.CHATBOT_PILOT_PHONE_NUMBER_ID === "1453993444467017" &&
      ["CHATBOT_INSTITUTIONAL_AUTO_ENABLED","CHATBOT_PILOT_EXECUTION_ENABLED","CHATBOT_PILOT_FINANCIAL_MUTATIONS_APPROVED","CHATBOT_PILOT_META_SENDS_APPROVED","CHATBOT_INBOUND_QUEUE_ADMISSION_ENABLED"].every(k=>process.env[k]==="true") &&
      Boolean(process.env.CHATBOT_INBOUND_ADMISSION_ALLOWED_PHONE_IDS?.split(",").map(x=>x.trim()).includes("1453993444467017"));
    const today = new Date().toISOString().slice(0, 10);
    const validPlan = ["CHATBOT_BASIC", "CHATBOT_AI"].includes(plan);
    const walletValid = Boolean(wallet && contractActive && wallet.cycle_start <= today && today < wallet.cycle_end && (wallet.included_remaining > 0 || wallet.prepaid_remaining > 0));
    return json({
      mode: "read_only", organization_id: org, sending_enabled: false, database_modified: false,
      institutional, processor_configured: processorConfigured, contract_active: contractActive, entitlement_plan: validPlan ? plan : "NONE", wallet_plan: wallet?.plan_code || null, chatbot_config_active: configs[0]?.active === true,
      wallet: { exists: Boolean(wallet), plan_matches: Boolean(wallet && wallet.plan_code === plan), cycle_current: Boolean(wallet && wallet.cycle_start <= today && today < wallet.cycle_end), credits_available: Boolean(wallet && (wallet.included_remaining > 0 || wallet.prepaid_remaining > 0)), eligible: walletValid },
      connections: connections.map(c => ({ id: c.id, waba_id: c.waba_id, phone_number_id: c.phone_number_id, status: c.connection_status, credential_linked: Boolean(c.credential_reference), connected_at: c.connected_at })),
      ready_for_automated_processing: false,
      next_blockers: [
        ...(!connections.some(c => c.connection_status === "active" && c.credential_reference) ? ["connection_not_active"] : []),
        ...(!contractActive ? ["contract_inactive"] : []),
        ...(configs[0]?.active !== true ? ["chatbot_inactive"] : []),
        ...(!walletValid ? ["wallet_unavailable"] : []),
        ...(!processorConfigured ? [institutional ? "outbound_processor_not_enabled" : "external_processor_not_homologated"] : [])
      ]
    });
  } catch {
    return json({ error: "Readiness unavailable" }, 503);
  }
}
