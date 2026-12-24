// ============================================================
// EVOLTRA — Item daftar History & "Workout terakhir" Dashboard
// (UI_UX_SPEC.md §6.7 "Item anatomy", D11, backlog T3-02;
// REVISI POIN 2 — 24 Des 2026: style `docs/history_card.png`,
// berlaku juga di Dashboard (§9.2 "item sama dengan SessionCard"))
//
// Anatomi (revisi poin 2 — 24 Des 2026):
//   DESKTOP (≥md, 1 baris):
//     kiri   — nama sesi tebal maks 2 baris + tanggal `5 Des 2026`
//     tengah — 3 CHIP berbingkai: "Volume (kg)" / "Exercise" / "Set"
//              (label kecil abu di atas, angka bold di bawah)
//     kanan  — chevron ›
//   MOBILE (2 baris — revisi user 24 Des 2026):
//     baris 1 — "Judul Workout"  …  "tanggal" (sejajar)
//     baris 2 — [volume] [exercise] [set]  … chevron (ujung kanan)
//
// - Volume angka POLOS di chip (unit di label "Volume (kg)" —
//   konsisten revisi sumbu Y poin 5); `null` → `N/A` (§7.1/§7.6 —
//   null ≠ 0, jangan tampilkan 0 kg).
// - Chip lebar TETAP `LEBAR_CHIP` (maksimal dari awal, tidak ikut
//   data) — kolom sejajar & stabil antar item.
// - Seluruh item adalah target tap (`Link` penuh) — tanpa tombol
//   kecil di dalamnya; menu hapus TIDAK di list (§6.7, hapus di
//   Session Detail).
// - Chevron `›` dekoratif (aria-hidden); label link dibaca dari
//   teks lengkap nama + tanggal + chip.
// ============================================================

import { Link } from 'react-router-dom'
import { formatNumberID } from '@/lib/calculations'
import { formatDateID } from '@/lib/date'
import type { SessionSummary } from '@/types/domain'

// Mobile: kolom (baris 1 = judul+tanggal, baris 2 = chips+chevron);
// desktop ≥md: baris tunggal seperti `history_card.png`.
const KELAS_LINK = [
  'flex min-w-0 flex-col gap-2 rounded-card border border-line bg-surface px-4 py-3',
  'md:flex-row md:items-center md:gap-3',
  'transition-colors hover:border-primary hover:text-primary',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
].join(' ')

const IKON_CHEVRON = (
  <svg
    aria-hidden="true"
    className="h-5 w-5 shrink-0 text-ink-muted"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="m9 18 6-6-6-6" />
  </svg>
)

/** Chip metrik gaya `history_card.png`: label kecil di atas, angka bold. */
function Chip({
  label,
  nilai,
  minWidth,
}: {
  label: string
  nilai: string
  minWidth?: number
}) {
  return (
    <span
      className="flex shrink-0 flex-col items-center rounded-xl border border-line px-2 py-1"
      style={minWidth ? { minWidth: `${minWidth}ch` } : undefined}
    >
      <span className="text-[10px] font-medium text-ink-muted">{label}</span>
      <span className="text-base font-bold tabular-nums text-ink">{nilai}</span>
    </span>
  )
}

/** Lebar chip per kolom (ch) untuk daftar item. */
export interface LebarChip {
  vol: number
  ex: number
  set: number
}

/** Lebar chip TETAP per kolom (ch) — sudah ukuran maksimal dari
 *  awal, tidak bergantung angka data yang tampil (revisi poin 2):
 *  - vol 6ch → menampung hingga `99.999` (angka lebih panjang tetap
 *    aman — chip hanya melebar, tidak pernah memotong);
 *  - ex/set 2ch → hingga `99` (label umumnya sudah lebih lebar). */
export const LEBAR_CHIP: LebarChip = { vol: 6, ex: 2, set: 2 }

export interface HistoryItemProps {
  session: SessionSummary
}

export function HistoryItem({ session }: HistoryItemProps) {
  // Angka polos — satuan sudah ada di label chip "Volume (kg)".
  const volume = session.volume === null ? 'N/A' : formatNumberID(session.volume)
  const w = LEBAR_CHIP

  return (
    <li className="min-w-0">
      <Link to={`/workout/${session.id}`} className={KELAS_LINK}>
        {/* Baris 1 (mobile): judul kiri + tanggal kanan sejajar —
            desktop: blok kiri bertumpuk (judul maks 2 baris §6.7 +
            tanggal), `md:flex-1` mendorong chips ke tengah. */}
        <div className="flex min-w-0 items-baseline justify-between gap-3 md:block md:flex-1">
          <p className="line-clamp-2 break-words font-semibold text-ink">
            {session.name}
          </p>
          <p className="shrink-0 text-sm text-ink-muted md:mt-0.5">
            {formatDateID(session.workoutDate)}
          </p>
        </div>

        {/* Baris 2 (mobile): 3 chip metrik (lebar TETAP max dari
            awal, kolom sejajar) + chevron di ujung kanan; desktop:
            wrapper `contents` → chips & chevron jadi anak langsung
            baris (tengah & kanan, seperti `history_card.png`). */}
        <div className="flex w-full items-center justify-between gap-1.5 md:contents">
          <div className="flex shrink-0 items-center gap-1.5">
            <Chip label="Volume (kg)" nilai={volume} minWidth={w.vol} />
            <Chip
              label="Exercise"
              nilai={String(session.exerciseCount)}
              minWidth={w.ex}
            />
            <Chip label="Set" nilai={String(session.setCount)} minWidth={w.set} />
          </div>

          {IKON_CHEVRON}
        </div>
      </Link>
    </li>
  )
}

export default HistoryItem
