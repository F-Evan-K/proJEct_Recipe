import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, X } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { useWorkspace } from "../state/WorkspaceContext";
import type { Page } from "../types";

type Step = { title: string; text: string; page: Page; adminOnly?: boolean };

const steps: Step[] = [
  {
    title: "Catat penjualan harian",
    text: "Isi porsi terjual per menu setiap hari, atau unduh template CSV yang tanggal dan menunya sudah terisi lalu impor. Tandai hari tutup dan stok habis supaya estimasi tidak bias.",
    page: "AI Forecasting",
  },
  {
    title: "Buat estimasi besok",
    text: "Estimasi muncul setelah ada sekitar 6 minggu penjualan per menu dan layanan Python aktif. Menu yang datanya kurang ditandai, bukan ditebak.",
    page: "AI Forecasting",
  },
  {
    title: "Susun rencana dapur",
    text: "Salin estimasi ke Kitchen Planner, atur porsi dan safety buffer, cek kebutuhan bahan, lalu setujui. Menyetujui rencana tidak mengubah stok.",
    page: "Kitchen Planner",
  },
  {
    title: "Jaga stok dan catat waste",
    text: "Tambah stok saat bahan datang dan catat bahan terbuang beserta alasannya.",
    page: "Inventory",
  },
  {
    title: "Atur tim dan outlet",
    text: "Setujui akun staf baru, lalu atur nama outlet dan buffer bawaan di Pengaturan.",
    page: "Kelola Akun",
    adminOnly: true,
  },
];

/** "Pusat bantuan": a short guide to the daily workflow, with links to each page. */
export function HelpDialog({ onClose }: { onClose: () => void }) {
  const { isAdmin } = useAuth();
  const { go, apiMode } = useWorkspace();
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => closeRef.current?.focus(), []);
  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="modal help-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-title"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
      >
        <div className="help-head">
          <div>
            <span className="eyebrow">PUSAT BANTUAN</span>
            <h2 id="help-title">Alur kerja harian KitchenFlow</h2>
          </div>
          <button ref={closeRef} className="icon-btn" aria-label="Tutup bantuan" onClick={onClose}>
            <X size={17} />
          </button>
        </div>
        {!apiMode && (
          <p className="help-note">
            Mode demo: angka di sini hanya contoh dan tidak tersimpan. Jalankan dengan backend untuk memakai data sungguhan.
          </p>
        )}
        <ol className="help-steps">
          {steps
            .filter((s) => !s.adminOnly || isAdmin)
            .map((s) => (
              <li key={s.title}>
                <div>
                  <b>{s.title}</b>
                  <p>{s.text}</p>
                </div>
                <button
                  className="text-btn"
                  onClick={() => {
                    go(s.page);
                    onClose();
                  }}
                >
                  Buka {s.page} <ArrowRight size={14} />
                </button>
              </li>
            ))}
        </ol>
        <p className="help-note">
          Lupa password atau perlu akses admin? Hubungi pemilik dapur. Ganti password sendiri di Pengaturan.
        </p>
      </section>
    </div>,
    document.body,
  );
}
