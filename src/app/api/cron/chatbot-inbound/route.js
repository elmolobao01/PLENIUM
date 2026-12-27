import { menuReply } from "../../../../lib/chatbot/service-menu.mjs";
import { basicReply } from "../../portal/chatbot/basic-engine";
import { checkHumanPauseBeforeMetaSend } from "../../../../lib/chatbot/human-pause-send-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const json = (value, status = 200) => Response.json(value, { status, headers: { "Cache-Control": "no-store" } });

// Safe inspection only: no database mutations, Meta sends or wallet debits.
// Production sending requires atomic event claiming, tenant-specific credential
// retrieval, delivery reconciliation and refund semantics first.
export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return json({ error: "Unauthorized" }, 401);
  return inspectInboundDryRun();
}

// Shared, read-only inspection. Only invoke from an independently authenticated
// server-side route; never expose this function through an unauthenticated API.
export async function inspectInboundDryRun() {
  // Explicit allowlist: homologation is restricted to one Meta phone ID.
  // Never process customer phones from this diagnostic route.
  const testPhoneId = process.env.CHATBOT_HOMOLOGATION_PHONE_NUMBER_ID;
  if (!testPhoneId || !/^\d{5,30}$/.test(testPhoneId)) return json({ error: "Homologation phone not configured" }, 503);
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) return json({ error: "Service unavailable" }, 503);
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  const rest = (table, query) => `${base}/rest/v1/${table}?${query}`;
  const get = async (url) => {
    const r = await fetch(url, { headers, cache: "no-store" });
    if (!r.ok) throw new Error(`read_failed_${r.status}`);
    return r.json();
  };
  // Contract verification mirrors the already homologated tenant-processing preview.
  // Fail closed on ambiguous, missing or truncated contract relations.
  const resolvePlan = async (organizationId) => {
    const org = encodeURIComponent(organizationId);
    const rows = async (path) => {
      const data = await get(`${base}/rest/v1/${path}`);
      if (!Array.isArray(data)) throw new Error("contract_rows_invalid");
      return data;
    };
    const clients = await rows(`nexus_clients?select=id,status&organization_id=eq.${org}&limit=101`);
    if (clients.length >= 101) throw new Error("clients_truncated");
    const ids = clients.map(c => c.id);
    if (!ids.length) return "NONE";
    const contracts = await rows(`nexus_contracts?select=id,client_id,status,start_date,end_date&client_id=in.(${ids.join(",")})&limit=501`);
    if (contracts.length >= 501) throw new Error("contracts_truncated");
    const contractIds = contracts.map(c => c.id);
    if (!contractIds.length) return "NONE";
    const items = await rows(`nexus_contract_items?select=contract_id,product_id&contract_id=in.(${contractIds.join(",")})&limit=1001`);
    if (items.length >= 1001) throw new Error("items_truncated");
    const productIds = [...new Set(items.map(i => i.product_id))];
    const products = productIds.length ? await rows(`nexus_products?select=id,code,active&id=in.(${productIds.join(",")})&limit=1001`) : [];
    if (products.length !== productIds.length) throw new Error("products_incomplete");
    const productsById = new Map(products.map(x => [x.id, x]));
    const codes = new Map();
    for (const item of items) {
      const product = productsById.get(item.product_id);
      if (!product) throw new Error("missing_product");
      if (["CHATBOT_BASIC", "CHATBOT_AI"].includes(product.code)) {
        if (!codes.has(item.contract_id)) codes.set(item.contract_id, new Set());
        codes.get(item.contract_id).add(product.code);
      }
    }
    const clientsById = new Map(clients.map(c => [c.id, c]));
    const today = new Date().toISOString().slice(0, 10);
    const active = contracts.filter(c =>
      String(clientsById.get(c.client_id)?.status).toLowerCase() === "active" &&
      ["active", "ativo"].includes(String(c.status).toLowerCase()) &&
      c.start_date && c.start_date <= today && (!c.end_date || c.end_date >= today)
    );
    const basic = active.filter(c => codes.get(c.id)?.has("CHATBOT_BASIC")).length;
    const standard = active.filter(c => codes.get(c.id)?.has("CHATBOT_AI")).length;
    return basic === 1 && standard === 0 ? "CHATBOT_BASIC" :
      standard === 1 && basic === 0 ? "CHATBOT_AI" : "NONE";
  };
  try {
    const events = await get(rest("nexus_whatsapp_webhook_events", `select=id,organization_id,phone_number_id,event_payload&processing_status=eq.received&phone_number_id=eq.${encodeURIComponent(testPhoneId)}&order=received_at.asc&limit=50`));
    if (!Array.isArray(events)) throw new Error("invalid_events");
    const tenants = new Map();
    const decisions = [];
    const seenMessageIds = new Set();
    for (const event of events) {
      const org = event.organization_id;
      if (!org) { decisions.push({ event_id: event.id, reason: "missing_organization" }); continue; }
      if (!tenants.has(org)) {
        const encoded = encodeURIComponent(org);
        const [connections, configs, wallets, entitlement] = await Promise.all([
          get(rest("nexus_meta_whatsapp_connections", `select=phone_number_id,connection_status,credential_reference&organization_id=eq.${encoded}`)),
          get(rest("nexus_chatbot_configs", `select=active,welcome_message,closing_message,faq,service_menu&organization_id=eq.${encoded}&limit=1`)),
          get(rest("nexus_chatbot_message_wallets", `select=plan_code,cycle_start,cycle_end,included_remaining,prepaid_remaining&organization_id=eq.${encoded}&limit=1`)),
          resolvePlan(org),
        ]);
        tenants.set(org, { connections, config: configs?.[0], wallet: wallets?.[0], entitlement });
      }
      const { connections, config, wallet, entitlement } = tenants.get(org);
      const linked = Array.isArray(connections) && connections.some(c => c.phone_number_id === event.phone_number_id && c.connection_status === "active" && c.credential_reference);
      const today = new Date().toISOString().slice(0, 10);
      const validWallet = wallet && wallet.plan_code === entitlement && wallet.cycle_start <= today && today < wallet.cycle_end && (wallet.included_remaining > 0 || wallet.prepaid_remaining > 0);
      const changes = event.event_payload?.entry?.flatMap(e => Array.isArray(e.changes) ? e.changes : []) || [];
      const messages = changes.flatMap(c => Array.isArray(c.value?.messages) ? c.value.messages : []);
      if (!messages.length) { decisions.push({ event_id: event.id, reason: "no_incoming_messages" }); continue; }
      for (const message of messages.slice(0, 20)) {
        // One inbound message must never be processed twice, even if it appears
        // in multiple persisted webhook envelopes.
        if (!message?.id) {
          decisions.push({ event_id: event.id, reason: "missing_message_id" });
          continue;
        }
        if (seenMessageIds.has(message.id)) {
          decisions.push({ event_id: event.id, message_id_present: true, reason: "duplicate_message_id" });
          continue;
        }
        seenMessageIds.add(message.id);
        const body = message?.type === "text" ? message.text?.body : null;
        const result = typeof body === "string" ? (menuReply(config, body) || basicReply(config, body)) : null;
        // Per-message persistent gate, scoped by organization + Meta number + contact.
        // Fail closed when the pause lookup is unavailable, malformed or ambiguous.
        const pause = await checkHumanPauseBeforeMetaSend({
          organizationId: org,
          phoneNumberId: event.phone_number_id,
          contactPhone: message.from,
        });
        const pauseBlocked = !pause.allow;
        const reason = pauseBlocked ? pause.reason : !linked ? "connection_not_active" : !["CHATBOT_BASIC", "CHATBOT_AI"].includes(entitlement) ? "contract_inactive" : !config?.active ? "chatbot_inactive" : !validWallet ? "wallet_unavailable" : !body ? "unsupported_message_type" : !result?.reply ? "no_rule_reply" : "eligible_for_future_processor";
        decisions.push({ event_id: event.id, message_id_present: Boolean(message?.id), reason, response_type: result?.type || null });
      }
    }
    const reason_counts = decisions.reduce((acc, d) => {
      acc[d.reason] = (acc[d.reason] || 0) + 1;
      return acc;
    }, {});
    return json({ mode: "dry_run", scope: "single_homologation_phone", sending_enabled: false, database_modified: false, credits_debited: false, events_scanned: events.length, pause_check: "per_message_persistent_fail_closed", pause_source: "nexus_chatbot_human_pauses", reason_counts, decisions, contract_source: "tenant_scoped_contracts_read_only", idempotency_scope: "single_dry_run_invocation", production_ready: false });
  } catch (error) {
    console.error("chatbot_inbound_dry_run_failed", error?.message || "unknown");
    return json({ error: "Inbound inspection unavailable" }, 503);
  }
}
