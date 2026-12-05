const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const source = fs.readFileSync(
  path.join(__dirname, "../src/utils/workspace.ts"),
  "utf8",
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const mod = { exports: {} };
new Function("exports", "require", "module", compiled)(
  mod.exports,
  require,
  mod,
);
const { aggregateRequirements, findIngredient, lowStock, lowStockMessage } =
  mod.exports;

const line = (ingredientId, name, unit, quantity) => ({
  ingredientId,
  name,
  unit,
  quantity,
});

test("requirements match stock by ingredient id, not by name", () => {
  const stock = [
    { id: 7, name: "Ayam fillet", category: "Protein", unit: "kg", qty: 4, min: 1 },
    { id: 9, name: "Ayam", category: "Protein", unit: "kg", qty: 50, min: 1 },
  ];
  // Recipe line still carries the old name, but the id points to ingredient 7.
  const foods = [
    { id: 1, portions: 10, chicken: 0, rice: 0, recipe: [line(7, "Ayam", "kg", 0.2)] },
  ];
  const [req] = aggregateRequirements(foods, stock);
  assert.equal(req.ingredientId, 7);
  assert.equal(req.have, 4);
  assert.equal(req.need, 2);
});

test("requirements sum the same ingredient across menus", () => {
  const stock = [{ id: 3, name: "Beras", category: "Dry", unit: "kg", qty: 10, min: 1 }];
  const foods = [
    { id: 1, portions: 3, chicken: 0, rice: 0, recipe: [line(3, "Beras", "kg", 0.1)] },
    { id: 2, portions: 7, chicken: 0, rice: 0, recipe: [line(3, "Beras", "kg", 0.1)] },
  ];
  const reqs = aggregateRequirements(foods, stock);
  assert.equal(reqs.length, 1);
  assert.equal(reqs[0].need, 1);
});

test("demo stock without ids still matches by name and unit", () => {
  const stock = [
    { name: "Daging ayam", category: "Protein", unit: "kg", qty: 18, min: 22 },
    { name: "Beras premium", category: "Dry", unit: "kg", qty: 32, min: 15 },
  ];
  const foods = [{ id: 1, portions: 10, chicken: 0.15, rice: 0.1 }];
  const reqs = aggregateRequirements(foods, stock);
  assert.deepEqual(
    reqs.map((r) => [r.name, r.need, r.have]),
    [
      ["Daging ayam", 1.5, 18],
      ["Beras premium", 1, 32],
    ],
  );
});

test("findIngredient resolves an id first, then a name", () => {
  const stock = [
    { id: 12, name: "12", category: "x", unit: "kg", qty: 0, min: 0 },
    { id: 5, name: "Cabai", category: "x", unit: "kg", qty: 0, min: 0 },
  ];
  assert.equal(findIngredient(stock, "5").name, "Cabai");
  assert.equal(findIngredient(stock, "Cabai").id, 5);
  assert.equal(findIngredient(stock, "missing"), undefined);
});

test("low stock message reflects real stock", () => {
  const ok = [{ name: "Beras", category: "x", unit: "kg", qty: 5, min: 1 }];
  assert.equal(lowStock(ok).length, 0);
  assert.match(lowStockMessage(ok), /Semua bahan/);
  const low = [
    { name: "Beras", category: "x", unit: "kg", qty: 0, min: 1 },
    { name: "Garam", category: "x", unit: "kg", qty: 5, min: 1 },
    { name: "Telur", category: "x", unit: "unit", qty: 2, min: 10 },
  ];
  assert.equal(lowStockMessage(low), "2 bahan di bawah batas minimum: beras, telur.");
});
