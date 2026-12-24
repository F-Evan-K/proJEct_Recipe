const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const source = fs.readFileSync(path.join(__dirname, "../src/utils/sales-template.ts"), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const mod = { exports: {} };
new Function("exports", "require", "module", compiled)(mod.exports, require, mod);
const { buildSalesTemplate } = mod.exports;

test("template lists every menu per day with only portions left empty", () => {
  const template = buildSalesTemplate([{ id: 1, name: "Ayam Geprek" }, { id: 2, name: "Mie; Goreng" }], 2, "2027-01-01");
  assert.deepEqual(template.csv.split("\r\n"), [
    "sep=;",
    "tanggal;hari;menu_id;nama_menu;porsi;kondisi",
    "2026-12-31;Kamis;1;Ayam Geprek;;normal",
    '2026-12-31;Kamis;2;"Mie; Goreng";;normal',
    "2027-01-01;Jumat;1;Ayam Geprek;;normal",
    '2027-01-01;Jumat;2;"Mie; Goreng";;normal',
    "",
  ]);
  assert.deepEqual([template.from, template.days, template.rows], ["2026-12-31", 2, 4]);
});

test("template never exceeds what one import accepts", () => {
  const menus = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, name: "Menu dengan nama yang cukup panjang " + i }));
  const template = buildSalesTemplate(menus, 84, "2026-12-24");
  assert.ok(template.rows <= 1000 && Buffer.byteLength(template.csv) < 60000);
  assert.ok(template.days < 84 && template.csv.includes("2026-12-24"));
  assert.equal(buildSalesTemplate([], 7, "2026-12-24").rows, 0);
});

test("menu names stay readable and cannot run as spreadsheet formulas", () => {
  assert.match(buildSalesTemplate([{ id: 1, name: "Cr\u00e8me Br\u00fbl\u00e9e" }], 1, "2026-12-24").csv, /;1;Creme Brulee;/);
  assert.match(buildSalesTemplate([{ id: 1, name: "=1+1" }], 1, "2026-12-24").csv, /;1;'=1\+1;/);
});
