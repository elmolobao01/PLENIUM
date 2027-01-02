import {db,diagnosis} from "../../../../lib/chatbot/meta-commercial.mjs";
import {drainHandoffAcks} from "../../../../lib/chatbot/handoff-ack.mjs";
import { after } from "next/server.js";
import {dispatchRecords,fresh} from "../../../../lib/chatbot/production-dispatch.mjs";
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
  if (raw.length > 4 * 1024 * 1024) return response({ error: "Payload too large" }, 413);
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
        if(change?.field==="account_update"){
          if(change.value?.event==="PARTNER_REMOVED"){
            const waba=String(change.value.waba_info?.waba_id||entry.id);
            if(!/^\d{5,30}$/.test(waba))return response({},422);
            const links=await db("nexus_meta_whatsapp_connections?waba_id=eq."+waba+"&commercial_mode=not.is.null&select=id,revision,requested_at,review_state",undefined,"GET");
            for(const c of links){
              if(c.review_state==="invalid"||Number(entry.time)*1000<Date.parse(c.requested_at)-1000)continue;
              await db("rpc/nexus_meta_review",{p_id:c.id,p_revision:c.revision,p_actor:null,p_action:"removed",p_reason:null});
            }
          }
          continue;
        }
        const phoneId = change?.value?.metadata?.phone_number_id;
        // Coexistence: WhatsApp Business app outbound echoes are delivered under
        // smb_message_echoes. Keep the same verified signature, tenant resolution,
        // persistence and deduplication as regular messages.
        const supportedField = change?.field === "messages" || ["smb_message_echoes","history","smb_app_state_sync"].includes(change?.field);
        if (!supportedField || typeof phoneId !== "string" || !/^\d{5,30}$/.test(phoneId)) {
          // Never acknowledge unhandled event shapes as successfully stored.
          return response({ error: "Unsupported event shape" }, 422);
        }
        events.push({ entry, change, phoneId });
      }
    }
    // Resolve tenant on the server; never trust organization information from the payload.
    if(!events.length)return response({received:true},200);
    const ids = [...new Set(events.map((event) => event.phoneId))];
    const owners = new Map();
    for (const phoneId of ids) {
      const lookup = await fetch(`${base}/rest/v1/nexus_meta_whatsapp_connections?select=organization_id,phone_number_id,waba_id,commercial_mode,review_state,portal_mode&phone_number_id=eq.${encodeURIComponent(phoneId)}&limit=2`, { headers, cache: "no-store" });
      if (!lookup.ok) { console.error("whatsapp_owner_lookup_failed", lookup.status); return response({ error: "Tenant lookup failed" }, 503); }
      const rows = await lookup.json();
      if (!Array.isArray(rows) || rows.length !== 1 || !rows[0]?.organization_id) {
        console.error("whatsapp_owner_not_resolved", { count: Array.isArray(rows) ? rows.length : -1 });
        return response({ error: "Tenant not linked" }, 503);
      }
      if(events.some(e=>e.phoneId===phoneId&&String(e.entry.id)!==rows[0].waba_id))return response({error:"Account mismatch"},403);
      owners.set(phoneId, rows[0]);
    }
    // Each change is independently deduplicated, even if Meta retries a batch.
    for(const {change,phoneId} of events){
      if(change.field!=="smb_message_echoes")continue;
      const echoes=change.value.message_echoes;
      if(!Array.isArray(echoes)||!echoes.length||echoes.length>100||echoes.some(m=>!/^\d{7,20}$/.test(m?.to)||typeof m.id!=="string"||!m.id||m.id.length>255))return response({},422);
      const org=owners.get(phoneId).organization_id;
      const own=new Set();
      for(const m of echoes){
        const mid=encodeURIComponent('"'+m.id.replace(/["\\]/g,"\\$&")+'"');
        const [ops,inbox]=await Promise.all([
          db("nexus_chatbot_outbound_operations?organization_id=eq."+org+"&meta_message_id=eq."+mid+"&select=id&limit=1",undefined,"GET"),
          db("nexus_chatbot_inbox_messages?organization_id=eq."+org+"&channel=eq."+phoneId+"&meta_id=eq."+mid+"&select=direction,human_actor&limit=1",undefined,"GET")
        ]);
        if(ops.length||inbox.some(x=>x.direction==="automatic"||x.human_actor))own.add(m.id);
      }
      change.value.message_echoes=echoes.filter(m=>!own.has(m.id));
    }
    const records = events.filter(({phoneId})=>owners.get(phoneId).portal_mode!=="detached").filter(({change})=>change.field!=="smb_message_echoes"||change.value.message_echoes.length).map(({ entry, change, phoneId }) => ({
      organization_id: owners.get(phoneId).organization_id,
      phone_number_id: phoneId,
      waba_id: String(entry.id || ""),
      event_hash: createHash("sha256").update(JSON.stringify({ entry_id: entry.id, change })).digest("hex"),
      event_payload: { object: payload.object, entry: [{ id: entry.id, changes: [change] }] },
      processing_status: "received",
    }));
    if(!records.length)return response({received:true},200);
    const stored = await fetch(`${base}/rest/v1/nexus_whatsapp_webhook_events?on_conflict=event_hash`, {
      method: "POST", cache: "no-store",
      headers: { ...headers, Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify(records),
    });
    if (!stored.ok) {
      console.error("whatsapp_event_persist_failed", { status: stored.status });
      return response({ error: "Event persistence failed" }, 503);
    }
    const live=records.filter(r=>{
      const c=owners.get(r.phone_number_id);
      return !c.commercial_mode||(c.review_state==="approved"&&process.env.CHATBOT_COMMERCIAL_CHANNELS_ENABLED==="true");
    });
    if(records.some(x=>x.event_payload.entry.some(e=>e.changes.some(c=>c.value?.statuses?.length))))after(async()=>{await db('rpc/plenium_meta_capture_costs',{}).catch(()=>console.warn('meta_cost_capture_pending'))});
    const clientInbound=live.filter(r=>
      r.event_payload.entry.some(e=>e.changes.some(c=>c.field==="messages"&&c.value?.messages?.length))
    );
    for(const {event_hash,event_payload} of clientInbound){
      if(!event_payload.entry.some(e=>e.changes.some(ch=>ch.value?.messages?.some(m=>fresh(m)))))continue;
      const routed=await fetch(`${base}/rest/v1/rpc/nexus_chatbot_route_client_event`,{
        method:"POST",headers,cache:"no-store",signal:AbortSignal.timeout(5000),body:JSON.stringify({event_key:event_hash}),
      });
      if(!routed.ok)return response({error:"Human routing temporarily unavailable"},503);
    }
    if(clientInbound.length)after(async()=>{
      try{
        const results=await drainHandoffAcks({recentOnly:true,channels:[...new Set(clientInbound.map(r=>r.phone_number_id))]});
        if(results.includes("needs_review"))console.warn("whatsapp_handoff_ack_requires_review");
      }catch{console.warn("whatsapp_handoff_ack_unavailable");}
    });
    // Admission and execution require independent authorizations.
    const admissionEnabled = process.env.CHATBOT_INBOUND_QUEUE_ADMISSION_ENABLED === "true";
    console.info("whatsapp_inbound_admission_gate", { enabled: admissionEnabled, storedEvents: records.length });
    if (admissionEnabled && clientInbound.length) {
      // Os canais legados usam a lista. Canais comerciais exigem aprovação e diagnóstico atual.
      const rawAllowlist = process.env.CHATBOT_INBOUND_ADMISSION_ALLOWED_PHONE_IDS || "";
      const allowedIds = rawAllowlist.split(",").map((id) => id.trim()).filter(Boolean);
      const allowlistValid = allowedIds.length > 0 &&
        allowedIds.every((id) => /^\d{5,30}$/.test(id));
      const approved=new Set();
      for(const id of new Set(clientInbound.map(x=>x.phone_number_id))){
        const c=owners.get(id);
        if(c.commercial_mode&&c.review_state==="approved"&&process.env.CHATBOT_COMMERCIAL_CHANNELS_ENABLED==="true"){
          const d=await diagnosis(c.organization_id,id);
          if(!d.id)return response({error:"Admission unavailable"},503);
          if(d.sending_enabled)approved.add(id);
        }
      }
      if (!allowlistValid && !approved.size) {
        console.warn("whatsapp_inbound_admission_allowlist_missing_or_invalid");
      } else {
        const allowlist = new Set(allowlistValid?allowedIds:[]);
        const eligible = live.filter((r) =>
          owners.get(r.phone_number_id).portal_mode!=="paused" && (owners.get(r.phone_number_id).commercial_mode?approved.has(r.phone_number_id):allowlist.has(r.phone_number_id)) &&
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
        for(let offset=0;offset<eligible.length;offset+=25){
          const batch=eligible.slice(offset,offset+25);
          console.info("whatsapp_inbound_admission_rpc_start", { eventCount: batch.length });
          const admitted = await fetch(`${base}/rest/v1/rpc/nexus_chatbot_inbound_admit_hashes`, {
            method: "POST", cache: "no-store", headers,
            body: JSON.stringify({ p_event_hashes: batch.map((r) => r.event_hash) })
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
        }
        if(eligible.length)after(async()=>{
          try {console.info('whatsapp_dispatch_summary',await dispatchRecords(eligible))}
          catch {console.error('whatsapp_dispatch_review')}
        });
      }
    }
    return response({ received: true }, 200);
  } catch {
    console.error("whatsapp_webhook_unexpected_error");
    return response({ error: "Temporary processing failure" }, 503);
  }
}
