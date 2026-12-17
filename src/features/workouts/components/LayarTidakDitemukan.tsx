// ============================================================
// EVOLTRA — Layar **Workout tidak ditemukan** (UI_UX_SPEC §6.6
// "State", §6.11, §422 "Link ke sesi yang tidak ada atau bukan
// milik pengguna"; TECH_SPEC §11.5 baris "Tidak ditemukan")
//
// Dipakai WorkoutEditorPage (mode edit, T2-17) dan
// SessionDetailPage (T2-18): ikon + judul + alasan singkat TANPA
// detail teknis/URL, CTA **Kembali ke History**. `NotFoundPage`
// (route `*`) tidak dipakai langsung — copy ("Halaman tidak
// ditemukan") dan CTA ("Ke Dashboard") berbeda dari kontrak sesi.
// ============================================================

import { Button } from '@/components/ui/Button'

export interface LayarTidakDitemukanProps {
  /** Navigasi ke `/history` (§6.11 CTA). */
  onHistory: () => void
}

export function LayarTidakDitemukan({ onHistory }: LayarTidakDitemukanProps) {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 text-center">
      <span
        aria-hidden="true"
        className="flex h-16 w-16 items-center justify-center rounded-card border border-line bg-surface"
      >
        <svg
          className="h-7 w-7 text-ink-muted"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-4.3-4.3" />
        </svg>
      </span>
      <h2 className="mt-4 text-xl font-bold text-ink">Workout tidak ditemukan</h2>
      <p className="mt-1 max-w-xs text-sm text-ink-muted">
        Data mungkin sudah dihapus atau bukan milik akun ini.
      </p>
      <Button
        variant="primary"
        size="lg"
        className="mt-5 w-full max-w-xs"
        onClick={onHistory}
      >
        Kembali ke History
      </Button>
    </div>
  )
}

export default LayarTidakDitemukan
