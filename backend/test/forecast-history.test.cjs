require("dotenv/config");
require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const { Test } = require("@nestjs/testing");
const { AppModule, configureApp } = require("../dist/app");
const { PrismaService } = require("../dist/prisma.service");
const { hashPassword } = require("../dist/auth/password");
const { metrics, evaluateForecasts } = require("../dist/forecast/evaluate");

test("metrics report MAE, RMSE, WAPE and bias in portions", () => {
  assert.deepEqual(
    metrics([
      { predicted: 10, actual: 8 },
      { predicted: 4, actual: 8 },
    ]),
    { scored: 2, mae: 3, rmse: 3.162, wape: 37.5, bias: -1 },
  );
  assert.equal(metrics([{ predicted: 2, actual: 0 }]).wape, null);
  assert.deepEqual(metrics([]), { scored: 0, mae: null, rmse: null, wape: null, bias: null });
});

test("closed, stockout and missing sales are skipped, never scored as zero", () => {
  const f = (targetDate, quantity) => ({ targetDate, menuId: 1, name: "A", quantity, runId: 1, modelVersion: "v" });
  const result = evaluateForecasts(
    [f("2026-01-01", 10), f("2026-01-02", 10), f("2026-01-03", 10), f("2026-01-04", 10)],
    [
      { menuId: 1, businessDate: "2026-01-01", quantity: 12, closed: false, stockout: false },
      { menuId: 1, businessDate: "2026-01-02", quantity: 0, closed: true, stockout: false },
      { menuId: 1, businessDate: "2026-01-03", quantity: 4, closed: false, stockout: true },
    ],
  );
  assert.equal(result.overall.scored, 1);
  assert.equal(result.overall.mae, 2);
  assert.deepEqual(result.menus[0].skipped, { noSale: 1, closed: 1, stockout: 1 });
  assert.deepEqual(
    result.rows.map((r) => [r.targetDate, r.status]),
    [
      ["2026-01-04", "NO_SALE"],
      ["2026-01-03", "STOCKOUT"],
      ["2026-01-02", "CLOSED"],
      ["2026-01-01", "SCORED"],
    ],
  );
});

test("forecasts are saved and compared with later sales", async (t) => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = module.createNestApplication();
  configureApp(app);
  await app.init();
  const db = app.get(PrismaService), server = app.getHttpServer();
  const key = "forecast-history-" + Date.now();
  const originalFetch = global.fetch, originalKey = process.env.ML_SERVICE_KEY;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const day = (offset) => {
    const d = new Date(today + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + offset);
    return d.toISOString().slice(0, 10);
  };
  const targetDate = day(1);
  const runIds = [];
  let owner, menu, other;
  try {
    const password = "Synthetic-test-only-password";
    owner = await db.user.create({ data: { name: "Synthetic history test", email: key + "@example.test", passwordHash: await hashPassword(password), role: "STAFF", active: true } });
    menu = await db.menuItem.create({ data: { name: key, category: "Temporary synthetic fixture", price: 0 } });
    other = await db.menuItem.create({ data: { name: key + "-eval", category: "Temporary synthetic fixture", price: 0 } });
    const client = request.agent(server).set("X-KitchenFlow-Request", "1");
    await client.post("/api/v1/auth/login").send({ email: owner.email, password }).expect(201);

    await t.test("a forecast run is stored with its items and can be reloaded", async () => {
      process.env.ML_SERVICE_KEY = "synthetic-service-key";
      global.fetch = async () =>
        new Response(JSON.stringify({
          targetDate, version: "daily-sales-v1", dataHash: "a".repeat(64), status: "PARTIAL",
          windowStart: day(-83), windowEnd: day(0),
          items: [
            { menuId: menu.id, name: menu.name, status: "READY", quantity: 31, method: "weekday_mean", observations: 70, warnings: [] },
            { menuId: 999999999, status: "READY", quantity: 5 },
          ],
        }), { status: 200 });
      const { body } = await client.post("/api/v1/forecast-runs").send({ targetDate }).expect(201);
      runIds.push(body.runId);
      assert.ok(Number.isInteger(body.runId));
      assert.ok(!Number.isNaN(Date.parse(body.generatedAt)));
      assert.equal(body.items[0].quantity, 31);
      const stored = await db.forecastRunItem.findMany({ where: { runId: body.runId } });
      assert.deepEqual(stored.map((i) => [i.menuId, i.quantity, i.method]), [[menu.id, 31, "weekday_mean"]]);
      const latest = await client.get("/api/v1/forecast-runs").query({ targetDate }).expect(200);
      assert.equal(latest.body.run.id, body.runId);
      assert.equal(latest.body.run.result.items[0].quantity, 31);
      assert.equal(latest.body.run.result.version, "daily-sales-v1");
      await client.get("/api/v1/forecast-runs").query({ targetDate: "2026-13-40" }).expect(400);
      // An incomplete model response is passed through but never stored.
      global.fetch = async () => new Response(JSON.stringify({ status: "INSUFFICIENT_DATA", items: [] }), { status: 200 });
      const before = await db.forecastRun.count();
      const partial = await client.post("/api/v1/forecast-runs").send({ targetDate }).expect(201);
      assert.equal(partial.body.runId, undefined);
      assert.equal(await db.forecastRun.count(), before);
      await request(server).get("/api/v1/forecast-runs").query({ targetDate }).expect(401);
    });

    await t.test("evaluation uses the latest run per date and skips stockout and missing sales", async () => {
      const saveRun = async (date, quantity) => {
        const run = await db.forecastRun.create({
          data: {
            targetDate: new Date(date + "T00:00:00Z"), modelVersion: "daily-sales-v1", dataHash: "", status: "READY", result: {},
            items: { create: [{ menuId: other.id, status: "READY", quantity }] },
          },
        });
        runIds.push(run.id);
      };
      await saveRun(day(-3), 100); // replaced by the later run below
      await saveRun(day(-3), 33);
      await saveRun(day(-2), 25);
      await saveRun(day(-1), 40);
      await saveRun(day(-4), 20);
      await db.dailySale.createMany({
        data: [
          { menuId: other.id, businessDate: new Date(day(-3) + "T00:00:00Z"), quantity: 30 },
          { menuId: other.id, businessDate: new Date(day(-2) + "T00:00:00Z"), quantity: 28 },
          { menuId: other.id, businessDate: new Date(day(-1) + "T00:00:00Z"), quantity: 12, stockout: true },
        ],
      });
      const { body } = await client.get("/api/v1/forecast-evaluation").query({ from: day(-5), to: day(0) }).expect(200);
      const row = body.menus.find((m) => m.menuId === other.id);
      assert.deepEqual(
        { scored: row.scored, mae: row.mae, rmse: row.rmse, wape: row.wape, bias: row.bias },
        { scored: 2, mae: 3, rmse: 3, wape: 10.345, bias: 0 },
      );
      assert.deepEqual(row.skipped, { noSale: 1, closed: 0, stockout: 1 });
      await client.get("/api/v1/forecast-evaluation").query({ from: day(0), to: day(-5) }).expect(400);
      await client.get("/api/v1/forecast-evaluation").query({ from: day(-400), to: day(0) }).expect(400);
    });
  } finally {
    global.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.ML_SERVICE_KEY; else process.env.ML_SERVICE_KEY = originalKey;
    await db.forecastRun.deleteMany({ where: { id: { in: runIds } } });
    for (const m of [menu, other].filter(Boolean)) {
      await db.dailySale.deleteMany({ where: { menuId: m.id } });
      await db.menuItem.delete({ where: { id: m.id } });
    }
    if (owner) await db.user.delete({ where: { id: owner.id } });
    await app.close();
  }
});
