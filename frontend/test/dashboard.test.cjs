const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const source = fs.readFileSync(path.join(__dirname, "../src/utils/dashboard.ts"), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const mod = { exports: {} };
new Function("exports", "require", "module", compiled)(mod.exports, require, mod);
const { weekDates, dailySeries, niceMax, linePath, chartPoints, dayLabel, rangeLabel, ingredientEmoji } = mod.exports;

test("this week ends today; last week is the 7 days before", () => {
  assert.deepEqual(weekDates("2026-12-06", "Minggu ini"), [
    "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06",
  ]);
  const last = weekDates("2026-12-06", "Minggu lalu");
  assert.equal(last[0], "2026-11-23");
  assert.equal(last[6], "2026-11-29");
});

test("daily totals skip closed days and keep missing days empty", () => {
  const sales = [
    { businessDate: "2026-12-01T00:00:00.000Z", quantity: 40, closed: false },
    { businessDate: "2026-12-01T00:00:00.000Z", quantity: 25, closed: false },
    { businessDate: "2026-12-02T00:00:00.000Z", quantity: 0, closed: true },
  ];
  const predictions = [
    { targetDate: "2026-12-01", predicted: 60 },
    { targetDate: "2026-12-03", predicted: 30 },
    { targetDate: "2026-12-03", predicted: 12 },
  ];
  assert.deepEqual(dailySeries(["2026-12-01", "2026-12-02", "2026-12-03"], sales, predictions), [
    { date: "2026-12-01", actual: 65, predicted: 60 },
    { date: "2026-12-02", actual: null, predicted: null },
    { date: "2026-12-03", actual: null, predicted: 42 },
  ]);
});

test("axis maximum is a round number above the data", () => {
  assert.equal(niceMax([]), 4);
  assert.equal(niceMax([null, 0]), 4);
  assert.equal(niceMax([65, 120, 287]), 300);
  assert.equal(niceMax([7]), 8);
  assert.equal(niceMax([1430]), 1600);
});

test("line path leaves gaps for missing days and marks lone points", () => {
  assert.equal(linePath([0, 100, null, 50], 100, 300), "M0 195 L100 15 M300 105 h0.01");
  assert.equal(linePath([null, null], 100), "");
  assert.equal(linePath([50], 100), "M350 105 h0.01");
  assert.deepEqual(chartPoints([null, 100, 0], 100, 300), [{ x: 150, y: 15 }, { x: 300, y: 195 }]);
});

test("labels are Indonesian", () => {
  assert.equal(dayLabel("2026-11-09"), "Sen, 9");
  assert.equal(rangeLabel("2026-11-09", "2026-11-15"), "9–15 Nov 2026");
  assert.equal(rangeLabel("2026-11-30", "2026-12-06"), "30 Nov – 6 Des 2026");
  assert.equal(rangeLabel("2026-12-29", "2027-01-04"), "29 Des 2026 – 4 Jan 2027");
});

test("stock alerts keep the demo icons and pick one by category otherwise", () => {
  assert.equal(ingredientEmoji("Daging ayam", "Protein"), "🍗");
  assert.equal(ingredientEmoji("Cabai hijau", "Sayuran"), "🌶️");
  assert.equal(ingredientEmoji("Daging sapi", "Protein"), "🥩");
  assert.equal(ingredientEmoji("Wortel", "Sayuran"), "🥬");
  assert.equal(ingredientEmoji("Tepung", "Dry goods"), "🌾");
  assert.equal(ingredientEmoji("Gas", "Lainnya"), "📦");
});
