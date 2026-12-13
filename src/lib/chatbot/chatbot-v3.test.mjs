import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GET } from "../src/app/api/cron/chatbot-teams/route.js";
import { authenticatedDisplayName } from "../src/lib/auth/display-name.mjs";
import { teamAction } from "../src/lib/chatbot/team-api.mjs";
import { drainHandoffAcks } from "../src/lib/chatbot/handoff-ack.mjs";

test("nome do perfil e metadados sem nome fictício", () => {
  assert.equal(
    authenticatedDisplayName(
      { user_metadata: { display_name: "Ana Silva" } },
      { full_name: "Usuário PLENIUM" },
    ),
    "Ana Silva",
  );
  assert.equal(
    authenticatedDisplayName({}, { full_name: "Atendente · 134b2277" }),
    "",
  );
});
test("cron único, sem cadastro de job SQL", () => {
  const v = JSON.parse(readFileSync("vercel.json"));
  assert.deepEqual(
    v.crons
      .filter((c) => c.path.endsWith("chatbot-teams"))
      .map((c) => c.schedule),
    ["0 12 * * *"],
  );
  assert.doesNotMatch(
    readFileSync("supabase/migrations/20261213_chatbot_v3.sql", "utf8"),
    /cron\.schedule/i,
  );
});
test("rota protegida recupera fila e confirmações", async (t) => {
  const original = { ...process.env };
  t.after(() => {
    process.env = original;
  });
  Object.assign(process.env, {
    CRON_SECRET: "mock",
    NEXT_PUBLIC_SUPABASE_URL: "https://mock.invalid",
    SUPABASE_SERVICE_ROLE_KEY: "mock",
  });
  const fetch = t.mock.method(globalThis, "fetch", async (url) =>
    Response.json(url.includes("dispatch_due") ? 2 : []),
  );
  const request = (token) =>
    new Request("https://mock.invalid", {
      headers: { authorization: "Bearer " + token },
    });
  assert.equal((await GET(request("bad"))).status, 401);
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal((await (await GET(request("mock"))).json()).assigned, 2);
  assert.equal(fetch.mock.callCount(), 2);
});
test("API mantém organização e ator do servidor, valida origem e normaliza telefone", async (t) => {
  const ctx = {
    base: "https://mock.invalid",
    headers: {},
    actor: "real",
    organizationId: "org",
  };
  const req = (origin) =>
    new Request(ctx.base, {
      method: "POST",
      headers: { origin },
      body: JSON.stringify({
        cmd: "policy",
        o: "fake",
        a: "fake",
        data: { settings: { external: { phone: "+55 (71) 99999-1234" } } },
      }),
    });
  const mock = t.mock.method(globalThis, "fetch", async (_, init) =>
    Response.json(JSON.parse(init.body)),
  );
  assert.equal(
    (await teamAction(req("https://other.invalid"), ctx)).status,
    403,
  );
  assert.equal(mock.mock.callCount(), 0);
  const result = await (await teamAction(req(ctx.base), ctx)).json();
  assert.equal(result.o, "org");
  assert.equal(result.a, "real");
  assert.equal(result.d.settings.external.phone, "5571999991234");
});
test("duas tentativas concorrentes, só um claim e um envio simulado", async () => {
  let used = false,
    send = 0,
    finish = 0;
  const fetchImpl = async (url, init) => {
    if (url.includes("handoff_ack?"))
      return Response.json([{ id: "x", org: "a", channel: "12345" }]);
    if (url.includes("ack_claim")) {
      if (used) return Response.json(null);
      used = true;
      return Response.json({
        body: "Olá",
        channel: "12345",
        id: "x",
        contact: "5511999990000",
      });
    }
    if (url.includes("ack_finish")) {
      finish++;
      assert.equal(JSON.parse(init.body).p_outcome, "accepted");
      return Response.json(true);
    }
    send++;
    return Response.json({ messages: [{ id: "fake" }] });
  };
  const task = () =>
    drainHandoffAcks({
      base: "https://mock.invalid",
      version: "v26.0",
      service: "fake",
      resolveToken: async () => "fake",
      fetchImpl,
    });
  await Promise.all([task(), task()]);
  assert.equal(send, 1);
  assert.equal(finish, 1);
});

test("recuperação imediata restrita ao encerramento da conversa", async () => {
  let query;
  await drainHandoffAcks({
    base: "https://mock.invalid", service: "fake", version: "v26.0",
    channels: ["12345"], closing: {org:"org",contact:"5511999990000"},
    fetchImpl: async url => { query = new URL(url).searchParams; return Response.json([]); }
  });
  assert.equal(query.get("org"), "eq.org");
  assert.equal(query.get("channel"), "in.(12345)");
  assert.equal(query.get("purpose"), "eq.close");
  assert.equal(query.get("contact"), "eq.5511999990000");
  assert.equal(query.get("limit"), "1");
});
