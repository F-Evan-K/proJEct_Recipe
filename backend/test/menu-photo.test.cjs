require("dotenv/config");
require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const { Test } = require("@nestjs/testing");
const { AppModule, configureApp } = require("../dist/app");
const { PrismaService } = require("../dist/prisma.service");
const { hashPassword } = require("../dist/auth/password");
const { detectImageType } = require("../dist/catalog/image");

// 1x1 transparent PNG.
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

test("image type comes from the file bytes, not the name", () => {
  assert.equal(detectImageType(png), "image/png");
  assert.equal(detectImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0])), "image/jpeg");
  assert.equal(detectImageType(Buffer.from("RIFF\0\0\0\0WEBPVP8 ", "latin1")), "image/webp");
  assert.equal(detectImageType(Buffer.from("<svg onload=alert(1)>")), null);
  assert.equal(detectImageType(Buffer.alloc(0)), null);
});

test("admins upload, replace and remove a menu photo; staff can only view it", async (t) => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = module.createNestApplication();
  configureApp(app);
  await app.init();
  const db = app.get(PrismaService), server = app.getHttpServer();
  const key = "menu-photo-" + Date.now(), password = "synthetic-password-123";
  const users = [], menus = [];
  try {
    for (const role of ["ADMIN", "STAFF"])
      users.push(await db.user.create({ data: { name: "Photo " + role, email: key + "-" + role.toLowerCase() + "@example.test", passwordHash: await hashPassword(password), role, active: true } }));
    const menu = await db.menuItem.create({ data: { name: "Synthetic photo " + key, category: "Test", price: 1000 } });
    menus.push(menu);
    const admin = request.agent(server).set("X-KitchenFlow-Request", "1");
    await admin.post("/api/v1/auth/login").send({ email: users[0].email, password }).expect(201);
    const staff = request.agent(server).set("X-KitchenFlow-Request", "1");
    await staff.post("/api/v1/auth/login").send({ email: users[1].email, password }).expect(201);
    const url = "/api/v1/menus/" + menu.id + "/photo";

    await t.test("a menu without a photo keeps working as before", async () => {
      await admin.get(url).expect(404);
      const listed = (await admin.get("/api/v1/menus").expect(200)).body.find((m) => m.id === menu.id);
      assert.equal(listed.photo, null);
      assert.equal(listed.emoji, "🍽️");
    });

    await t.test("upload stores the bytes and serves them back safely", async () => {
      const saved = (await admin.put(url).attach("photo", png, { filename: "x.png", contentType: "image/png" }).expect(200)).body;
      assert.equal(saved.mimeType, "image/png");
      assert.equal(saved.size, png.length);
      const got = await staff.get(url).buffer(true).parse((res, cb) => { const c = []; res.on("data", (d) => c.push(d)); res.on("end", () => cb(null, Buffer.concat(c))); }).expect(200);
      assert.equal(got.headers["content-type"], "image/png");
      assert.equal(got.headers["x-content-type-options"], "nosniff");
      assert.ok(Buffer.compare(got.body, png) === 0);
      const listed = (await staff.get("/api/v1/menus").expect(200)).body.find((m) => m.id === menu.id);
      assert.ok(listed.photo.updatedAt);
      assert.equal(listed.photo.data, undefined, "menu list must never carry image bytes");
    });

    await t.test("only admins can change photos, and only real images are accepted", async () => {
      await staff.put(url).attach("photo", png, "x.png").expect(403);
      await staff.delete(url).expect(403);
      await admin.put(url).attach("photo", Buffer.from("not an image"), { filename: "fake.png", contentType: "image/png" }).expect(400);
      await admin.put(url).expect(400);
      const big = Buffer.concat([png.subarray(0, 8), Buffer.alloc(1024 * 1024 + 10)]);
      await admin.put(url).attach("photo", big, "big.png").expect(413);
      await admin.put("/api/v1/menus/999999999/photo").attach("photo", png, "x.png").expect(404);
      await request(server).put(url).attach("photo", png, "x.png").expect(403);
    });

    await t.test("removing the photo falls back to the emoji", async () => {
      await admin.delete(url).expect(200);
      await admin.get(url).expect(404);
      await admin.delete(url).expect(404);
    });
  } finally {
    await db.menuItem.deleteMany({ where: { id: { in: menus.map((m) => m.id) } } });
    await db.user.deleteMany({ where: { id: { in: users.map((u) => u.id) } } });
    await app.close();
  }
});
