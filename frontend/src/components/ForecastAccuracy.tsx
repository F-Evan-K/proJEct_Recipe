import { useEffect, useState } from "react";
import { Target } from "lucide-react";
import { apiRequest } from "../services/api";
import type { AccuracyMetrics, ForecastEvaluation } from "../types/forecast";

const show = (value: number | null, suffix = "") =>
  value == null ? "—" : value.toLocaleString("id-ID") + suffix;
const statusText = {
  SCORED: "Dinilai",
  NO_SALE: "Belum ada penjualan",
  CLOSED: "Tutup · tidak dinilai",
  STOCKOUT: "Kehabisan stok · tidak dinilai",
};

function Summary({ m }: { m: AccuracyMetrics }) {
  return (
    <div className="accuracy-summary">
      <div><span>MAE</span><b>{show(m.mae)}</b><small>porsi</small></div>
      <div><span>RMSE</span><b>{show(m.rmse)}</b><small>porsi</small></div>
      <div><span>WAPE</span><b>{show(m.wape, "%")}</b><small>lebih kecil lebih baik</small></div>
      <div><span>Bias</span><b>{show(m.bias)}</b><small>+ = prediksi terlalu tinggi</small></div>
    </div>
  );
}

/** Forecasts that were really shown to the kitchen, compared with sales recorded
 *  afterwards. Separate from the backtest, which re-runs the model on the past. */
export function ForecastAccuracy({ reload }: { reload: number }) {
  const [data, setData] = useState<ForecastEvaluation>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const abort = new AbortController();
    setLoading(true);
    setError("");
    apiRequest<ForecastEvaluation>("/forecast-evaluation", { signal: abort.signal })
      .then(setData)
      .catch((e) => {
        if (!abort.signal.aborted)
          setError(e instanceof Error ? e.message : "Evaluasi gagal dimuat.");
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [reload]);

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h3>Prediksi vs aktual</h3>
          <p>
            Estimasi yang benar-benar dibuat lewat tombol <b>Jalankan estimasi</b>,
            dibandingkan dengan penjualan yang dicatat sesudahnya
            {data ? ` · ${data.from} s.d. ${data.to}` : ""}. Hari tutup, kehabisan
            stok, dan tanpa catatan tidak dihitung sebagai nol.
          </p>
        </div>
        <Target size={22} />
      </div>
      {error && <div className="forecast-alert" role="alert">{error}</div>}
      {loading && !data && <p className="empty">Memuat evaluasi…</p>}
      {data && data.overall.scored === 0 && (
        <p className="empty">
          Belum ada pasangan prediksi dan penjualan aktual. Setelah estimasi
          dijalankan dan penjualan hari itu dicatat, hasilnya muncul di sini.
          {data.overall.forecasts > 0 &&
            ` ${data.overall.forecasts} estimasi tersimpan menunggu data aktual.`}
        </p>
      )}
      {data && data.overall.scored > 0 && (
        <>
          <Summary m={data.overall} />
          <p className="muted-note">
            {data.overall.scored} pasangan dinilai, {data.overall.skipped} dilewati.
            Angka ini berasal dari data operasional nyata, bukan persentase akurasi
            dan belum cukup untuk menyimpulkan dampak bisnis.
          </p>
          <div className="table-wrap">
            <table>
              <caption className="sr-only">Akurasi estimasi per menu</caption>
              <thead>
                <tr><th scope="col">Menu</th><th scope="col">Dinilai</th><th scope="col">MAE</th><th scope="col">RMSE</th><th scope="col">WAPE</th><th scope="col">Bias</th><th scope="col">Dilewati</th></tr>
              </thead>
              <tbody>
                {data.menus.map((m) => (
                  <tr key={m.menuId}>
                    <th scope="row">{m.name}</th>
                    <td>{m.scored}</td>
                    <td>{show(m.mae)}</td>
                    <td>{show(m.rmse)}</td>
                    <td>{show(m.wape, "%")}</td>
                    <td>{show(m.bias)}</td>
                    <td>{m.skipped.noSale + m.skipped.closed + m.skipped.stockout}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <details className="accuracy-details">
            <summary>Rincian per tanggal</summary>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th scope="col">Tanggal</th><th scope="col">Menu</th><th scope="col">Prediksi</th><th scope="col">Aktual</th><th scope="col">Selisih</th><th scope="col">Status</th></tr>
                </thead>
                <tbody>
                  {data.rows.slice(0, 60).map((r) => (
                    <tr key={r.targetDate + r.menuId}>
                      <td>{r.targetDate}</td>
                      <td>{r.name}</td>
                      <td>{r.predicted}</td>
                      <td>{r.actual ?? "—"}</td>
                      <td>{r.error == null ? "—" : (r.error > 0 ? "+" : "") + r.error}</td>
                      <td>{statusText[r.status]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
