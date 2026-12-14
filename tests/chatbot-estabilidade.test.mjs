import test from "node:test";
import assert from "node:assert/strict";
import {
  channelState,
  dispatchRecords,
  runMessage,
} from "../src/lib/chatbot/production-dispatch.mjs";
import { describe } from "../src/lib/chatbot/message-trace.mjs";

import { readInbox } from "../src/lib/chatbot/inbox-api.mjs";
import { GET as monitor } from "../src/app/api/admin/chatbots/client-monitor/route.js";
import { POST as recover } from "../src/app/api/cron/chatbot-teams/route.js";
const org = "11111111-1111-4111-8111-111111111111",
  org2 = "22222222-2222-4222-8222-222222222222",
  channel = "12345",
  sender = "5571988887777";
const official = "11de735a-4dfb-4b8d-b817-bda83d6df03a",
  officialChannel = "1453993444467017";
const env = {
  NEXT_PUBLIC_SUPABASE_URL: "https://mock.invalid",
  SUPABASE_SERVICE_ROLE_KEY: "fake",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "fake",
  CHATBOT_INBOUND_ADMISSION_ALLOWED_PHONE_IDS:
    channel + ",54321," + officialChannel,
  CHATBOT_INBOUND_QUEUE_ADMISSION_ENABLED: "true",
  CHATBOT_PRODUCTION_AUTO_ENABLED: "true",
  CHATBOT_PRODUCTION_FINANCIAL_MUTATIONS_APPROVED: "true",
  CHATBOT_PRODUCTION_META_SENDS_APPROVED: "true",
  CHATBOT_HOMOLOGATION_PHONE_NUMBER_ID: "99999",
};
function record(o, c, from, id, body, age = 0) {
  return {
    organization_id: o,
    phone_number_id: c,
    event_payload: {
      entry: [
        {
          changes: [
            {
              field: "messages",
              value: {
                metadata: { phone_number_id: c },
                messages: [
                  {
                    from,
                    id,
                    type: "text",
                    text: { body },
                    timestamp: String(Math.floor(Date.now() / 1000) - age),
                  },
                ],
              },
            },
          ],
        },
      ],
    },
  };
}
test("lote misto processa contatos novos em paralelo, sem duplicar nem buscar antigos", async () => {
  const a = record(org, channel, sender, "a", "oi"),
    b = record(org2, "54321", "5511999990000", "b", "olá?");
  const calls = [];
  let running = 0,
    peak = 0;
  await dispatchRecords(
    [a, a, b, record(org, channel, sender, "c", "oi", 86401)],
    async (item) => {
      calls.push(item);
      running++;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 10));
      running--;
      return { state: "completed" };
    },
    env,
  );
  assert.deepEqual(calls, [
    { org, channel, id: "a" },
    { org: org2, channel: "54321", id: "b" },
  ]);
  assert.equal(peak, 2);
});
test("autorizações independentes e credencial antes do claim", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json([]));
  assert.equal(channelState(org, "77777", env), "channel_disabled");
  assert.equal(
    channelState(org, channel, {
      ...env,
      CHATBOT_PRODUCTION_META_SENDS_APPROVED: "false",
    }),
    "production_disabled",
  );
  assert.equal(
    (
      await runMessage({ org, channel, id: "x" }, env, async () => {
        throw Error();
      })
    ).state,
    "credential_unavailable",
  );
});
test("bloqueio comercial no histórico não representa pausa atual", async () => {
  const trace = await import("../src/lib/chatbot/message-trace.mjs");
  assert.equal(
    trace.describe({
      reason_code: "commercial_human_handoff",
      phase: "blocked",
    }).stage,
    "Bloqueio comercial anterior",
  );
});
test("fluxo completo simulado para dois canais, encerramento, solicitação e pausa", async (t) => {
  const prior = process.env;
  process.env = { ...prior, CHATBOT_COMMERCIAL_MEMORY_ENABLED: "true" };
  t.after(() => {
    process.env = prior;
  });
  let sent = 0,
    reserved = 0,
    claimed = new Set(),
    history = 0,
    queued = 0;
  const item = { org, channel, id: "new" };
  let body = "oi?",
    mode = "closed",
    pause = false;
  const call = async () => runMessage(item, env, async () => "fake");
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const table = new URL(url).pathname.split("/").pop(),
      args = init.body && JSON.parse(init.body);
    const job = {
      id: org,
      organization_id: item.org,
      phone_number_id: item.channel,
      message_id: item.id,
      contact_phone: sender,
      source_event_id: org2,
      state: "processing",
    };
    const rows = {
      nexus_chatbot_inbound_jobs: [job],
      nexus_whatsapp_webhook_events: [
        { id: org2, ...record(item.org, item.channel, sender, item.id, body) },
      ],
      nexus_chatbot_human_threads: [{ mode, paused: pause }],
      nexus_meta_whatsapp_connections: [
        { connection_status: "active", credential_reference: "ref" },
      ],
      nexus_chatbot_configs: [
        { active: true, welcome_message: "Olá", faq: [] },
      ],
      nexus_chatbot_message_wallets: [
        {
          plan_code: "CHATBOT_AI",
          cycle_start: "2020-01-01",
          cycle_end: "2099-01-01",
          included_remaining: 1935,
        },
      ],
    };
    if (table === "nexus_chatbot_automation_state")
      return Response.json([
        { code: pause ? "manual" : mode === "human" ? "human" : "available" },
      ]);
    if (table === "nexus_commercial_handoffs")
      return Response.json([
        { status: "em_atendimento", updated_at: null },
        { status: "aguardando_cliente", updated_at: "2099-01-01" },
      ]);
    if (table === "nexus_chatbot_commercial_memory")
      return Response.json([{ codes: null, revision: 4 }]);
    if (table === "nexus_chatbot_claim_message") {
      assert.equal(args.o, item.org);
      assert.equal(args.m, item.id);
      if (claimed.has(item.id)) return Response.json([]);
      claimed.add(item.id);
      return Response.json([
        {
          job_id: org,
          organization_id: item.org,
          source_event_id: org2,
          claim_token: org,
        },
      ]);
    }
    if (
      [
        "nexus_chatbot_has_active_contract",
        "nexus_chatbot_inbound_finish",
        "nexus_chatbot_human_gate",
      ].includes(table)
    )
      return Response.json(true);
    if (table === "nexus_chatbot_team_handoff") {
      queued++;
      assert.equal(args.context.source, item.id);
      return Response.json({ ok: true, message: "Aguarde" });
    }
    if (table === "nexus_chatbot_reserve_outbound") {
      reserved++;
      return Response.json({
        allowed: true,
        status: "reserved",
        operation_id: org,
      });
    }
    if (table === "messages") {
      sent++;
      assert.equal(args.to, sender);
      return Response.json({ messages: [{ id: "synthetic" }] });
    }
    if (table === "nexus_chatbot_finalize_automatic_history") {
      history++;
      return Response.json({ ok: true });
    }
    return Response.json(rows[table] || []);
  });
  assert.equal((await call()).state, "completed");
  assert.equal((await call()).state, "not_claimed");
  item.id = "new2";
  pause = true;
  assert.equal((await call()).state, "blocked");
  item.org = official;
  item.channel = officialChannel;
  mode = "automatic";
  pause = false;
  for (const [id, msg] of [
    ["request", "quero falar com um atendente."],
    ["hello", "olá?"],
    ["hi", "oi?"],
  ]) {
    item.id = id;
    body = msg;
    assert.equal((await call()).state, "completed");
  }
  assert.deepEqual([sent, reserved, history, queued], [4, 4, 4, 1]);
});
test("diagnóstico por conversa não inclui contatos alheios ou detalhes secretos", async (t) => {
  const ctx = {
    organizationId: org,
    actor: org2,
    base: "https://mock.invalid",
    headers: {},
  };
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const args = JSON.parse(init.body);
    if (url.endsWith("team_history"))
      return Response.json({
        thread: { mode: "automatic" },
        messages: [{ direction: "inbound", meta_id: "a" }],
      });
    assert.equal(args.o, org);
    if (url.endsWith("automation_state")) {
      assert.deepEqual(args.items, [{ channel, contact: sender }]);
      return Response.json([{ code: "manual", responsible: "Ana" }]);
    }
    assert.equal(args.p, sender);
    return Response.json([
      {
        channel_id: channel,
        mid: "a",
        delivery: "uncertain",
        reason_code: "secret",
      },
      { channel_id: "other", mid: "a", delivery: "accepted" },
    ]);
  });
  const { data } = await readInbox(
    new Request(
      "https://mock.invalid/?channel=" + channel + "&contact=" + sender,
    ),
    ctx,
  );
  assert.equal(data.thread.automation.label, "Pausa manual");
  assert.equal(data.messages[0].processing.stage, "Conciliação necessária");
  assert.ok(!JSON.stringify(data).includes("secret"));
  assert.equal(
    describe({ route_kind: "external" }).route,
    "Encaminhada para WhatsApp externo",
  );
});
test("monitor ROOT distingue sessão, perfil e diagnóstico parcial", async (t) => {
  const before = process.env;
  process.env = { ...before, ...env };
  t.after(() => {
    process.env = before;
  });
  let root = false;
  const req = {
    url: "https://mock.invalid/?organization_id=" + org,
    cookies: { get: () => ({ value: "fake" }) },
  };
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.endsWith("/user")) return Response.json({ id: org2 });
    if (url.includes("user_profiles"))
      return Response.json([
        { profile: root ? "NEXUS_ROOT" : "OPERATOR", active: true },
      ]);
    if (url.includes("human_pauses"))
      return new Response(null, { status: 503 });
    if (url.endsWith("automation_state"))
      return Response.json([{ code: "manual", responsible: "Ana" }]);
    if (url.includes("message_trace"))
      return Response.json([
        { job: org, delivery: "accepted", mid: "private" },
      ]);
    if (url.includes("active_pause_count")) return Response.json(0);
    return Response.json([]);
  });
  assert.equal(
    (await monitor({ ...req, cookies: { get: () => null } })).status,
    401,
  );
  assert.equal((await monitor(req)).status, 403);
  root = true;
  const data = await (await monitor(req)).json();
  assert.ok(data.missing.includes("Pausas"));
  assert.equal(data.trace[0].automation.label, "Pausa manual");
  assert.equal(data.trace[0].stage, "Resposta enviada");
  assert.ok(!JSON.stringify(data).includes("private"));
  assert.equal(
    (await recover(new Request(req.url, { method: "POST" }))).status,
    401,
  );
});
