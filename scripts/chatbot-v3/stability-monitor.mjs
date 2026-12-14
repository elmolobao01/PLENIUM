import { build } from "esbuild";
import assert from "node:assert/strict";
import chrome from "@sparticuz/chromium";
import { chromium } from "playwright-core";
const org = "11111111-1111-4111-8111-111111111111";
const actor = "22222222-2222-4222-8222-222222222222";
Object.assign(process.env, {
  NEXT_PUBLIC_SUPABASE_URL: "https://mock.invalid",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "fake",
  SUPABASE_SERVICE_ROLE_KEY: "service",
});
let root = true;
globalThis.fetch = async (input) => {
  const url = new URL(input);
  assert.equal(url.hostname, "mock.invalid");
  const table = url.pathname.split("/").pop();
  if (table === "user") return Response.json({ id: actor });
  if (table === "nexus_user_profiles") {
    assert.equal(url.searchParams.get("user_id"), "eq." + actor);
    return Response.json([
      {
        user_id: actor,
        profile: root ? "NEXUS_ROOT" : "OPERATOR",
        active: true,
      },
    ]);
  }
  const data = {
    nexus_organizations: [{ id: org, name: "Empresa Teste" }],
    nexus_clients: [{ organization_id: org, trade_name: "Empresa Teste" }],
    nexus_meta_whatsapp_connections: [
      {
        id: actor,
        organization_id: org,
        connection_status: "active",
        phone_number_id: "12345",
        credential_reference: "never-send-to-browser",
      },
    ],
    nexus_chatbot_automation_state: [
      {
        code: "manual",
        responsible: "Ana Teste",
        since: new Date().toISOString(),
      },
    ],
    nexus_chatbot_message_trace: [
      {
        received: new Date().toISOString(),
        changed: new Date().toISOString(),
        mid: "hidden",
        channel_id: "12345",
        delivery: "accepted",
      },
    ],
    nexus_chatbot_active_pause_count: 0,
  };
  return Response.json(data[table] ?? []);
};
async function route(name) {
  const result = await build({
    entryPoints: ["src/app/api/admin/" + name + "/route.js"],
    bundle: true,
    write: false,
    platform: "node",
    format: "cjs",
    plugins: [
      {
        name: "next-test",
        setup(b) {
          b.onResolve({ filter: /^next\/server$/ }, () => ({
            path: "next",
            namespace: "stub",
          }));
          b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
            contents:
              'export const NextResponse=Response;export function after(){throw Error("unexpected write")}',
          }));
        },
      },
    ],
  });
  const mod = { exports: {} };
  new Function("module", "exports", "require", result.outputFiles[0].text)(
    mod,
    mod.exports,
    (await import("node:module")).createRequire(import.meta.url),
  );
  return async (path) =>
    mod.exports.GET({
      method: "GET",
      url: "https://mock.invalid/" + path,
      cookies: { get: () => ({ value: "fake" }) },
    });
}
const connections = await route("chatbots/connections"),
  clients = await route("clientes"),
  directory = await route("chatbots/conversations"),
  monitor = await route("chatbots/client-monitor");
root = false;
assert.equal((await connections("")).status, 403);
root = true;
const list = await (await connections("")).json();
assert.equal(list.connections[0].organization_name, "Empresa Teste");
assert.ok(!JSON.stringify(list).includes("never-send-to-browser"));
assert.equal(
  (await (await clients("")).json()).clients[0].organization_id,
  org,
);
const result = await build({
  stdin: {
    contents: `import React from 'react';import {createRoot} from 'react-dom/client';import Operations from './src/app/admin/chatbot-operations.jsx';createRoot(document.getElementById("root")).render(<Operations tab="Monitoramento" connections={[]} connectionState="error" connectionError="Falha simulada"/>);`,
    resolveDir: process.cwd(),
    loader: "jsx",
  },
  jsx: "automatic",
  bundle: true,
  write: false,
});
const browser = await chromium.launch({
  args: chrome.args,
  executablePath: await chrome.executablePath(),
  headless: true,
});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(3500);
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/")
      return route.fulfill({
        contentType: "text/html",
        body: '<div id="root"></div>',
      });
    const api = url.pathname.endsWith("conversations") ? directory : monitor;
    const r = await api(url.search);
    const body = await r.text();
    assert.ok(!body.includes("never-send-to-browser"));
    await route.fulfill({
      status: r.status,
      body,
      contentType: "application/json",
    });
  });
  for (const width of [390, 1366]) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto("https://mock.invalid/");
    await page.addScriptTag({ content: result.outputFiles[0].text });
    await page.getByRole("combobox").selectOption({ label: "Empresa Teste" });
    await page.getByText("Resposta enviada", { exact: true }).waitFor();
    await page
      .getByText(
        /Agora · Pausa manual.*Ana Teste.*Retomar chatbot pela Central/,
      )
      .waitFor();
    console.log("OK Monitoramento", width);
  }
} finally {
  await browser.close();
}
