const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const source = fs.readFileSync(path.join(__dirname, "../src/utils/plan.ts"), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const mod = { exports: {} };
new Function("exports", "require", "module", compiled)(mod.exports, require, mod);
const { planLine, clampBuffer } = mod.exports;

test("plan line matches the backend formula", () => {
  // Same numbers as backend test "plan buffer and confirmed incoming stock".
  assert.deepEqual(planLine(6, 4.5, 10, 1), {
    need: 6, buffer: 0.6, planned: 6.6, have: 4.5, incoming: 1, shortage: 1.1,
  });
  assert.equal(planLine(6, 4.5, 0, 0).shortage, 1.5);
  assert.equal(planLine(6, 4.5, 0, 5).shortage, 0);
});

test("buffer is limited to 0-50 percent", () => {
  assert.equal(clampBuffer(-3), 0);
  assert.equal(clampBuffer(75), 50);
  assert.equal(clampBuffer(12.345), 12.35);
  assert.equal(clampBuffer(NaN), 0);
});
