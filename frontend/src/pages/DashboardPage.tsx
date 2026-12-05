import {
  Package,
  UtensilsCrossed,
  ChartNoAxesCombined,
  Leaf,
  ArrowUpRight,
  ArrowRight,
  Check,
  Menu,
} from "lucide-react";
import { useWorkspace } from "../state/WorkspaceContext";
import { Metric } from "../components/Metric";
import { Chart } from "../components/Chart";
import { MenuThumb } from "../components/MenuThumb";
import { SalesChart } from "../components/SalesChart";
import { useDashboardData } from "../state/useDashboardData";
import { count, ingredientEmoji, longDate, rangeLabel } from "../utils/dashboard";
export function DashboardPage() {
  const { foods, period, stock, wastes, go, setSelected, setModal, apiMode, settings } =
    useWorkspace();
  const live = useDashboardData(period);
  const tomorrowFor = (id: number, fallback: number) =>
    apiMode ? (live.tomorrow?.byMenu.get(id) ?? null) : fallback;
  const salesNote = live.loading
    ? "Memuat penjualan..."
    : live.error
      ? "Penjualan gagal dimuat"
      : live.weekTotal === null
        ? "Belum ada penjualan tercatat · " + rangeLabel(live.dates[0], live.dates[6])
        : rangeLabel(live.dates[0], live.dates[6]) + " · MySQL lokal";
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <span className="hero-kicker">
            <span /> TOMORROW, THOUGHTFULLY PREPARED
          </span>
          <h2>
            Porsi yang tepat.
            <br />
            Kemungkinan yang lebih besar.
          </h2>
          <p>
            Rencana dapur besok sudah menunggu. Lihat estimasi permintaan, cek
            kebutuhan bahan, dan mulai dengan lebih tenang.
          </p>
          <button
            className="button cream"
            onClick={() => go("Kitchen Planner")}
          >
            Lihat rencana besok <ArrowRight size={17} />
          </button>
          <span className="hero-note">
            {apiMode
              ? longDate(live.today) + " · " + settings.outletName
              : "16 November 2026 · Ilustrasi data demo"}
          </span>
        </div>
        <div className="hero-art">
          <div className="orbit one" />
          <div className="orbit two" />
          <div className="plate">
            <div className="plate-inner">
              <span className="rice" />
              <span className="food-leaf l1" />
              <span className="food-leaf l2" />
              <span className="food-leaf l3" />
              <span className="tomato t1" />
              <span className="tomato t2" />
              <span className="chicken c1" />
              <span className="chicken c2" />
              <span className="chicken c3" />
              <span className="garnish" />
            </div>
          </div>
          <div className="floating">
            <span className="float-icon">
              <Check size={18} />
            </span>
            <div>
              Thoughtfully planned<small>A little less waste, every day.</small>
            </div>
          </div>
          <span className="art-caption">GOOD FOOD. BETTER PLANNING.</span>
        </div>
      </section>
      <div className="metrics">
        <Metric
          title="Estimasi porsi besok"
          value={
            !apiMode
              ? String(foods.reduce((a, b) => a + b.forecast, 0))
              : live.tomorrow
                ? count(live.tomorrow.total)
                : "—"
          }
          unit="porsi"
          icon={<UtensilsCrossed size={18} />}
          note={
            !apiMode
              ? "Ilustrasi prediksi, bukan hasil model"
              : live.tomorrow
                ? "Dari AI Forecasting · " + live.tomorrow.version
                : "Belum ada estimasi · buka AI Forecasting"
          }
        />
        <Metric
          title={apiMode ? "Penjualan " + period.toLowerCase() : "Penjualan minggu ini"}
          value={
            !apiMode
              ? period === "Minggu ini" ? "1.428" : "1.310"
              : live.weekTotal === null ? "—" : count(live.weekTotal)
          }
          unit="porsi"
          icon={<ChartNoAxesCombined size={18} />}
          note={apiMode ? salesNote : "Data contoh · 9–15 Nov 2026"}
        />
        <Metric
          title="Bahan perlu perhatian"
          value={String(stock.filter((s) => s.qty < s.min).length).padStart(
            2,
            "0",
          )}
          unit="bahan"
          icon={<Package size={18} />}
          note="Di bawah batas stok minimum"
          amber
        />
        <Metric
          title="Waste tercatat"
          value={wastes
            .filter((w) => (w.unit ?? "kg") === "kg")
            .reduce((a, b) => a + b.qty, 0)
            .toFixed(1)}
          unit="kg"
          icon={<Leaf size={18} />}
          note={apiMode ? "Semua catatan dalam kg · MySQL lokal" : "Pencatatan ilustratif minggu ini"}
        />
      </div>
      <div className="dashboard-grid">
        <section className="card trend">
          <div className="card-header">
            <div>
              <h3>Permintaan, dalam perspektif</h3>
              <p>
                {apiMode
                  ? "Porsi terjual per hari dan estimasi yang pernah disimpan · " + rangeLabel(live.dates[0], live.dates[6])
                  : "Penjualan aktual & estimasi permintaan harian"}
              </p>
            </div>
            <button className="text-btn" onClick={() => go("AI Forecasting")}>
              Lihat detail <ArrowUpRight size={15} />
            </button>
          </div>
          {!apiMode ? (
            <Chart period={period} />
          ) : live.loading ? (
            <p className="empty">Memuat penjualan...</p>
          ) : live.error ? (
            <p className="empty" role="alert">{live.error}</p>
          ) : live.weekTotal === null ? (
            <div className="empty chart-empty">
              <p>Belum ada penjualan tercatat untuk {period.toLowerCase()}.</p>
              <button className="button white" onClick={() => go("AI Forecasting")}>
                Catat atau impor penjualan <ArrowRight size={15} />
              </button>
            </div>
          ) : (
            <SalesChart series={live.series} />
          )}
        </section>
        <section className="card attention">
          <div className="card-header">
            <div>
              <h3>Sedikit perhatian, banyak manfaat.</h3>
              <p>Pastikan bahan siap sebelum mulai.</p>
            </div>
            <span className="badge amber">
              {stock.filter((s) => s.qty < s.min).length} perlu dicek
            </span>
          </div>
          {stock
            .filter((s) => s.qty < s.min)
            .slice(0, 4)
            .map((s) => (
              <div className="stock-alert" key={s.name}>
                <span className="ingredient-emoji">
                  {ingredientEmoji(s.name, s.category)}
                </span>
                <div>
                  <b>{s.name}</b>
                  <small>
                    Tersedia {s.qty} {s.unit}{" "}
                    <span>
                      · Min. {s.min} {s.unit}
                    </span>
                  </small>
                </div>
                <span className="stock-dot" />
              </div>
            ))}
          {stock.filter((s) => s.qty < s.min).length > 4 && (
            <button className="text-btn stock-more" onClick={() => go("Inventory")}>
              +{stock.filter((s) => s.qty < s.min).length - 4} bahan lain di Inventory
            </button>
          )}
          {stock.every((s) => s.qty >= s.min) && (
            <p className="empty">Semua bahan di atas batas minimum.</p>
          )}
          <div className="attention-note">
            <Leaf size={16} />
            <span>Stok yang cukup dimulai dari rencana yang tepat.</span>
          </div>
          <button className="button white full" onClick={() => go("Inventory")}>
            Kelola inventory <ArrowRight size={15} />
          </button>
        </section>
      </div>
      <section className="card menu-preview">
        <div className="card-header">
          <div>
            <h3>Yang akan disiapkan besok</h3>
            <p>Menu andalan, dengan porsi yang lebih terencana.</p>
          </div>
          <button className="text-btn" onClick={() => go("Kitchen Planner")}>
            Buka kitchen planner <ArrowRight size={15} />
          </button>
        </div>
        <div className="food-grid">
          {foods.map((f) => (
            <button
              className="food-mini"
              key={f.id}
              onClick={() => {
                setSelected(f);
                setModal("recipe");
              }}
            >
              <span className={"food-photo food-" + f.id}><MenuThumb food={f} /></span>
              <div>
                <b>{f.name}</b>
                <small>{f.category}</small>
                <span>
                  <strong>{tomorrowFor(f.id, f.forecast) ?? "—"}</strong> porsi <ArrowUpRight size={14} />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
