import { build } from "esbuild";
import { createRequire } from "node:module";
import { createHmac } from "node:crypto";
import assert from "node:assert/strict";
const org = "11111111-1111-4111-8111-111111111111",
  channel = "12345";
Object.assign(process.env, {
  META_APP_SECRET: "synthetic",
  NEXT_PUBLIC_SUPABASE_URL: "https://mock.invalid",
  SUPABASE_SERVICE_ROLE_KEY: "fake",
  CHATBOT_INBOUND_QUEUE_ADMISSION_ENABLED: "true",
  CHATBOT_INBOUND_ADMISSION_ALLOWED_PHONE_IDS: channel,
  CHATBOT_PRODUCTION_AUTO_ENABLED: "true",
  CHATBOT_PRODUCTION_FINANCIAL_MUTATIONS_APPROVED: "true",
  CHATBOT_PRODUCTION_META_SENDS_APPROVED: "true",
});
const output = await build({
  entryPoints: ["src/app/api/webhooks/whatsapp/route.js"],
  bundle: true,
  write: false,
  platform: "node",
  format: "cjs",
  plugins: [
    {
      name: "stub",
      setup(b) {
        b.onResolve({ filter: /^next\/server$/ }, () => ({
          path: "next",
          namespace: "stub",
        }));
        b.onResolve({ filter: /human-transport.mjs$/ }, () => ({
          path: "token",
          namespace: "stub",
        }));
        b.onLoad({ filter: /.*/, namespace: "stub" }, ({ path }) => ({
          contents:
            path === "next"
              ? "export const after=fn=>globalThis.deferred.push(fn)"
              : "export const resolveWhatsAppToken=async()=> 'fake'",
        }));
      },
    },
  ],
});
const mod = { exports: {} };
new Function("module", "exports", "require", output.outputFiles[0].text)(
  mod,
  mod.exports,
  createRequire(import.meta.url),
);
const deferred = (globalThis.deferred = []),
  calls = [];
globalThis.fetch = async (url, init) => {
  const u = new URL(url);
  assert.equal(u.hostname, "mock.invalid");
  const table = u.pathname.split("/").pop();
  calls.push(table);
  if (table === "nexus_meta_whatsapp_connections")
    return Response.json([{ organization_id: org, phone_number_id: channel }]);
  if (table === "nexus_whatsapp_webhook_events")
    return new Response(null, { status: 201 });
  if (table === "nexus_chatbot_route_client_event") return Response.json(0);
  if (table === "nexus_chatbot_inbound_admit_hashes")
    return Response.json([{ inserted: 0, already_present: 1, skipped: 0 }]);
  if (table === "nexus_chatbot_claim_message") {
    assert.equal(JSON.parse(init.body).m, "fresh");
    return Response.json([]);
  }
  if (table === "nexus_chatbot_handoff_ack") return Response.json([]);
  throw Error("unexpected call");
};
const raw = JSON.stringify({
  object: "whatsapp_business_account",
  entry: [
    {
      id: "account",
      changes: [
        {
          field: "messages",
          value: {
            metadata: { phone_number_id: channel },
            messages: [
              {
                from: "5511999991234",
                id: "fresh",
                timestamp: String(Math.floor(Date.now() / 1000)),
                type: "text",
                text: { body: "oi?" },
              },
            ],
          },
        },
      ],
    },
  ],
});
const post = (signature) =>
  mod.exports.POST(
    new Request("https://mock.invalid", {
      method: "POST",
      headers: { "x-hub-signature-256": signature },
      body: raw,
    }),
  );
assert.equal((await post("invalid")).status, 401);
assert.equal(calls.length, 0);
assert.equal(
  (
    await post(
      "sha256=" + createHmac("sha256", "synthetic").update(raw).digest("hex"),
    )
  ).status,
  200,
);
for (const f of deferred) await f();
assert.deepEqual(calls, [
  "nexus_meta_whatsapp_connections",
  "nexus_whatsapp_webhook_events",
  "nexus_chatbot_route_client_event",
  "nexus_chatbot_inbound_admit_hashes",
  "nexus_chatbot_handoff_ack",
  "nexus_chatbot_claim_message",
]);
console.log("OK webhook");
