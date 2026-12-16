import { preview } from "vite";
import { chromium, firefox } from "playwright-core";
import assert from "node:assert/strict";
const server = await preview({
  configFile: false,
  preview: { host: "127.0.0.1", port: 4192, strictPort: true },
});
const home = "http://127.0.0.1:4192";
try {
  for (const channel of process.env.RW_BROWSER
    ? [process.env.RW_BROWSER]
    : ["chrome", "msedge", "firefox"]) {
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
        page.setDefaultTimeout(8500);
        const errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        await page.route("**/*", (route) => {
          const url = route.request().url();
          if (url.includes("/api/v1")) errors.push(url);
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
        if (width === 820) {
          await page.fill("[name=identifier]", "professor@reworker.demo");
          await page.fill("[name=password]", "ReworkerDemo2026");
          await click("Entrar na conta");
        } else await click("Acessar demonstração");
        await check("Modo demonstração");
        await page
          .locator(".leaflet-container")
          .first()
          .waitFor({ state: "attached" });
        await page.reload();
        await check("Modo demonstração");
        const state = () =>
          page.evaluate(() =>
            JSON.parse(sessionStorage.getItem("rw.school.v3")),
          );
        const input = (label) =>
          page.getByLabel(label, { exact: true }).first();
        const goto = async (path) => {
          await page.goto(home + "/" + path);
          await check("Modo demonstração");
        };
        const start = await state();
        assert.deepEqual(
          [
            start.threads.length,
            start.threads.reduce((n, t) => n + t.messages.length, 0),
            start.orders.length,
            start.notices.length,
          ],
          [8, 46, 18, 21],
        );
        await check("Mapa esquemático");
        if (process.env.RW_SCREENSHOT)
          await page.screenshot({ path: "dist/screen-" + width + ".png" });
        await goto("servicos");
        await check("Pintura");
        assert.equal(await page.locator(".rw-grid .card").count(), 12);
        await click("Ver no mapa");
        await check("Profissionais próximos · 3");
        await click("Limpar filtros");
        await check("Profissionais próximos · 36");
        assert.equal(await page.locator(".rw-results article").count(), 36);
        await input("Disponibilidade").selectOption("AVAILABLE");
        await check("Profissionais próximos · 27");
        await input("Avaliação mínima").selectOption("4.9");
        await input("Preço máximo").fill("150");
        await input("Região de atendimento").selectOption("Maurício de Nassau");
        await check("Rafael Lima");
        await click("Limpar filtros");
        await input("Ordenar").selectOption("price");
        await page
          .locator(".rw-results article")
          .first()
          .getByText("R$ 60,00", { exact: false })
          .waitFor();
        await click("Limpar filtros");
        await input("Filtrar profissionais").fill("rafael");
        await check("Profissionais próximos · 1");
        await page.locator(".professional-marker").first().click();
        await page.locator(".rw-picked").waitFor();
        await page.locator(".leaflet-popup-content a").click();
        await check("Portfólio ilustrado");
        assert.equal(await page.locator(".scene").count(), 3);
        await input("Favoritar").click();
        await goto("profissionais");
        await click("Favoritos (1)");
        await check("Profissionais próximos · 1");
        await click("Limpar filtros");
        await input("Raio").selectOption("2");
        assert.ok((await page.locator(".rw-results article").count()) < 36);
        await input("Buscar região").fill("nassau");
        await page
          .getByRole("button", { name: "Maurício de Nassau", exact: true })
          .click();
        await check("Selecionada · Maurício");
        await input("Filtrar profissionais").fill("Rafael");
        await check("0,16 km");
        await page.evaluate(() =>
          Object.defineProperty(navigator, "geolocation", {
            configurable: true,
            value: {
              getCurrentPosition(ok) {
                ok({
                  coords: { latitude: -8.26912345, longitude: -35.96912345 },
                });
              },
            },
          }),
        );
        await click("Minha localização");
        await check("Atual · Minha localização");
        await check("0,12 km");
        assert.equal(
          await page.evaluate(() =>
            JSON.stringify(sessionStorage).includes("26912345"),
          ),
          false,
        );
        await page.evaluate(
          () =>
            (navigator.geolocation.getCurrentPosition = (_, fail) =>
              fail({ code: 1 })),
        );
        await click("Minha localização");
        await check("Permissão negada");
        await check("Padrão · Centro");
        for (const [code, result] of [
          [2, "Localização indisponível"],
          [3, "Tempo limite excedido"],
        ]) {
          await page.evaluate(
            (code) =>
              (navigator.geolocation.getCurrentPosition = (_, fail) =>
                fail({ code })),
            code,
          );
          await click("Minha localização");
          await check(result);
        }
        await page.evaluate(() =>
          Object.defineProperty(navigator, "geolocation", { value: null }),
        );
        await click("Minha localização");
        await check("Navegador sem geolocalização");
        await goto("conversas");
        await input("Pesquisar conversas").fill("Rafael");
        await page.locator("[data-thread=demo-0]").click();
        await input("Mensagem").fill("Quanto custa?");
        await click("Enviar");
        await check("valor começa");
        await click("Arquivar");
        await check("Desarquivar");
        await click("Desarquivar");
        await page.reload();
        await check("Quanto custa?");
        await goto("solicitar-servico/demo-0");
        for (const step of [
          "Criar solicitação",
          "Aceitar solicitação",
          "Enviar orçamento",
          "Aprovar orçamento",
        ])
          await click(step);
        const detail = page.url();
        await input("Data e hora local").fill("2035-01-03T10:00");
        await click("Agendar");
        await input("Data e hora local").fill("2035-01-04T11:00");
        await click("Reagendar");
        await check("Atendimento reagendado");
        await goto("agenda");
        await check("04/01/2035");
        await click("Semana");
        await input("Data de referência").fill("2035-01-04");
        await check("04/01/2035");
        await page.goto(detail);
        for (const step of [
          "Iniciar atendimento",
          "Finalizar serviço",
          "Confirmar conclusão",
        ])
          await click(step);
        await page.goto(home + "/historico");
        await check("04/01/2035");
        await goto("solicitacoes/rw-105");
        await click("Cancelar solicitação");
        await goto("agenda");
        await click("Cancelados");
        await check("Montagem de guarda-roupa");
        await goto("notificacoes");
        await click("Marcar como lida");
        await click("Marcar todas como lidas");
        assert.ok((await state()).notices.every((n) => n.read));
        await goto("configuracoes");
        await click("Restaurar demonstração");
        await page.waitForURL("**/dashboard");
        await check("Olá, Professor");
        assert.equal((await state()).orders.length, 18);
        assert.equal((await state()).favorites.length, 0);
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
        assert.equal(
          await page.evaluate(() =>
            Object.keys(sessionStorage).some((k) => k.startsWith("rw.school")),
          ),
          false,
        );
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
