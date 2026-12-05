import { useState } from "react";
import { createPortal } from "react-dom";
import { UserX } from "lucide-react";
import { useAuth } from "../auth/AuthContext";

/** "Hapus akun saya": permanent self-deletion, confirmed with the account password. */
export function DeleteAccountDialog() {
  const { deleteAccount, busy } = useAuth();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  function close() {
    if (busy) return;
    setOpen(false);
    setPassword("");
    setError("");
  }
  return (
    <>
      <button
        className="icon-btn"
        aria-label="Hapus akun saya"
        title="Hapus akun saya"
        disabled={busy}
        onClick={() => setOpen(true)}
      >
        <UserX size={16} />
      </button>
      {open &&
        createPortal(
          <div className="modal-backdrop" onClick={close}>
            <section
              className="modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-account-title"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.key === "Escape" && close()}
            >
              <h2 id="delete-account-title">Hapus akun saya?</h2>
              <p>
                Akun dan semua sesi login akan dihapus permanen dan tidak bisa
                dikembalikan. Data dapur (menu, stok, penjualan, rencana) tetap
                tersimpan.
              </p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setError("");
                  try {
                    await deleteAccount(password);
                  } catch (err) {
                    setError(
                      err instanceof Error ? err.message : "Akun gagal dihapus.",
                    );
                  }
                }}
              >
                <label>
                  Ketik password untuk konfirmasi
                  <input
                    type="password"
                    autoComplete="current-password"
                    autoFocus
                    required
                    maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>
                {error && (
                  <p className="editor-error" role="alert">
                    {error}
                  </p>
                )}
                <div className="editor-actions">
                  <button type="button" className="button white" disabled={busy} onClick={close}>
                    Batal
                  </button>
                  <button className="button danger" disabled={busy || !password}>
                    {busy ? "Menghapus..." : "Ya, hapus permanen"}
                  </button>
                </div>
              </form>
            </section>
          </div>,
          document.body,
        )}
    </>
  );
}
