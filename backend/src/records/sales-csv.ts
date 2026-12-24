import { BadRequestException } from "@nestjs/common";
import { saleConditionError } from "./sale-rules";

const columns = ["menu_id", "tanggal", "porsi", "kondisi"];
// Filled in by the template to help people; the import does not need them.
const optionalColumns = ["hari", "nama_menu"];
const dayNames = ["minggu", "senin", "selasa", "rabu", "kamis", "jumat", "sabtu"];
const conditions = ["normal", "stockout", "tutup"] as const;
type Condition = (typeof conditions)[number];
export type CsvIssue = { line: number; message: string };
export type CsvSale = {
  line: number;
  menuId: number;
  businessDate: string;
  quantity: number;
  condition: Condition;
  closed: boolean;
  stockout: boolean;
};

function cells(line: string, separator: string) {
  if (line.length > 256) return null;
  const cell = new RegExp(`\\s*(?:"((?:""|[^"])*)"|([^"${separator}]*?))\\s*(${separator}|$)`, "gy");
  const values: string[] = [];
  let index = 0;
  do {
    cell.lastIndex = index;
    const match = cell.exec(line);
    if (!match) return null;
    values.push((match[1]?.replaceAll('""', '"') ?? match[2]).trim());
    index = cell.lastIndex;
    if (!match[3]) return values;
  } while (index <= line.length);
  return values;
}

function calendarDate(year: string, month: string, day: string) {
  const text = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  const date = new Date(text + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === text ? text : null;
}

// Excel rewrites 2026-12-24 as 24/12/2026 or 12/24/2026, depending on the computer.
// The day name in the same row shows which order is right, so nothing is guessed.
function slashDates(value: string, dayName: string) {
  const match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(value);
  if (!match) return null;
  const [, first, second, year] = match;
  const check = (date: string | null) =>
    date && dayNames[new Date(date + "T00:00:00Z").getUTCDay()] === dayName.toLowerCase() ? date : null;
  return { dayFirst: check(calendarDate(year, second, first)), monthFirst: check(calendarDate(year, first, second)) };
}

export function parseSalesCsv(csv: string, today: string) {
  if (Buffer.byteLength(csv, "utf8") > 60000)
    throw new BadRequestException("Ukuran CSV maksimal 60 KB.");

  // The template's "sep=;" line is for Excel, which hides it, so it is left out of the line numbers too.
  const lines = csv.replace(/^\uFEFF/, "").replace(/^"?sep=.[";,]*(?:\r\n|\r|\n)/i, "").split(/\r\n|\r|\n/)
    .map((text, index) => ({ text, line: index + 1 }))
    .filter(({ text }) => /[^\s;,"]/.test(text));
  const header = lines.shift();
  if (!header) throw new BadRequestException("File CSV kosong.");
  const separator = header.text.includes(";") ? ";" : ",";
  const names = cells(header.text, separator);
  if (!names || new Set(names).size !== names.length || columns.some(name => !names.includes(name)) ||
    names.some(name => !columns.includes(name) && !optionalColumns.includes(name)))
    throw new BadRequestException("Kolom CSV harus berisi menu_id, tanggal, porsi, kondisi. Gunakan template dari halaman.");
  if (!lines.length || lines.length > 1000)
    throw new BadRequestException("Satu file harus berisi 1 sampai 1.000 baris penjualan.");

  const indices = columns.map(name => names.indexOf(name));
  const dayIndex = names.indexOf("hari");
  const parsed = lines.map(({ text, line }) => {
    const values = cells(text, separator);
    if (values?.length !== names.length) return { line, values: null, slash: null };
    return { line, values, slash: dayIndex < 0 ? null : slashDates(values[indices[1]], values[dayIndex]) };
  });
  // One file comes from one computer, so every row uses the order that fits most rows.
  const dayFirst = parsed.filter(row => row.slash?.dayFirst).length;
  const monthFirst = parsed.filter(row => row.slash?.monthFirst).length;
  const sales: CsvSale[] = [];
  const issues: CsvIssue[] = [];
  const seen = new Map<string, number>();
  let skipped = 0;
  for (const { line, values, slash } of parsed) {
    if (!values) {
      issues.push({ line, message: `Format baris tidak valid. Gunakan ${names.length} kolom pada satu baris.` });
      continue;
    }
    const [id, rawDate, rawPortions, rawFlag] = indices.map(index => values[index]);
    const flag = rawFlag.toLowerCase();
    if (rawPortions === "" && (flag === "" || flag === "normal")) {
      skipped++;
      continue;
    }
    const portions = rawPortions === "" && flag === "tutup" ? "0" : rawPortions;
    let businessDate = rawDate;
    if (slash) {
      const date = dayFirst > monthFirst ? slash.dayFirst
        : monthFirst > dayFirst ? slash.monthFirst
        : slash.dayFirst === slash.monthFirst ? slash.dayFirst : null;
      if (!date) {
        issues.push({ line, message: "Tanggal tidak cocok dengan kolom hari. Periksa keduanya, atau tulis tanggal dengan format YYYY-MM-DD." });
        continue;
      }
      businessDate = date;
    }
    const menuId = Number(id);
    const quantity = Number(portions);
    const condition = conditions.find(candidate => candidate === flag);
    const date = new Date(businessDate + "T00:00:00Z");
    let message: string | undefined;
    if (!/^\d+$/.test(id) || menuId < 1 || menuId > 2147483647)
      message = "Isi menu_id dengan ID menu yang terdaftar.";
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(businessDate) || businessDate < "1000-01-01" ||
      !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== businessDate)
      message = "Gunakan tanggal kalender yang valid dengan format YYYY-MM-DD.";
    else if (portions === "" && flag === "stockout")
      message = "Isi porsi yang terjual sebelum stok habis.";
    else if (!/^\d+$/.test(portions) || quantity > 1000000)
      message = "Porsi harus bilangan bulat antara 0 dan 1.000.000.";
    else if (!condition)
      message = "Kondisi harus normal, stockout, atau tutup.";
    if (message || !condition) {
      issues.push({ line, message: message ?? "Kondisi tidak valid." });
      continue;
    }

    const sale = { line, menuId, businessDate, quantity, condition, closed: condition === "tutup", stockout: condition === "stockout" };
    const conditionError = saleConditionError(sale, today);
    const key = `${menuId}:${businessDate}`;
    const previous = seen.get(key);
    if (conditionError) issues.push({ line, message: conditionError });
    else if (previous !== undefined) issues.push({ line, message: `Menu dan tanggal sudah muncul di baris ${previous}.` });
    else {
      seen.set(key, line);
      sales.push(sale);
    }
  }
  if (skipped && !sales.length && !issues.length)
    throw new BadRequestException("Belum ada porsi yang diisi. Isi kolom porsi lalu periksa lagi.");
  return { sales, issues, skipped };
}
