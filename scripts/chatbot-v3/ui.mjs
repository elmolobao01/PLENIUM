import { build } from "esbuild";
import chromium from "@sparticuz/chromium";
import { chromium as runner } from "playwright-core";
import assert from "node:assert/strict";
const result = await build({
  stdin: {
    contents: `import React from 'react';import {createRoot} from 'react-dom/client';import Center from './src/app/components/chatbot-conversation-center.jsx';createRoot(document.getElementById("root")).render(<Center endpoint={location.pathname} organizationId={location.pathname.includes('admin')?"org":undefined}/>);`,
    resolveDir: process.cwd(),
    loader: "jsx",
  },
  jsx: "automatic",
  bundle: true,
  write: false,
  outdir: "out",
});
const browser = await runner.launch({
  args: chromium.args,
  executablePath: await chromium.executablePath(),
  headless: true,
});
const page = await browser.newPage();
page.setDefaultTimeout(2500);
const errors = [];
page.on("pageerror", (err) => {
  errors.push(err.message);
  console.log(err.message);
});
await page.route("**/*", async (route) => {
  const req = route.request();
  if (req.isNavigationRequest())
    return route.fulfill({
      contentType: "text/html",
      body: '<meta name="viewport" content="width=device-width"><div id="root"></div>',
    });
  const cmd = req.postDataJSON()?.cmd;
  return route.fulfill({
    json:
      cmd === "metrics"
        ? { volume: [], active: 0 }
        : cmd === "simulate"
          ? { reason: "open", mode: "internal" }
          : {
              actor: "a",
              role: "admin",
              agents: [
                {
                  id: "a",
                  name: "Ana Teste",
                  settings: { availability: "available" },
                  active_count: 0,
                },
              ],
              teams: [{ id: "t", name: "Comercial", settings: {} }],
              threads: [],
              options: [
                {
                  id: "pl:human",
                  field: "option",
                  title: "Atendimento humano",
                },
              ],
            },
  });
});
const click = (name) =>
  page.getByRole("button", { name, exact: true }).first().click();
try {
  for (const path of [
    "/api/admin/chatbots/conversations",
    "/api/portal/chatbot/inbox",
  ])
    for (const width of [390, 1366]) {
      await page.setViewportSize({ width, height: 850 });
      await page.goto("https://mock.invalid" + path);
      for (const f of result.outputFiles)
        await (f.path.endsWith("css")
          ? page.addStyleTag({ content: f.text })
          : page.addScriptTag({ content: f.text }));
      for (const name of [
        "Minha equipe",
        "Equipes",
        "Nova equipe",
        "Cancelar",
        "Direcionamento",
        "Simular",
        "Configurações",
        "Avançar",
        "Avançar",
        "Avançar",
        "Salvar rascunho",
        "Retomar",
        "Avançar",
        "Confirmar configuração",
        "Desempenho",
        "Conversas",
      ]) {
        await click(name);
        await page.waitForTimeout(30);
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          name + " transbordou " + width,
        );
      }
      console.log(path, width, "OK");
    }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
