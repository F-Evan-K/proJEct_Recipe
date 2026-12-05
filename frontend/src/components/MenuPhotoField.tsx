import { useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { useWorkspace } from "../state/WorkspaceContext";
import { apiBase, apiRequest } from "../services/api";
import { menuPhotoUrl, PHOTO_TYPES, resizeImage } from "../utils/image";
import type { Food } from "../types";

/** Upload, replace or remove a menu photo. Saved immediately, apart from the recipe form. */
export function MenuPhotoField({ food }: { food: Food }) {
  const { refreshWorkspace, notify } = useWorkspace();
  const [photoUrl, setPhotoUrl] = useState(food.photoUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const pick = useRef<HTMLButtonElement>(null);

  async function upload(file: File) {
    setBusy(true);
    setError("");
    try {
      const body = new FormData();
      body.append("photo", await resizeImage(file), "menu-photo");
      const saved = await apiRequest<{ updatedAt: string }>(
        "/menus/" + food.id + "/photo",
        { method: "PUT", body, signal: AbortSignal.timeout(30000) },
      );
      setPhotoUrl(menuPhotoUrl(apiBase, food.id, saved.updatedAt));
      notify("Foto menu tersimpan.");
      await refreshWorkspace();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Foto gagal diunggah.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove() {
    setBusy(true);
    setError("");
    try {
      await apiRequest("/menus/" + food.id + "/photo", { method: "DELETE" });
      setPhotoUrl(undefined);
      notify("Foto dihapus. Menu kembali memakai emoji.");
      await refreshWorkspace();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Foto gagal dihapus.");
    } finally {
      setBusy(false);
      // The focused "Hapus foto" button disappears; keep focus inside the dialog
      // once the upload button is enabled again.
      setTimeout(() => pick.current?.focus());
    }
  }

  return (
    <div className="menu-photo-field">
      <div className="menu-photo-preview">
        {photoUrl ? <img src={photoUrl} alt={"Foto " + food.name} /> : <span>{food.emoji}</span>}
      </div>
      <div>
        <h3>Foto menu</h3>
        <p>JPEG, PNG, atau WebP. Dikecilkan otomatis sebelum diunggah. Tanpa foto, emoji tetap dipakai.</p>
        <div className="editor-actions menu-photo-actions">
          <input
            ref={input}
            type="file"
            accept={PHOTO_TYPES.join(",")}
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void upload(file);
            }}
          />
          <button ref={pick} type="button" className="button white" disabled={busy} onClick={() => input.current?.click()}>
            <ImagePlus size={14} />
            {busy ? "Memproses..." : photoUrl ? "Ganti foto" : "Unggah foto"}
          </button>
          {photoUrl && (
            <button type="button" className="text-btn archive-button" disabled={busy} onClick={() => void remove()}>
              <Trash2 size={14} />
              Hapus foto
            </button>
          )}
        </div>
        {error && <p className="editor-error" role="alert">{error}</p>}
      </div>
    </div>
  );
}
