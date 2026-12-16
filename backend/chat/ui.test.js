import { test } from "node:test";
import { once } from "node:events";
import assert from "node:assert/strict";
import express from "express";
import { chromium } from "playwright-core";
test("Conversas e notificações em desktop e celular", async (t) => {
  const server = express()
    .use(express.static("../dist"))
    .get("/conversas", (req, res) =>
      res.sendFile("index.html", { root: "../dist" }),
    )
    .listen(0, "localhost");
  t.after(() => server.close());
  await once(server, "listening");
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  t.after(() => browser.close());
  const url = "http://localhost:" + server.address().port + "/conversas";
  for (const width of [1366, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: 820 },
      colorScheme: width === 390 ? "dark" : "light",
    });
    page.setDefaultTimeout(5500);
    const c = {
      id: "thread",
      name: "Pessoa de teste",
      service: "Pintura",
      status: "ACTIVE",
      unread: 1,
    };
    const history = [
      {
        id: "one",
        seq: "1",
        type: "TEXT",
        content: "<script>erro</script>",
        sender_id: "other",
        created_at: new Date().toISOString(),
      },
    ];
    let count = 1;
    await page.routeWebSocket("**/api/v1/live", (ws) =>
      ws.send(JSON.stringify({ live: true })),
    );
    await page.route("**/api/v1/**", (route) => {
      const req = route.request(),
        path = new URL(req.url()).pathname.split("/api/v1/")[1];
      if (path === "notifications/read-all") count = 0;
      if (path.endsWith("/messages") && req.method() === "POST")
        history.unshift({
          ...history[0],
          id: "two",
          seq: "2",
          sender_id: "me",
          content: req.postDataJSON().content,
        });
      const json =
        {
          me: { id: "me", name: "Conta teste", role: "CLIENT" },
          categories: [],
          communication: { enabled: true },
          conversations: [c],
          "conversations/thread": c,
          "conversations/thread/messages": history,
          "notifications/unread-count": { count },
          notifications: [
            {
              id: "notice",
              title: "Nova mensagem",
              resource_id: c.id,
              created_at: history[0].created_at,
              type: "NEW_MESSAGE",
            },
          ],
        }[path] ?? {};
      return route.fulfill({
        json,
        headers: {
          "Access-Control-Allow-Origin": new URL(url).origin,
          "Access-Control-Allow-Credentials": "true",
        },
      });
    });
    await page.goto(url);
    await page.getByText(c.name, { exact: true }).click();
    await page
      .getByText("<script>erro</script>", { exact: false })
      .first()
      .waitFor();
    const field = page.getByRole("textbox", { name: "Mensagem" });
    await field.fill("Texto sintético");
    await field.press("Enter");
    await page.getByText("Texto sintético", { exact: false }).first().waitFor();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    await page.getByRole("button", { name: "Voltar às conversas" }).click();
    await page.getByRole("button", { name: /Notificações, 1/ }).click();
    await page.getByText("Ver todas").click();
    await page.getByText("Marcar todas como lidas").click();
    await page.getByRole("button", { name: /Notificações, 0/ }).waitFor();
    await page.close();
  }
});
