import { resolveWhatsAppToken } from "./human-transport.mjs";
import { createTransactionalLiveAdapters } from "./transactional-live-adapters.js";
import { automaticDispatchAllowed } from "./institutional-auto-dispatch.js";

export function channelState(org, channel, env = process.env) {
  const ids = (env.CHATBOT_INBOUND_ADMISSION_ALLOWED_PHONE_IDS || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  if (env.CHATBOT_INBOUND_QUEUE_ADMISSION_ENABLED !== "true")
    return "admission_disabled";
  if (!ids.includes(channel) || !ids.every((x) => /^\d{5,30}$/.test(x)))
    return "channel_disabled";
  if (env.CHATBOT_PRODUCTION_AUTO_ENABLED === undefined)
    return automaticDispatchAllowed(
      env,
      [{ organization_id: org, phone_number_id: channel }],
      1,
    )
      ? "ready"
      : "production_disabled";
  return env.CHATBOT_PRODUCTION_AUTO_ENABLED === "true" &&
    env.CHATBOT_PRODUCTION_FINANCIAL_MUTATIONS_APPROVED === "true" &&
    env.CHATBOT_PRODUCTION_META_SENDS_APPROVED === "true"
    ? "ready"
    : "production_disabled";
}
export function fresh(message, now = Date.now()) {
  const age = now - Number(message.timestamp) * 1000;
  return /^\d{10}$/.test(message.timestamp) && age >= 0 && age < 300000;
}
export async function runMessage(
  { org, channel, id, recover = null },
  env = process.env,
  resolve = resolveWhatsAppToken,
) {
  const reason = channelState(org, channel, env);
  if (reason !== "ready") return { state: reason };
  const official =
    org === "11de735a-4dfb-4b8d-b817-bda83d6df03a" &&
    channel === "1453993444467017";
  let token;
  try {
    token = await resolve(
      org,
      channel,
      official
        ? {
            id: "2c05f573-edd5-48a6-8813-05dcbfbcd9f9",
            waba: "1494371125908048",
          }
        : undefined,
    );
  } catch {
    if (
      !recover &&
      env.NEXT_PUBLIC_SUPABASE_URL &&
      env.SUPABASE_SERVICE_ROLE_KEY
    ) {
      try {
        const key = env.SUPABASE_SERVICE_ROLE_KEY;
        const filter = new URLSearchParams({
          organization_id: "eq." + org,
          phone_number_id: "eq." + channel,
          message_id: "eq." + id,
          state: "eq.pending",
          created_at: "gte." + new Date(Date.now() - 300000).toISOString(),
        });
        await fetch(
          env.NEXT_PUBLIC_SUPABASE_URL +
            "/rest/v1/nexus_chatbot_inbound_jobs?" +
            filter,
          {
            method: "PATCH",
            headers: {
              apikey: key,
              Authorization: "Bearer " + key,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ reason: "credential_unavailable" }),
            cache: "no-store",
            signal: AbortSignal.timeout(2500),
            redirect: "error",
          },
        );
      } catch {}
    }
    return { state: "credential_unavailable" };
  }
  const adapter = createTransactionalLiveAdapters({
    authorization: {
      approved: true,
      production: true,
      financial_mutations: true,
      meta_sends: true,
    },
    organizationId: org,
    phoneNumberId: channel,
    allowedPhoneNumberIds: [channel],
    serializeSend: true,
    target: { id, recover },
    supabaseUrl: env.NEXT_PUBLIC_SUPABASE_URL,
    serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
    metaAccessToken: token,
    metaApiVersion: env.META_GRAPH_API_VERSION || "v26.0",
  });
  const result = await adapter.runMessage();
  const job = result.results[0];
  return { state: job?.state || "not_claimed", outcome: job?.outcome };
}

// One worker per conversation, with bounded concurrency across contacts.
export async function dispatchRecords(
  records,
  run = runMessage,
  env = process.env,
) {
  const groups = new Map(),
    seen = new Set(),
    started = Date.now(),
    counts = {};
  const count = (key) => {
    counts[key] = (counts[key] || 0) + 1;
  };
  for (const record of records) {
    const org = record.organization_id,
      channel = record.phone_number_id;
    const state = channelState(org, channel, env);
    if (state !== "ready") {
      count(state);
      continue;
    }
    for (const entry of record.event_payload.entry)
      for (const change of entry.changes) {
        if (
          change.field !== "messages" ||
          change.value?.metadata?.phone_number_id !== channel
        )
          continue;
        for (const msg of change.value.messages || []) {
          if (
            !fresh(msg) ||
            !/^\d{7,20}$/.test(msg.from) ||
            typeof msg.id !== "string" ||
            !msg.id ||
            msg.id.length > 255
          ) {
            count("ineligible");
            continue;
          }
          const key = org + ":" + channel + ":" + msg.id;
          if (seen.has(key)) continue;
          seen.add(key);
          const contact = org + ":" + channel + ":" + msg.from;
          if (!groups.has(contact)) groups.set(contact, []);
          groups.get(contact).push({ org, channel, id: msg.id });
        }
      }
  }
  const tasks = groups.values();
  await Promise.all(
    Array.from({ length: Math.min(groups.size, 5) }, async () => {
      for (const group of tasks)
        for (const item of group) {
          if (Date.now() - started > 34000) {
            count("pending");
            continue;
          }
          try {
            const result = await run(item);
            count(result.outcome || result.state);
            if (
              result.state === "requires_reconciliation" ||
              result.outcome === "uncertain"
            )
              break;
          } catch {
            count("requires_review");
            break;
          }
        }
    }),
  );
  return counts;
}
