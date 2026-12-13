import {drainHandoffAcks} from "../../../../lib/chatbot/handoff-ack.mjs";
import { after } from "next/server";
import { runInstitutionalExecution } from "../../../../lib/chatbot/institutional-execution";
import { automaticDispatchAllowed, dispatchInstitutionalJobs } from "../../../../lib/chatbot/institutional-auto-dispatch";
import { createHmac, createHash, timingSafeEqual } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const response = (body, status) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const safeEqual = (a, b) => {
  const x = Buffer.from(a || "");
  const y = Buffer.from(b || "");
  return x.length === y.length && timingSafeEqual(x, y);
};

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const expected = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
  if (!expected || params.get("hub.mode") !== "subscribe" || !safeEqual(params.get("hub.verify_token"), expected) || !params.get("hub.challenge")) {
    return new Response("Forbidden", { status: 403 });
  }
  return new Response(params.get("hub.challenge"), { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

export async function POST(request) {
  const secret = process.env.META_APP_SECRET;
  const signature = request.headers.get("x-hub-signature-256");
  if (!secret || !/^sha256=[a-f0-9]{64}$/.test(signature || "")) return response({ error: "Unauthorized" }, 401);
  const raw = Buffer.from(await request.arrayBuffer());
  if (raw.length > 1024 * 1024) return response({ error: "Payload too large" }, 413);
  const digest = `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;
  if (!safeEqual(signature, digest)) return response({ error: "Unauthorized" }, 401);

  let payload;
  try { payload = JSON.parse(raw.toString("utf8")); } catch { return response({ error: "Invalid JSON" }, 400); }
  if (payload?.object !== "whatsapp_business_account" || !Array.isArray(payload.entry) || payload.entry.length === 0) {
    return response({ error: "Unexpected event" }, 400);
  }
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) return response({ error: "Storage unavailable" }, 503);
  const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

  try {
    const events = [];
    for (const entry of payload.entry) {
      if (!Array.isArray(entry?.changes) || !entry.changes.length) return response({ error: "Unrecognized changes" }, 422);
      for (const change of entry.changes) {
        const phoneId = change?.value?.metadata?.phone_number_id;
        // Coexistence: WhatsApp Business app outbound echoes are delivered under
        // smb_message_echoes. Keep the same verified signature, tenant resolution,
        // persistence and deduplication as regular messages.
        const supportedField = change?.field === "messages" || change?.field === "smb_message_echoes";
        if (!supportedField || typeof phoneId !== "string" || !/^\d{5,30}$/.test(phoneId)) {
          // Never acknowledge unhandled event shapes as successfully stored.
          return response({ error: "Unsupported event shape" }, 422);
        }
        events.push({ entry, change, phoneId });
      }
    }
    // Resolve tenant on the server; never trust organization information from the payload.
    const ids = [...new Set(events.map((event) => event.phoneId))];
    const owners = new Map();
    for (const phoneId of ids) {
      const lookup = await fetch(`${base}/rest/v1/nexus_meta_whatsapp_connections?select=organization_id,phone_number_id&phone_number_id=eq.${encodeURIComponent(phoneId)}&limit=2`, { headers, cache: "no-store" });
      if (!lookup.ok) { console.error("whatsapp_owner_lookup_failed", lookup.status); return response({ error: "Tenant lookup failed" }, 503); }
      const rows = await lookup.json();
      if (!Array.isArray(rows) || rows.length !== 1 || !rows[0]?.organization_id) {
        console.error("whatsapp_owner_not_resolved", { count: Array.isArray(rows) ? rows.length : -1 });
        return response({ error: "Tenant not linked" }, 503);
      }
      owners.set(phoneId, rows[0].organization_id);
    }
    // Each change is independently deduplicated, even if Meta retries a batch.
    const records = events.map(({ entry, change, phoneId }) => ({
      organization_id: owners.get(phoneId),
      phone_number_id: phoneId,
      waba_id: String(entry.id || ""),
      event_hash: createHash("sha256").update(JSON.stringify({ entry_id: entry.id, change })).digest("hex"),
      event_payload: { object: payload.object, entry: [{ id: entry.id, changes: [change] }] },
      processing_status: "received",
    }));
    const stored = await fetch(`${base}/rest/v1/nexus_whatsapp_webhook_events?on_conflict=event_hash`, {
      method: "POST", cache: "no-store",
      headers: { ...headers, Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify(records),
    });
    if (!stored.ok) {
      console.error("whatsapp_event_persist_failed", { status: stored.status });
      return response({ error: "Event persistence failed" }, 503);
    }
    const clientInbound=records.filter(r=>
      !(r.organization_id==="11de735a-4dfb-4b8d-b817-bda83d6df03a"&&r.phone_number_id==="1453993444467017") &&
      r.event_payload.entry.some(e=>e.changes.some(c=>c.field==="messages"&&c.value?.messages?.length))
    );
    for(const {event_hash} of clientInbound){
      const routed=await fetch(`${base}/rest/v1/rpc/nexus_chatbot_route_client_event`,{
        method:"POST",headers,cache:"no-store",signal:AbortSignal.timeout(5000),body:JSON.stringify({event_key:event_hash}),
      });
      if(!routed.ok)return response({error:"Human routing temporarily unavailable"},503);
    }
    if(clientInbound.length)after(async()=>{
      try{
        const results=await drainHandoffAcks({channels:[...new Set(clientInbound.map(r=>r.phone_number_id))]});
        if(results.includes("needs_review"))console.warn("whatsapp_handoff_ack_requires_review");
      }catch{console.warn("whatsapp_handoff_ack_unavailable");}
    });
    // Optional admission only; does not send or debit. Off until SQL migration
    // and tenant controls are confirmed. Event persistence remains unchanged.
    const admissionEnabled = process.env.CHATBOT_INBOUND_QUEUE_ADMISSION_ENABLED === "true";
    console.info("whatsapp_inbound_admission_gate", { enabled: admissionEnabled, storedEvents: records.length });
    if (admissionEnabled) {
      // Second, independent admission gate: an explicit allowlist of Meta phone
      // number IDs. Missing/invalid/empty allowlist fails closed. This only
      // creates queue jobs; it never claims jobs, sends messages or debits wallets.
      const rawAllowlist = process.env.CHATBOT_INBOUND_ADMISSION_ALLOWED_PHONE_IDS || "";
      const allowedIds = rawAllowlist.split(",").map((id) => id.trim()).filter(Boolean);
      const allowlistValid = allowedIds.length > 0 &&
        allowedIds.length <= 20 && allowedIds.every((id) => /^\d{5,30}$/.test(id));
      if (!allowlistValid) {
        console.warn("whatsapp_inbound_admission_allowlist_missing_or_invalid");
      } else {
        const allowlist = new Set(allowedIds);
        const eligible = records.filter((r) =>
          allowlist.has(r.phone_number_id) &&
          r.event_payload.entry.some((e) => e.changes.some((c) =>
            c.field === "messages" && Array.isArray(c.value?.messages) &&
            c.value.messages.length > 0
          ))
        );
        // Bound admission workload; fail closed for oversized webhook batches.
        const messageCount = eligible.reduce((count, r) => count +
          r.event_payload.entry.reduce((n, e) => n + e.changes.reduce((m, c) =>
            m + (c.field === "messages" && Array.isArray(c.value?.messages) ? c.value.messages.length : 0), 0), 0), 0);
        console.info("whatsapp_inbound_admission_selection", { eligibleEvents: eligible.length, messageCount });
        if (messageCount > 25) {
          console.warn("whatsapp_inbound_admission_batch_too_large");
        } else if (eligible.length) {
          console.info("whatsapp_inbound_admission_rpc_start", { eventCount: eligible.length });
          const admitted = await fetch(`${base}/rest/v1/rpc/nexus_chatbot_inbound_admit_hashes`, {
            method: "POST", cache: "no-store", headers,
            body: JSON.stringify({ p_event_hashes: eligible.map((r) => r.event_hash) })
          });
          if (!admitted.ok) {
            console.error("whatsapp_inbound_queue_admission_failed", admitted.status);
            return response({ error: "Inbound admission unavailable" }, 503);
          }
          const result = await admitted.json();
          const summary = Array.isArray(result) ? result[0] : result;
          if (!summary || ![summary.inserted, summary.already_present, summary.skipped].every(n => Number.isInteger(n) && n >= 0)) {
            console.error("whatsapp_inbound_admission_invalid_result");
            return response({ error: "Inbound admission unavailable" }, 503);
          }
          console.info("whatsapp_inbound_admission_result", { inserted: summary.inserted, alreadyPresent: summary.already_present, skipped: summary.skipped });
          if (automaticDispatchAllowed(process.env, eligible, summary.inserted)) {
            after(async () => {
              try {
                await dispatchInstitutionalJobs({run:runInstitutionalExecution, inserted:summary.inserted,
                  log:result=>console.info("whatsapp_institutional_auto_result", result)});
              } catch {
                console.error("whatsapp_institutional_auto_requires_review");
              }
            });
          }
        }
      }
    }
    return response({ received: true }, 200);
  } catch {
    console.error("whatsapp_webhook_unexpected_error");
    return response({ error: "Temporary processing failure" }, 503);
  }
}
