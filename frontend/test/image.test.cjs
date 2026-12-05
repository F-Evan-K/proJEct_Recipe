const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const source = fs.readFileSync(path.join(__dirname, "../src/utils/image.ts"), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const mod = { exports: {} };
new Function("exports", "require", "module", compiled)(mod.exports, require, mod);
const { fitWithin, menuPhotoUrl } = mod.exports;

test("photos are shrunk to fit 800px without changing their shape", () => {
  assert.deepEqual(fitWithin(4000, 3000, 800), { width: 800, height: 600 });
  assert.deepEqual(fitWithin(1080, 1920, 800), { width: 450, height: 800 });
  assert.deepEqual(fitWithin(640, 480, 800), { width: 640, height: 480 });
  assert.deepEqual(fitWithin(5000, 1, 800), { width: 800, height: 1 });
});

test("photo URL changes when the photo is replaced; no photo keeps the emoji", () => {
  assert.equal(menuPhotoUrl("/api/v1", 3, null), undefined);
  assert.equal(menuPhotoUrl("/api/v1", 3, undefined), undefined);
  assert.equal(
    menuPhotoUrl("/api/v1", 3, "2026-12-05T01:02:03.000Z"),
    "/api/v1/menus/3/photo?v=2026-12-05T01%3A02%3A03.000Z",
  );
});
