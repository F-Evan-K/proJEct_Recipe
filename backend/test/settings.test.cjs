require("dotenv/config");
require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const { Test } = require("@nestjs/testing");
const { AppModule, configureApp } = require("../dist/app");
const { PrismaService } = require("../dist/prisma.service");
const { hashPassword } = require("../dist/auth/password");

test("outlet settings, profile name and password changes", async (t) => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = module.createNestApplication();
  configureApp(app);
  await app.init();
  const db = app.get(PrismaService), server = app.getHttpServer();
  const key = "settings-" + Date.now(), password = "synthetic-password-123";
  const created = [];
  const original = await db.outletSetting.findUnique({ where: { id: 1 } });
  const make = async (name, role) => {
    const user = await db.user.create({ data: { name, email: key + "-" + name + "@example.test", passwordHash: await hashPassword(password), role, active: true } });
    created.push(user.id);
    return user;
  };
  const login = async (user, pw = password) => {
    const client = request.agent(server).set("X-KitchenFlow-Request", "1");
    await client.post("/api/v1/auth/login").send({ email: user.email, password: pw }).expect(201);
    return client;
  };
  try {
    const admin = await make("admin", "ADMIN"), staff = await make("staff", "STAFF");
    const adminClient = await login(admin), staffClient = await login(staff);

    await t.test("everyone reads the outlet settings; only admins change them", async () => {
      const body = { outletName: "  Dapur Uji  ", location: "Bandung", outletCode: "Outlet 02", defaultBufferPercent: 7.5 };
      await staffClient.put("/api/v1/settings").send(body).expect(403);
      const saved = (await adminClient.put("/api/v1/settings").send(body).expect(200)).body;
      assert.equal(saved.outletName, "Dapur Uji");
      assert.equal(saved.defaultBufferPercent, 7.5);
      const read = (await staffClient.get("/api/v1/settings").expect(200)).body;
      assert.deepEqual(
        [read.outletName, read.location, read.outletCode, read.defaultBufferPercent],
        ["Dapur Uji", "Bandung", "Outlet 02", 7.5],
      );
      await adminClient.put("/api/v1/settings").send({ ...body, defaultBufferPercent: 51 }).expect(400);
      await adminClient.put("/api/v1/settings").send({ ...body, outletName: "   " }).expect(400);
      await request(server).get("/api/v1/settings").expect(401);
    });

    await t.test("users rename themselves", async () => {
      const res = (await staffClient.patch("/api/v1/auth/me").send({ name: "  Staf Baru  " }).expect(200)).body;
      assert.equal(res.user.name, "Staf Baru");
      assert.equal((await staffClient.get("/api/v1/auth/me").expect(200)).body.user.name, "Staf Baru");
      await staffClient.patch("/api/v1/auth/me").send({ name: "" }).expect(400);
      await staffClient.patch("/api/v1/auth/me").send({ name: "x", role: "ADMIN" }).expect(400);
    });

    await t.test("password change needs the old password and signs out other devices", async () => {
      const otherDevice = await login(staff);
      const next = "new-synthetic-password-456";
      await staffClient.put("/api/v1/auth/me/password").send({ currentPassword: "wrong-password", newPassword: next }).expect(401);
      await staffClient.put("/api/v1/auth/me/password").send({ currentPassword: password, newPassword: "short" }).expect(400);
      await staffClient.put("/api/v1/auth/me/password").send({ currentPassword: password, newPassword: next }).expect(200);
      await staffClient.get("/api/v1/auth/me").expect(200);
      await otherDevice.get("/api/v1/auth/me").expect(401);
      await request(server).post("/api/v1/auth/login").set("X-KitchenFlow-Request", "1").send({ email: staff.email, password }).expect(401);
      await login(staff, next);
    });
  } finally {
    if (original) await db.outletSetting.update({ where: { id: 1 }, data: { outletName: original.outletName, location: original.location, outletCode: original.outletCode, defaultBufferPercent: original.defaultBufferPercent } });
    else await db.outletSetting.deleteMany({ where: { id: 1 } });
    await db.user.deleteMany({ where: { id: { in: created } } });
    await app.close();
  }
});
