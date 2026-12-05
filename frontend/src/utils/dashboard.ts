/** Pure helpers for the dashboard's real-data mode (API). Demo mode keeps Evan's illustration. */

export type DailySale = { businessDate: string; quantity: number; closed: boolean };
export type DailyPrediction = { targetDate: string; predicted: number };
export type DayPoint = { date: string; actual: number | null; predicted: number | null };

const DAY = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const MONTH = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

export function shiftDate(iso: string, days: number) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "Minggu ini" = the 7 days ending today; "Minggu lalu" = the 7 days before that. */
export function weekDates(today: string, period: string) {
  const end = period === "Minggu lalu" ? shiftDate(today, -7) : today;
  return Array.from({ length: 7 }, (_, i) => shiftDate(end, i - 6));
}

/** Daily totals. A day with no rows, or only closed rows, has no actual value. */
export function dailySeries(dates: string[], sales: DailySale[], predictions: DailyPrediction[]): DayPoint[] {
  return dates.map((date) => {
    const open = sales.filter((s) => s.businessDate.slice(0, 10) === date && !s.closed);
    const own = predictions.filter((p) => p.targetDate === date);
    return {
      date,
      actual: open.length ? open.reduce((a, s) => a + s.quantity, 0) : null,
      predicted: own.length ? own.reduce((a, p) => a + p.predicted, 0) : null,
    };
  });
}

/** Round the axis maximum up to a readable number (4 equal steps). */
export function niceMax(values: (number | null)[]) {
  const top = Math.max(0, ...values.filter((v): v is number => v !== null));
  if (top <= 0) return 4;
  const raw = top / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10].map((m) => m * power).find((s) => s >= raw)!;
  return Math.max(4, Math.ceil(step) * 4);
}

/** SVG path over a 700x210 box (lines at y 15..195). Gaps where a value is missing. */
export function linePath(values: (number | null)[], max: number, width = 700, top = 15, bottom = 195) {
  const x = (i: number) => (values.length === 1 ? width / 2 : (i * width) / (values.length - 1));
  const y = (v: number) => bottom - (v / max) * (bottom - top);
  let d = "";
  let open = false;
  values.forEach((v, i) => {
    if (v === null) {
      open = false;
      return;
    }
    const isolated = !open && (i === values.length - 1 || values[i + 1] === null);
    d += `${open ? "L" : "M"}${round(x(i))} ${round(y(v))}${isolated ? " h0.01" : ""} `;
    open = true;
  });
  return d.trim();
}

const round = (n: number) => Math.round(n * 10) / 10;

/** Point positions for the dot markers, in the same box as linePath. */
export function chartPoints(values: (number | null)[], max: number, width = 700, top = 15, bottom = 195) {
  return values.flatMap((v, i) =>
    v === null
      ? []
      : [{ x: round(values.length === 1 ? width / 2 : (i * width) / (values.length - 1)), y: round(bottom - (v / max) * (bottom - top)) }],
  );
}

export const dayLabel = (iso: string) => {
  const d = new Date(iso + "T00:00:00Z");
  return `${DAY[d.getUTCDay()]}, ${d.getUTCDate()}`;
};

/** "9–15 Nov 2026", or "28 Nov – 4 Des 2026" across months. */
export function rangeLabel(start: string, end: string) {
  const a = new Date(start + "T00:00:00Z"), b = new Date(end + "T00:00:00Z");
  const sameYear = a.getUTCFullYear() === b.getUTCFullYear();
  if (sameYear && a.getUTCMonth() === b.getUTCMonth())
    return `${a.getUTCDate()}–${b.getUTCDate()} ${MONTH[b.getUTCMonth()]} ${b.getUTCFullYear()}`;
  const left = `${a.getUTCDate()} ${MONTH[a.getUTCMonth()]}${sameYear ? "" : " " + a.getUTCFullYear()}`;
  return `${left} – ${b.getUTCDate()} ${MONTH[b.getUTCMonth()]} ${b.getUTCFullYear()}`;
}

export const longDate = (iso: string) => {
  const d = new Date(iso + "T00:00:00Z");
  return `${d.getUTCDate()} ${["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"][d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};

export const count = (n: number) => new Intl.NumberFormat("id-ID").format(n);

/** Emoji for a stock alert. Evan's two demo ingredients keep their icons. */
export function ingredientEmoji(name: string, category = "") {
  if (name === "Daging ayam") return "🍗";
  if (/cabai/i.test(name)) return "🌶️";
  const c = category.toLowerCase();
  if (c.includes("protein")) return "🥩";
  if (c.includes("sayur")) return "🥬";
  if (c.includes("dry")) return "🌾";
  return "📦";
}
