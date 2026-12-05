import { chartPoints, dayLabel, linePath, niceMax, type DayPoint } from "../utils/dashboard";

/** Zero-length round-capped lines: dots that stay round in the stretched SVG. */
function Dots({ values, max, color, size }: { values: (number | null)[]; max: number; color: string; size: number }) {
  return (
    <>
      {chartPoints(values, max).map((p) => (
        <line key={p.x} x1={p.x} x2={p.x} y1={p.y} y2={p.y} stroke={color} strokeWidth={size} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      ))}
    </>
  );
}

/** Real daily sales vs saved estimates. Same layout and colours as Evan's demo Chart. */
export function SalesChart({ series }: { series: DayPoint[] }) {
  const actual = series.map((p) => p.actual);
  const predicted = series.map((p) => p.predicted);
  const max = niceMax([...actual, ...predicted]);
  const line = linePath(actual, max);
  const hasPrediction = predicted.some((v) => v !== null);
  const filled = actual.every((v) => v !== null) && actual.length > 1;
  const summary = series
    .map((p) => `${dayLabel(p.date)}: ${p.actual ?? "tidak ada data"}${p.predicted !== null ? ` (estimasi ${p.predicted})` : ""}`)
    .join("; ");
  return (
    <div className="chart">
      <div className="legend">
        <span>
          <i />
          Penjualan aktual
        </span>
        {hasPrediction && (
          <span>
            <i className="forecast-line" />
            Estimasi tersimpan
          </span>
        )}
      </div>
      <div className="chart-plot">
        <div className="y-labels">
          {[4, 3, 2, 1, 0].map((k) => (
            <span key={k}>{(max * k) / 4}</span>
          ))}
        </div>
        <svg
          viewBox="0 0 700 210"
          preserveAspectRatio="none"
          role="img"
          aria-label={"Penjualan harian (porsi). " + summary}
        >
          <defs>
            <linearGradient id="area-real" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#a7bb9d" stopOpacity=".35" />
              <stop offset="100%" stopColor="#a7bb9d" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[15, 60, 105, 150, 195].map((y) => (
            <line key={y} x1="0" x2="700" y1={y} y2={y} stroke="#edf0ea" strokeDasharray="4 4" />
          ))}
          {filled && <path d={line + " L700 210 L0 210Z"} fill="url(#area-real)" />}
          {hasPrediction && (
            <path
              d={linePath(predicted, max)}
              fill="none"
              stroke="#b9a56e"
              strokeWidth="2.5"
              strokeDasharray="6 6"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
          <path
            d={line}
            fill="none"
            stroke="#52745d"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
          {hasPrediction && <Dots values={predicted} max={max} color="#b9a56e" size={7} />}
          <Dots values={actual} max={max} color="#52745d" size={8} />
        </svg>
      </div>
      <div className="x-labels">
        {series.map((p) => (
          <span key={p.date}>{dayLabel(p.date)}</span>
        ))}
      </div>
    </div>
  );
}
