/**
 * Compare forecasts that were actually shown to the kitchen with the sales
 * recorded afterwards. Pure function: the controller loads the rows.
 *
 * Days marked closed or stockout are not scored: closed days have no demand
 * to predict, and stockout sales are capped by stock, so they understate
 * demand. Missing sales records are reported, never treated as zero.
 */
export type EvaluationForecast = {
  targetDate: string;
  menuId: number;
  name: string;
  quantity: number;
  runId: number;
  modelVersion: string;
};
export type EvaluationSale = {
  menuId: number;
  businessDate: string;
  quantity: number;
  closed: boolean;
  stockout: boolean;
};
export type RowStatus = "SCORED" | "NO_SALE" | "CLOSED" | "STOCKOUT";
export type Metrics = {
  scored: number;
  mae: number | null;
  rmse: number | null;
  wape: number | null;
  bias: number | null;
};

const round = (n: number) => Math.round(n * 1000) / 1000;

export function metrics(pairs: { predicted: number; actual: number }[]): Metrics {
  if (!pairs.length)
    return { scored: 0, mae: null, rmse: null, wape: null, bias: null };
  const errors = pairs.map((p) => p.predicted - p.actual);
  const absolute = errors.reduce((s, e) => s + Math.abs(e), 0);
  const volume = pairs.reduce((s, p) => s + p.actual, 0);
  return {
    scored: pairs.length,
    mae: round(absolute / pairs.length),
    rmse: round(Math.sqrt(errors.reduce((s, e) => s + e * e, 0) / pairs.length)),
    wape: volume > 0 ? round((absolute / volume) * 100) : null,
    bias: round(errors.reduce((s, e) => s + e, 0) / pairs.length),
  };
}

export function evaluateForecasts(
  forecasts: EvaluationForecast[],
  sales: EvaluationSale[],
) {
  const saleByKey = new Map(
    sales.map((s) => [s.menuId + "|" + s.businessDate, s]),
  );
  const rows = forecasts
    .map((f) => {
      const sale = saleByKey.get(f.menuId + "|" + f.targetDate);
      const status: RowStatus = !sale
        ? "NO_SALE"
        : sale.closed
          ? "CLOSED"
          : sale.stockout
            ? "STOCKOUT"
            : "SCORED";
      return {
        ...f,
        predicted: f.quantity,
        actual: sale && !sale.closed ? sale.quantity : null,
        error: status === "SCORED" ? f.quantity - sale!.quantity : null,
        status,
      };
    })
    .sort((a, b) =>
      a.targetDate === b.targetDate
        ? a.menuId - b.menuId
        : a.targetDate < b.targetDate
          ? 1
          : -1,
    );
  const scored = rows.filter((r) => r.status === "SCORED") as (typeof rows[number] & {
    actual: number;
  })[];
  const menuIds = [...new Set(rows.map((r) => r.menuId))];
  const menus = menuIds.map((menuId) => {
    const own = rows.filter((r) => r.menuId === menuId);
    const count = (status: RowStatus) =>
      own.filter((r) => r.status === status).length;
    return {
      menuId,
      name: own[0].name,
      ...metrics(scored.filter((r) => r.menuId === menuId)),
      skipped: {
        noSale: count("NO_SALE"),
        closed: count("CLOSED"),
        stockout: count("STOCKOUT"),
      },
    };
  });
  return {
    overall: {
      ...metrics(scored),
      forecasts: rows.length,
      skipped: rows.length - scored.length,
    },
    menus,
    rows,
  };
}
