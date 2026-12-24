const dayNames = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
// Matches the import limits in backend/src/records/sales-csv.ts, with room left for filled-in portions.
const maxRows = 1000;
const maxBytes = 50000;

function cell(value: string) {
  // Excel garbles accents in a CSV that starts with "sep=", so "Crème" is written as "Creme". The import only reads the ID.
  const text = value.normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim().slice(0, 100);
  // Spreadsheet apps run cells that start with these characters as formulas.
  const safe = /^[=+\-@]/.test(text) ? "'" + text : text;
  return /[";,]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** One row per menu per day, oldest day first and ending on `today` (YYYY-MM-DD). Only portions and condition are left to fill in. */
export function buildSalesTemplate(menus: { id: number; name: string }[], days: number, today: string) {
  const end = new Date(today + "T00:00:00Z").getTime();
  const blocks: { date: string; text: string }[] = [];
  let rows = 0;
  let bytes = 0;
  for (let back = 0; back < days; back++) {
    const date = new Date(end - back * 86400000);
    const iso = date.toISOString().slice(0, 10);
    const text = menus
      .map(menu => `${iso};${dayNames[date.getUTCDay()]};${menu.id};${cell(menu.name)};;normal\r\n`)
      .join("");
    const size = new TextEncoder().encode(text).length;
    if (rows + menus.length > maxRows || bytes + size > maxBytes) break;
    rows += menus.length;
    bytes += size;
    blocks.unshift({ date: iso, text });
  }
  return {
    // "sep=;" makes Excel split the columns under both Indonesian and English regional settings.
    csv: "sep=;\r\ntanggal;hari;menu_id;nama_menu;porsi;kondisi\r\n" + blocks.map(block => block.text).join(""),
    from: blocks[0]?.date ?? today,
    days: blocks.length,
    rows,
  };
}
