const { test } = require("node:test");
const assert = require("node:assert/strict");
const { parseSalesCsv } = require("../dist/records/sales-csv");

const today = "2026-12-24";
const header = "tanggal;hari;menu_id;nama_menu;porsi;kondisi";
const parse = (rows, head = header) => parseSalesCsv([head, ...rows].join("\r\n"), today);
const dates = result => result.sales.map(sale => sale.businessDate);

test("filled template is read, and rows without portions are skipped", () => {
  const result = parseSalesCsv("\uFEFFsep=;\r\n" + header + "\r\n" + [
    "2026-12-23;Rabu;1;Ayam Geprek;50;normal",
    "2026-12-23;Rabu;2;\"Mie; Goreng\";;normal",
    "2026-12-24;Kamis;1;Ayam Geprek;;tutup",
    "2026-12-24;Kamis;2;Mie Goreng;8;Stockout",
    ";;;;;",
  ].join("\r\n"), today);
  assert.deepEqual(result.issues, []);
  assert.equal(result.skipped, 1);
  assert.deepEqual(result.sales.map(s => [s.line, s.menuId, s.quantity, s.condition]), [
    [2, 1, 50, "normal"], [4, 1, 0, "tutup"], [5, 2, 8, "stockout"],
  ]);
});

test("dates rewritten by Excel are read in both orders", () => {
  assert.deepEqual(dates(parse(["05/12/2026;Sabtu;1;A;5;normal", "6/12/2026;Minggu;1;A;6;normal"])), ["2026-12-05", "2026-12-06"]);
  const us = "tanggal,hari,menu_id,nama_menu,porsi,kondisi";
  assert.deepEqual(dates(parse(["12/5/2026,Sabtu,1,A,5,normal", "12/6/2026,Minggu,1,A,6,normal"], us)), ["2026-12-05", "2026-12-06"]);
});

test("dates that cannot be confirmed are reported, not guessed", () => {
  // 9 May and 5 September 2026 are both Saturdays, so this row alone fits either order.
  assert.equal(parse(["09/05/2026;Sabtu;1;A;5;normal"]).issues.length, 1);
  assert.equal(parse(["05/12/2026;Senin;1;A;5;normal"]).issues.length, 1);
  assert.equal(parse(["2026-12-05;5;normal;1", "05/12/2026;5;normal;1"], "tanggal;porsi;kondisi;menu_id").issues[0].line, 3);
  // Another row settles the order for the whole file.
  assert.deepEqual(dates(parse(["09/05/2026;Sabtu;1;A;5;normal", "10/05/2026;Minggu;1;A;5;normal"])), ["2026-05-09", "2026-05-10"]);
});

test("problems in a template keep a clear message", () => {
  assert.throws(() => parse(["2026-12-24;Kamis;1;A;;normal"]), /Belum ada porsi/);
  assert.throws(() => parse(["1;2"], header + ";lain"), /Kolom CSV/);
  assert.match(parse(["2026-12-24;Kamis;1;A;;stockout"]).issues[0].message, /sebelum stok habis/);
  assert.match(parse(["2026-12-24;Kamis;1;A;x;normal"]).issues[0].message, /bilangan bulat/);
});
