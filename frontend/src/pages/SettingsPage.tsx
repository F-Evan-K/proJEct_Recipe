import { useState, type FormEvent, type ReactNode } from "react";
import { useAuth } from "../auth/AuthContext";
import { useWorkspace } from "../state/WorkspaceContext";
import { apiRequest, type OutletSettings } from "../services/api";
import { clampBuffer } from "../utils/plan";
import { DeleteAccountDialog } from "../components/DeleteAccountDialog";

type Status = { kind: "ok" | "error"; text: string } | null;

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="card settings-card">
      <div className="card-header">
        <div>
          <h3>{title}</h3>
          <p>{description}</p>
        </div>
      </div>
      <div className="settings-body">{children}</div>
    </section>
  );
}

function Message({ status }: { status: Status }) {
  if (!status) return null;
  return (
    <p className={status.kind === "ok" ? "settings-ok" : "editor-error"} role={status.kind === "ok" ? "status" : "alert"}>
      {status.text}
    </p>
  );
}

const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

export function SettingsPage() {
  const { user, isAdmin, updateProfile, changePassword } = useAuth();
  const { settings, setSettings, apiMode, notify } = useWorkspace();

  const [name, setName] = useState(user?.name ?? "");
  const [profileStatus, setProfileStatus] = useState<Status>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [passwordStatus, setPasswordStatus] = useState<Status>(null);
  const [outlet, setOutlet] = useState<OutletSettings>(settings);
  const [outletStatus, setOutletStatus] = useState<Status>(null);
  const [busy, setBusy] = useState<"profile" | "password" | "outlet" | null>(null);

  if (!apiMode)
    return (
      <div className="notice">
        Pengaturan tersimpan di database, jadi hanya tersedia di mode API. Mode demo memakai outlet contoh "Dapur Nusantara".
      </div>
    );

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setBusy("profile");
    setProfileStatus(null);
    try {
      await updateProfile(name.trim());
      setProfileStatus({ kind: "ok", text: "Nama tersimpan." });
    } catch (err) {
      setProfileStatus({ kind: "error", text: errorText(err, "Nama gagal disimpan.") });
    } finally {
      setBusy(null);
    }
  }

  async function savePassword(e: FormEvent) {
    e.preventDefault();
    setPasswordStatus(null);
    if (next !== repeat) {
      setPasswordStatus({ kind: "error", text: "Ulangi password baru dengan sama persis." });
      return;
    }
    setBusy("password");
    try {
      const res = await changePassword(current, next);
      setCurrent("");
      setNext("");
      setRepeat("");
      setPasswordStatus({ kind: "ok", text: res.message });
    } catch (err) {
      setPasswordStatus({ kind: "error", text: errorText(err, "Password gagal diganti.") });
    } finally {
      setBusy(null);
    }
  }

  async function saveOutlet(e: FormEvent) {
    e.preventDefault();
    setBusy("outlet");
    setOutletStatus(null);
    try {
      const saved = await apiRequest<OutletSettings>("/settings", {
        method: "PUT",
        body: JSON.stringify({
          outletName: outlet.outletName,
          location: outlet.location,
          outletCode: outlet.outletCode,
          defaultBufferPercent: outlet.defaultBufferPercent,
        }),
      });
      setSettings(saved);
      setOutlet(saved);
      setOutletStatus({ kind: "ok", text: "Pengaturan outlet tersimpan." });
      notify("Pengaturan outlet tersimpan.");
    } catch (err) {
      setOutletStatus({ kind: "error", text: errorText(err, "Pengaturan gagal disimpan.") });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="settings-grid">
      <Section title="Profil" description="Nama tampil di sidebar dan riwayat tim.">
        <form className="settings-form" onSubmit={saveProfile}>
          <label>
            Nama
            <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} />
          </label>
          <label>
            Email
            <input value={user?.email ?? ""} disabled />
          </label>
          <label>
            Peran
            <input value={isAdmin ? "Pemilik / Admin" : "Staf"} disabled />
          </label>
          <Message status={profileStatus} />
          <button className="button primary" disabled={busy !== null || !name.trim() || name.trim() === user?.name}>
            {busy === "profile" ? "Menyimpan..." : "Simpan nama"}
          </button>
        </form>
      </Section>

      <Section title="Ganti password" description="Minimal 12 karakter. Perangkat lain yang masih masuk akan dikeluarkan.">
        <form className="settings-form" onSubmit={savePassword}>
          <label>
            Password lama
            <input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required maxLength={128} />
          </label>
          <label>
            Password baru
            <input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={12} maxLength={128} />
          </label>
          <label>
            Ulangi password baru
            <input type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} required minLength={12} maxLength={128} />
          </label>
          <Message status={passwordStatus} />
          <button className="button primary" disabled={busy !== null}>
            {busy === "password" ? "Menyimpan..." : "Ganti password"}
          </button>
        </form>
      </Section>

      <Section
        title="Info outlet & perencanaan"
        description={isAdmin ? "Tampil di sidebar dan judul halaman. Buffer bawaan dipakai saat rencana baru dibuat." : "Hanya pemilik/admin yang dapat mengubah bagian ini."}
      >
        <form className="settings-form" onSubmit={saveOutlet}>
          <fieldset disabled={!isAdmin || busy !== null}>
            <label>
              Nama dapur
              <input value={outlet.outletName} onChange={(e) => setOutlet({ ...outlet, outletName: e.target.value })} required maxLength={100} />
            </label>
            <label>
              Lokasi
              <input value={outlet.location} onChange={(e) => setOutlet({ ...outlet, location: e.target.value })} required maxLength={100} />
            </label>
            <label>
              Kode outlet
              <input value={outlet.outletCode} onChange={(e) => setOutlet({ ...outlet, outletCode: e.target.value })} required maxLength={40} />
            </label>
            <label>
              Safety buffer bawaan (%)
              <input
                type="number"
                min="0"
                max="50"
                step="0.5"
                value={outlet.defaultBufferPercent}
                onChange={(e) => setOutlet({ ...outlet, defaultBufferPercent: clampBuffer(Number(e.target.value)) })}
              />
              <small>Kitchen Planner tetap bisa mengubahnya per rencana.</small>
            </label>
          </fieldset>
          <Message status={outletStatus} />
          {isAdmin && (
            <button className="button primary" disabled={busy !== null}>
              {busy === "outlet" ? "Menyimpan..." : "Simpan pengaturan outlet"}
            </button>
          )}
        </form>
      </Section>

      <Section title="Hapus akun" description="Menghapus akunmu sendiri secara permanen. Data dapur tetap tersimpan.">
        <div className="settings-danger">
          <p>
            Akun dan semua sesi login dihapus dan tidak bisa dikembalikan. Kalau hanya ingin berhenti sementara, minta admin menonaktifkan akunmu.
          </p>
          <DeleteAccountDialog />
        </div>
      </Section>
    </div>
  );
}
