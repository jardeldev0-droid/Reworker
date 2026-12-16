import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID as uuid } from "node:crypto";
import { once } from "node:events";
import { chromium } from "playwright-core";
import express from "express";
import { database } from "./fixture.js";
import { professionalRoutes } from "./routes.js";
import { geoRoutes } from "../geo.js";
import { join } from "node:path";
import { tmpdir } from "node:os";

test("Área profissional no navegador e acesso por perfil", async (t) => {
  process.env.CHAT_MODE = "disabled";
  const { pg, db } = await database();
  t.after(() => pg.close());
  const [id, user, cat] = [uuid(), uuid(), uuid()];
  await db.$executeRaw`insert into users(id,name,role) values(${user},'Ana Teste','PROFESSIONAL')`;
  await db.$executeRaw`insert into professional_profiles(id,user_id) values(${id},${user})`;
  await db.$executeRaw`insert into service_categories(id,name) values(${cat},'Pintura')`;
  db.professional_profiles = { findFirst: async () => ({ id }) };
  await pg.exec("set role reworker_backend");
  const app = express()
    .use(express.json())
    .use((req, res, next) => {
      req.userId = user;
      next();
    });
  const geo = express.Router();
  geoRoutes(geo, db);
  app.use("/api/v1", geo, professionalRoutes(db));
  const web = app
    .use(express.static("../dist"))
    .get("/{*path}", (req, res) =>
      res.sendFile("index.html", { root: "../dist" }),
    )
    .listen(0, "localhost");
  t.after(() => web.close());
  await once(web, "listening");
  const origin = "http://localhost:" + web.address().port;
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  t.after(() => browser.close());
  for (const width of [1366, 390, 820]) {
    const page = await browser.newPage({ viewport: { width, height: 860 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(5500);
    let client = false;
    await page.route("https://tile.openstreetmap.org/**", (r) => r.abort());
    await page.route("**/api/v1/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      const headers = {
        "access-control-allow-origin": origin,
        "access-control-allow-credentials": "true",
        "access-control-allow-methods":
          "GET, POST, PUT, DELETE, PATCH, OPTIONS",
        "access-control-allow-headers": "Content-Type",
      };
      if (route.request().method() === "OPTIONS")
        return route.fulfill({ headers, status: 204 });
      const json = {
        "/api/v1/me": {
          id: user,
          name: "Ana Teste",
          role: client ? "CLIENT" : "PROFESSIONAL",
          professional_profiles: client ? null : { id },
        },
        "/api/v1/categories": [{ id: cat, name: "Pintura" }],
        "/api/v1/communication": { enabled: false },
        "/api/v1/professionals/nearby": { items: [] },
      }[path];
      if (json) return route.fulfill({ json, headers });
      const response = await route.fetch({ url: origin + path });
      return route.fulfill({
        response,
        headers: { ...response.headers(), ...headers },
      });
    });
    const button = (name) => page.getByRole("button", { name, exact: true });
    async function check() {
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
        page.url() + " " + width,
      );
      assert.deepEqual(errors, []);
    }
    await page.goto(origin + "/dashboard");
    await page.locator(".prHero").waitFor();
    await page.evaluate(
      (theme) => {
        document.documentElement.dataset.theme = theme;
      },
      width === 390 ? "dark" : "light",
    );
    await check();
    if (process.env.SAVE_PRO_PREVIEW)
      await page.screenshot({
        path: join(tmpdir(), "rw-professional-" + width + ".png"),
      });
    if (width === 1366) {
      await page.getByText("Continuar configuração", { exact: false }).click();
      await page.locator("[name=display_name]").fill("Ana Teste");
      await button("Salvar perfil").click();
      await page.getByText("Alterações salvas.").waitFor();
      await button("Próximo passo").click();
      await page.locator("[name=primary_category_id]").selectOption(cat);
      await page.locator("[name=bio]").fill("Pintura residencial");
      await page.locator("[name=experience_years]").fill("4");
      await button("Salvar perfil").click();
      await page.getByText("Alterações salvas.").waitFor();
      await button("Próximo passo").click();
      await page.locator("[name=description]").fill("Pintura interna");
      await page.locator("[name=base_price]").fill("80.10");
      await button("Adicionar serviço").click();
      await button("Desativar").waitFor();
      await button("Próximo passo").click();
      await button("Escolher este centro").click();
      await page.locator("[name=city]").fill("Recife");
      await page.locator("[name=state]").fill("PE");
      await button("Adicionar região").click();
      await button("Ver e editar").waitFor();
      await button("Próximo passo").click();
      await button("Adicionar turno de Segunda").click();
      await button("Salvar horários").click();
      await page.getByText("Alterações salvas.").waitFor();
      await button("Próximo passo").click();
      await page.getByText("Nenhum trabalho no portfólio.").waitFor();
      await button("Próximo passo").click();
      await button("Solicitar publicação").click();
      await page.getByText("Publicação pendente", { exact: true }).waitFor();
      await page.reload();
      await page.getByText("Publicação pendente", { exact: true }).waitFor();
    }
    for (const path of [
      "profile",
      "availability",
      "portfolio",
      "services",
      "calendar",
    ]) {
      await page.goto(origin + "/professional/" + path);
      await page.locator(".proPanel fieldset").waitFor();
      if (path === "calendar") {
        await button("Mês").click();
        await button("Próximo").click();
        await button("Dia").click();
      }
      await page.keyboard.press("Tab");
      await check();
    }
    client = true;
    await page.goto(origin + "/professional/profile");
    await page.waitForURL("**/dashboard");
    assert.equal(await page.locator(".proPanel").count(), 0);
    if (width === 1366) {
      await pg.exec("reset role");
      await db.$executeRaw`update professional_profiles set is_published=true,safety_approved_at=now(),verification_status='VERIFIED' where id=${id}::uuid`;
      await pg.exec("set role reworker_backend");
      await page.goto(origin + "/profissionais");
      await page.getByRole("link", { name: "Perfil", exact: true }).click();
      await page.getByText("Perfil verificado", { exact: true }).waitFor();
      await page.getByText("Pintura interna", { exact: true }).waitFor();
      await page.goto(origin + "/cadastro");
      await page.locator(".account-type label").last().click();
      await page.locator("[name=confirmPassword]").waitFor();
      assert.equal(
        await page.locator("[name=cpf]").getAttribute("required"),
        "",
      );
      await pg.exec("reset role");
      await db.$executeRaw`update professional_profiles set is_published=false,safety_approved_at=null,verification_status='PENDING' where id=${id}::uuid`;
      await pg.exec("set role reworker_backend");
    }
    await page.close();
  }
});
