import { useEffect, useState } from "react";
import { apiMode, apiRequest } from "../services/api";
import { jakartaToday, tomorrowDate, type ForecastEvaluation, type ForecastResult, type Sale } from "../types/forecast";
import { dailySeries, shiftDate, weekDates, type DayPoint } from "../utils/dashboard";

export type DashboardData = {
  loading: boolean;
  error: string;
  today: string;
  dates: string[];
  series: DayPoint[];
  weekTotal: number | null;
  tomorrow: { total: number; version: string; byMenu: Map<number, number> } | null;
};

/** Real sales and saved estimates for the dashboard (API mode only). */
export function useDashboardData(period: string): DashboardData {
  const today = jakartaToday();
  const dates = weekDates(today, period);
  const [sales, setSales] = useState<Sale[]>([]);
  const [evaluation, setEvaluation] = useState<ForecastEvaluation["rows"]>([]);
  const [tomorrow, setTomorrow] = useState<DashboardData["tomorrow"]>(null);
  const [loading, setLoading] = useState(apiMode);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!apiMode) return;
    const abort = new AbortController();
    const from = shiftDate(today, -13);
    setLoading(true);
    Promise.all([
      apiRequest<Sale[]>("/sales", { signal: abort.signal }),
      apiRequest<ForecastEvaluation>(`/forecast-evaluation?from=${from}&to=${today}`, { signal: abort.signal }).catch(() => null),
      apiRequest<{ run: { result: ForecastResult } | null }>("/forecast-runs?targetDate=" + tomorrowDate(), { signal: abort.signal }).catch(() => ({ run: null })),
    ])
      .then(([saleRows, evaluated, latest]) => {
        setSales(saleRows);
        setEvaluation(evaluated?.rows ?? []);
        const ready = (latest.run?.result.items ?? []).filter((i) => i.status === "READY" && i.quantity !== null);
        setTomorrow(
          ready.length
            ? {
                total: ready.reduce((a, i) => a + (i.quantity ?? 0), 0),
                version: latest.run!.result.version,
                byMenu: new Map(ready.map((i) => [i.menuId, i.quantity as number])),
              }
            : null,
        );
        setError("");
      })
      .catch((e) => {
        if (!abort.signal.aborted) setError(e instanceof Error ? e.message : "Data dashboard gagal dimuat.");
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [today]);

  const series = dailySeries(
    dates,
    sales,
    evaluation.map((r) => ({ targetDate: r.targetDate, predicted: r.predicted })),
  );
  const actual = series.filter((p) => p.actual !== null);
  return {
    loading,
    error,
    today,
    dates,
    series,
    weekTotal: actual.length ? actual.reduce((a, p) => a + (p.actual ?? 0), 0) : null,
    tomorrow,
  };
}
