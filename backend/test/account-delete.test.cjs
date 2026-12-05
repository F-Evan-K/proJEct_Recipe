require("dotenv/config");
require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const { Test } = require("@nestjs/testing");
const { AppModule, configureApp } = require("../dist/app");
const { PrismaService } = require("../dist/prisma.service");
const { hashPassword } = require("../dist/auth/password");
const { assertNotLastAdmin } = require("../dist/auth/auth.service");

test("the last active admin cannot delete themselves", () => {
  assert.throws(() => assertNotLastAdmin(0), (e) => e.getStatus() === 409);
  assert.doesNotThrow(() => assertNotLastAdmin(1));
});

test("accounts can be deleted by their owner or, for staff, by an admin", async (t) => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = module.createNestApplication();
  configureApp(app);
  await app.init();
  const db = app.get(PrismaService), server = app.getHttpServer();
  const key = "account-delete-" + Date.now(), password = "synthetic-password-123";
  const created = [];
  const make = async (name, role) => {
    const user = await db.user.create({ data: { name, email: key + "-" + name + "@example.test", passwordHash: await hashPassword(password), role, active: true } });
    created.push(user.id);
    return user;
  };
  const login = async (user) => {
    const client = request.agent(server).set("X-KitchenFlow-Request", "1");
    await client.post("/api/v1/auth/login").send({ email: user.email, password }).expect(201);
    return client;
  };
  try {
    await t.test("staff deletes their own account with the right password only", async () => {
      const user = await make("self", "STAFF");
      const client = await login(user), other = await login(user);
      await client.delete("/api/v1/auth/me").send({ password: "wrong-password-xyz" }).expect(401);
      await request(server).delete("/api/v1/auth/me").send({ password }).expect(403);
      const res = await client.delete("/api/v1/auth/me").send({ password }).expect(200);
      assert.match(String(res.headers["set-cookie"]), /kitchenflow\.sid=;/);
      assert.equal(await db.user.findUnique({ where: { id: user.id } }), null);
      assert.equal(await db.session.count({ where: { userId: user.id } }), 0);
      await other.get("/api/v1/auth/me").expect(401);
      await request(server).post("/api/v1/auth/login").set("X-KitchenFlow-Request", "1").send({ email: user.email, password }).expect(401);
    });

    await t.test("admins delete staff accounts, never admin accounts", async () => {
      const admin = await make("admin", "ADMIN"), staff = await make("staff", "STAFF"), otherAdmin = await make("admin2", "ADMIN");
      const adminClient = await login(admin), staffClient = await login(staff);
      await staffClient.delete("/api/v1/auth/users/" + otherAdmin.id).expect(403);
      await adminClient.delete("/api/v1/auth/users/" + otherAdmin.id).expect(403);
      await adminClient.delete("/api/v1/auth/users/999999999").expect(404);
      await adminClient.delete("/api/v1/auth/users/" + staff.id).expect(200);
      await staffClient.get("/api/v1/auth/me").expect(401);
      const list = (await adminClient.get("/api/v1/auth/users").expect(200)).body;
      assert.ok(!list.some((u) => u.id === staff.id));
    });

    await t.test("an admin can delete their own account while another admin remains", async () => {
      const admin = await make("leaving-admin", "ADMIN");
      await make("remaining-admin", "ADMIN");
      const client = await login(admin);
      await client.delete("/api/v1/auth/me").send({ password }).expect(200);
      assert.equal(await db.user.findUnique({ where: { id: admin.id } }), null);
    });
  } finally {
    await db.user.deleteMany({ where: { id: { in: created } } });
    await app.close();
  }
});
