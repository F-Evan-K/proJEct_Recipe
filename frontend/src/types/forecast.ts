export type ForecastMetric = { mae: number; wape: number | null };
export type ForecastResult = {
  targetDate: string; version: string; dataHash: string; windowStart: string; windowEnd: string;
  runId?: number; generatedAt?: string;
  status: "READY" | "PARTIAL" | "INSUFFICIENT_DATA";
  items: {
    menuId: number; name: string; status: "READY" | "INSUFFICIENT_DATA"; reason?: string;
    quantity: number | null; observations: number; missingDays: number; excludedDays: number;
    warnings: string[]; method: "random_forest" | "weekday_mean" | null;
    evaluation: {
      baseline: ForecastMetric; randomForest: ForecastMetric;
      trainCount: number; testCount: number; testStart: string; testEnd: string; protocol: string;
    } | null;
  }[];
};
export type AccuracyMetrics = { scored: number; mae: number | null; rmse: number | null; wape: number | null; bias: number | null };
export type ForecastEvaluation = {
  from: string; to: string;
  overall: AccuracyMetrics & { forecasts: number; skipped: number };
  menus: (AccuracyMetrics & { menuId: number; name: string; skipped: { noSale: number; closed: number; stockout: number } })[];
  rows: { targetDate: string; menuId: number; name: string; predicted: number; actual: number | null; error: number | null;
    status: "SCORED" | "NO_SALE" | "CLOSED" | "STOCKOUT"; modelVersion: string }[];
};
export function formatGeneratedAt(iso?: string) {
  if (!iso) return "";
  return new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}
export type Sale = { menuId: number; businessDate: string; quantity: number; closed: boolean; stockout: boolean; menu: { name: string } };
export function jakartaToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}
export function tomorrowDate() {
  const date = new Date(jakartaToday() + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}
