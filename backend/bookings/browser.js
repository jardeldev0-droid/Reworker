import { chromium } from "playwright-core";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import express from "express";
import assert from "node:assert/strict";
import { bookingRoutes } from "./routes.js";
import { professionalRoutes } from "../professional/routes.js";
export async function testBrowser({ db, client, pro, profile, service, day }) {
  const app = express();
  let user = client;
  app.use(express.json(), (req, res, next) => {
    req.userId = user;
    next();
  });
  app.get("/api/v1/me", (req, res) =>
    res.json({
      id: user,
      name: "Conta Teste",
      role: user === client ? "CLIENT" : "PROFESSIONAL",
      professional_profiles: user === client ? null : { id: profile },
    }),
  );
  app.get("/api/v1/categories", (req, res) => res.json([]));
  app.get("/api/v1/communication", (req, res) =>
    res.json({ enabled: false, bookingsEnabled: true }),
  );
  app.use("/api/v1", bookingRoutes(db), professionalRoutes(db));
  const html = readFileSync("../dist/index.html", "utf8");
  app
    .use(express.static("../dist"))
    .get("/{*path}", (req, res) => res.send(html));
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  let browser;
  try {
    browser = await chromium.launch({ channel: "msedge", headless: true });
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    page.setDefaultTimeout(5500);
    await page.addInitScript(() => {
      const f = window.fetch;
      window.fetch = (url, options) =>
        f(
          String(url).replace("http://localhost:3333/api/v1", "/api/v1"),
          options,
        );
    });
    page.on("dialog", (d) => d.accept());
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    const fill = (name, value) =>
      page.locator("[name=" + name + "]").fill(value);
    const check = async () =>
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
    await page.goto(origin + "/solicitar-servico/" + profile);
    await page.locator("[name=serviceId]").selectOption(service);
    await fill("title", "Teste no navegador");
    await fill("description", "Sala de exemplo");
    await click("Revisar solicitação");
    await check();
    await click("Confirmar solicitação");
    await page.waitForURL("**/solicitacoes/*");
    const id = page.url().split("/").pop();
    user = pro;
    await page.goto(origin + "/professional/requests/" + id);
    await click("Aceitar solicitação");
    await page.getByText("Preparar orçamento", { exact: true }).click();
    await fill("description", "Pintura interna");
    await fill("labor", "150.50");
    await fill("duration", "90");
    await fill("validUntil", day + "T23:00");
    await click("Revisar orçamento");
    await click("Enviar orçamento");
    await page.locator("summary").filter({ hasText: "Orçamento 1" }).waitFor();
    await check();
    user = client;
    await page.goto(origin + "/solicitacoes/" + id);
    await click("Aprovar orçamento");
    await page.locator("input[type=date]").fill(day);
    await page.locator("select").selectOption({ index: 1 });
    await click("Confirmar reserva");
    await page.getByText("Agendado", { exact: true }).waitFor();
    for (const [width, theme] of [
      [390, "light"],
      [820, "dark"],
      [1366, "light"],
    ]) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate(
        (t) => (document.documentElement.dataset.theme = t),
        theme,
      );
      await check();
    }
    await page.goto(origin + "/agenda");
    await page.getByText("Teste no navegador", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Hoje", exact: true }).click();
    await page.getByText("Teste de serviço", { exact: true }).first().waitFor();
    assert.equal(
      await page.getByText("Teste no navegador", { exact: true }).count(),
      0,
    );
    for (let i = 0; i < 2; i++)
      await page.getByRole("button", { name: "Próximo mês" }).click();
    await page.locator(".rwDays button").first().click();
    await page.getByText("Nenhum serviço encontrado.").waitFor();
    await page.getByRole("button", { name: "Todas as datas" }).click();
    await page.getByText("Teste no navegador", { exact: true }).waitFor();
    await page.route("**/api/v1/communication", (route) =>
      route.fulfill({ json: { enabled: false } }),
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await page.getByText(/reservas ainda não estão habilitadas/).waitFor();
    await page.getByRole("button", { name: "Próximo mês" }).click();
    await check();
    await page.unroute("**/api/v1/communication");
    user = pro;
    await page.goto(origin + "/professional/calendar");
    await page.locator("input[type=date]").fill(day);
    await page.getByRole("link", { name: /Teste no navegador/ }).waitFor();
    await check();
  } finally {
    await browser?.close();
    server.close();
  }
}
