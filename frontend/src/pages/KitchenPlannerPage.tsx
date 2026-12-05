import { useEffect } from "react";
import { useAuth } from "../auth/AuthContext";
import { Plus, Check, Menu, CircleHelp, Minus, Save } from "lucide-react";
import { useWorkspace } from "../state/WorkspaceContext";
import { clampBuffer, planLine, planStatusText } from "../utils/plan";
import { MenuThumb } from "../components/MenuThumb";
export function KitchenPlannerPage() {
  const { isAdmin } = useAuth();
  const {
    foods,
    setFoods,
    approved,
    planDate,
    setApproved,
    total,
    chicken,
    rice,
    stock,
    notify,
    requirements,
    apiMode,
    pending,
    approvePlan,
    bufferPercent,
    setBufferPercent,
    incoming,
    setIncoming,
    savedPlan,
    loadSavedPlan,
    savePlanDraft,
  } = useWorkspace();
  useEffect(() => {
    void loadSavedPlan(planDate);
  }, [planDate]);
  const stockId = (name: string, unit: string) =>
    stock.find((s) => s.name === name && s.unit === unit)?.id;
  return (
    <>
      <div className="plan-banner">
        <div>
          <span className="eyebrow">TOMORROW'S KITCHEN PLAN</span>
          <h2>{new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeZone: "UTC" }).format(new Date(planDate + "T00:00:00Z"))}</h2>
          <p>Atur porsi, cek kebutuhan, lalu setujui rencana.</p>
          {apiMode && savedPlan && (
            <p className="plan-saved">
              Tersimpan di database: rencana #{savedPlan.id} ·{" "}
              {planStatusText[savedPlan.status] ?? savedPlan.status}
            </p>
          )}
        </div>
        <span className={"badge " + (approved ? "green" : "amber")}>
          {approved
            ? apiMode
              ? "Disetujui · Lokal"
              : "Disetujui · Demo"
            : apiMode
              ? "Draft · Lokal"
              : "Draft · Demo"}
        </span>
      </div>
      <div className="planner-grid">
        <section className="card">
          <div className="card-header">
            <div>
              <h3>Rencana produksi</h3>
              <p>Sesuaikan porsi dengan kebutuhan dapurmu.</p>
            </div>
            <span className="badge">{total} porsi</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Menu</th>
                  <th>{apiMode ? "Estimasi tersalin" : "Forecast demo"}</th>
                  <th>Porsi rencana</th>
                </tr>
              </thead>
              <tbody>
                {foods.map((f) => (
                  <tr key={f.id}>
                    <td>
                      <div className="menu-cell">
                        <span><MenuThumb food={f} /></span>
                        <b>{f.name}</b>
                      </div>
                    </td>
                    <td>
                      {f.forecast} porsi
                      {f.forecast > 0 && f.portions !== f.forecast && (
                        <span
                          className="badge amber adjusted"
                          title="Porsi rencana berbeda dari prediksi model"
                        >
                          Disesuaikan manual
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="stepper">
                        <button
                          disabled={pending || approved || f.portions === 0}
                          aria-label={"Kurangi " + f.name}
                          onClick={() =>
                            setFoods(
                              foods.map((x) =>
                                x.id === f.id
                                  ? {
                                      ...x,
                                      portions: Math.max(0, x.portions - 1),
                                    }
                                  : x,
                              ),
                            )
                          }
                        >
                          <Minus size={13} />
                        </button>
                        <input
                          aria-label={"Porsi " + f.name}
                          type="number"
                          min="0"
                          max="9999"
                          disabled={pending || approved}
                          value={f.portions}
                          onChange={(e) =>
                            setFoods(
                              foods.map((x) =>
                                x.id === f.id
                                  ? {
                                      ...x,
                                      portions: Math.max(
                                        0,
                                        Math.min(
                                          9999,
                                          Number(e.target.value) || 0,
                                        ),
                                      ),
                                    }
                                  : x,
                              ),
                            )
                          }
                        />
                        <button
                          disabled={pending || approved}
                          aria-label={"Tambah " + f.name}
                          onClick={() =>
                            setFoods(
                              foods.map((x) =>
                                x.id === f.id
                                  ? {
                                      ...x,
                                      portions: Math.min(9999, x.portions + 1),
                                    }
                                  : x,
                              ),
                            )
                          }
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="table-footer">
            <CircleHelp size={15} /> Persetujuan rencana tidak mengurangi atau
            mereservasi stok.
          </div>
        </section>
        <section className="card requirements">
          <h3>Kebutuhan bahan</h3>
          <p>
            {apiMode
              ? "Dihitung dari resep tersimpan; diverifikasi server saat menyimpan."
              : "Dihitung dari resep contoh."}
          </p>
          <label className="plan-buffer">
            Safety buffer (%)
            <input
              type="number"
              min="0"
              max="50"
              step="1"
              disabled={pending || approved}
              value={bufferPercent}
              onChange={(e) =>
                setBufferPercent(clampBuffer(Number(e.target.value)))
              }
            />
            <small>Cadangan di atas kebutuhan resep, 0–50%.</small>
          </label>
          {requirements.map((s) => {
            const id = stockId(s.name, s.unit);
            const line = planLine(
              s.need,
              s.have,
              bufferPercent,
              id ? (incoming[id] ?? 0) : 0,
            );
            return (
              <div className="requirement" key={s.name + s.unit}>
                <b>{s.name}</b>
                <div>
                  <span>Kebutuhan resep (dihitung)</span>
                  <strong>
                    {line.need.toFixed(2)} {s.unit}
                  </strong>
                </div>
                {bufferPercent > 0 && (
                  <div>
                    <span>+ Buffer {bufferPercent}% → rencana</span>
                    <strong>
                      {line.planned.toFixed(2)} {s.unit}
                    </strong>
                  </div>
                )}
                <div>
                  <span>Tersedia</span>
                  <span>
                    {line.have.toFixed(2)} {s.unit}
                  </span>
                </div>
                {apiMode && id && (
                  <div>
                    <label htmlFor={"incoming-" + id}>Stok masuk terkonfirmasi</label>
                    <input
                      id={"incoming-" + id}
                      className="incoming-input"
                      type="number"
                      min="0"
                      step="0.01"
                      disabled={pending || approved}
                      value={incoming[id] ?? ""}
                      placeholder="0"
                      onChange={(e) =>
                        setIncoming({
                          ...incoming,
                          [id]: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                    />
                  </div>
                )}
                <div className={line.shortage > 0 ? "shortage" : "enough"}>
                  {line.shortage > 0
                    ? `Kurang ${line.shortage.toFixed(2)} ${s.unit}`
                    : "Stok mencukupi"}
                </div>
              </div>
            );
          })}
          <small className="muted">
            Resep seed hanya contoh. Lengkapi resep sebelum dipakai operasional.
          </small>
          {apiMode && !approved && (
            <button
              className="button white full plan-draft-button"
              disabled={pending}
              onClick={() => void savePlanDraft()}
            >
              <Save size={16} />
              {pending ? "Menyimpan..." : "Simpan draft"}
            </button>
          )}
          {apiMode && !isAdmin && (
            <small className="muted">
              Draft yang kamu simpan akan disetujui oleh pemilik/admin.
            </small>
          )}
          <button
            className="button primary full"
            disabled={pending || !isAdmin}
            onClick={() => void approvePlan()}
          >
            {approved ? (
              "Edit ulang rencana"
            ) : (
              <>
                <Check size={16} />
                {pending
                  ? "Menyimpan..."
                  : apiMode
                    ? "Simpan & setujui rencana"
                    : "Setujui rencana demo"}
              </>
            )}
          </button>
        </section>
      </div>
    </>
  );
}
