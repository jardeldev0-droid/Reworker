import { preview } from "vite";
import { chromium, firefox } from "playwright-core";
import assert from "node:assert/strict";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4192, strictPort: true },
});
const home = "http://127.0.0.1:4192";
try {
  for (const channel of process.env.RW_BROWSER
    ? [process.env.RW_BROWSER]
    : ["chrome", "msedge"]) {
    const browser =
      channel === "firefox"
        ? await firefox.launch()
        : await chromium.launch({ channel, headless: true });
    try {
      for (const width of [390, 820, 1366]) {
        const page = await browser.newPage({
          hasTouch: width === 390,
          viewport: { width, height: 900 },
        });
        page.setDefaultTimeout(6000);
        const errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        await page.route("**/*", (route) => {
          const url = route.request().url();
          if (url.startsWith(home + "/api/")) errors.push(url);
          return url.startsWith(home + "/") && !url.startsWith(home + "/api/")
            ? route.continue()
            : route.abort();
        });
        const click = (text) =>
          page.getByText(text, { exact: true }).first().click();
        const check = async (text) => {
          await page.getByText(text, { exact: false }).first().waitFor();
          assert.ok(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth + 1,
            ),
            page.url() + " overflow",
          );
        };
        await page.goto(home + "/login");
        await check("Continuar com Google");
        await check("Continuar com Facebook");
        assert.equal(await page.getByText("Acessar demonstração").count(), 0);
        await page.fill("[name=identifier]", "professor@reworker.demo");
        await page.fill("[name=password]", "ReworkerDemo2026");
        await click("Entrar na conta");
        await check("Modo demonstração");
        await page
          .locator(".leaflet-container")
          .first()
          .waitFor({ state: "attached" });
        await page.reload();
        await check("Modo demonstração");
        for (const [path, label] of [
          ["servicos", "Pintura"],
          ["profissionais", "Rafael Lima"],
          ["profissionais/demo-0", "Solicitar serviço"],
          ["solicitar-servico/demo-0", "Simular solicitação"],
        ]) {
          await page.goto(home + "/" + path);
          await check(label);
        }
        for (const step of [
          "Simular solicitação",
          "Aceitar solicitação",
          "Enviar orçamento",
          "Aprovar orçamento",
        ])
          await click(step);
        await page.fill("input[type=datetime-local]", "2035-01-03T10:00");
        await click("Agendar");
        await page.goto(home + "/agenda");
        await check("2035-01-03");
        for (const step of [
          "Iniciar atendimento",
          "Finalizar serviço",
          "Confirmar conclusão",
          "Histórico",
        ])
          await click(step);
        await check("Rafael Lima · Pintura · Concluído");
        await page.goto(home + "/conversas");
        await click("Obrigado!");
        await check("Combinado!");
        await page.goto(home + "/notificacoes");
        await click("Marcar como lidas");
        await page.goto(home + "/configuracoes");
        for (const [text, theme] of [
          ["Claro", "light"],
          ["Escuro", "dark"],
        ]) {
          await click(text);
          await page.waitForSelector("html[data-theme=" + theme + "]");
          await check("Modo demonstração");
        }
        assert.equal((await page.context().cookies()).length, 0);
        await click("Sair da demonstração");
        await check("Entrar na conta");
        assert.deepEqual(errors, []);
        console.log(channel, width, "ok");
        await page.close();
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
