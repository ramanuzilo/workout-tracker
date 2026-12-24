// ============================================================
// EVOLTRA — Item daftar History & "Workout terakhir" Dashboard
// (UI_UX_SPEC.md §6.7 "Item anatomy", D11, backlog T3-02;
// REVISI POIN 2 — 24 Des 2026: style `docs/history_card.png`,
// berlaku juga di Dashboard (§9.2 "item sama dengan SessionCard"))
//
// Anatomi BARU (revisi poin 2 — horizontal, satu baris):
//   kiri   — nama sesi tebal maks 2 baris + tanggal `5 Des 2026`
//   tengah — 3 CHIP berbingkai: "Volume (kg)" / "Exercise" / "Set"
//            (label kecil abu di atas, angka bold di bawah)
//   kanan  — chevron ›
//
// - Volume angka POLOS di chip (unit di label "Volume (kg)" —
//   konsisten revisi sumbu Y poin 5); `null` → `N/A` (§7.1/§7.6 —
//   null ≠ 0, jangan tampilkan 0 kg).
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

const KELAS_LINK = [
  'flex items-center gap-3 rounded-card border border-line bg-surface px-4 py-3',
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

/** Hitung lebar chip = string terpanjang tiap kolom pada `items`. */
export function hitungLebarChip(items: SessionSummary[]): LebarChip {
  const lebar: LebarChip = { vol: 0, ex: 0, set: 0 }
  for (const s of items) {
    const vol = s.volume === null ? 'N/A' : formatNumberID(s.volume)
    lebar.vol = Math.max(lebar.vol, vol.length)
    lebar.ex = Math.max(lebar.ex, String(s.exerciseCount).length)
    lebar.set = Math.max(lebar.set, String(s.setCount).length)
  }
  return lebar
}

export interface HistoryItemProps {
  session: SessionSummary
  /**
   * Lebar chip (dalam `ch`) per kolom = string terpanjang di seluruh
   * daftar — diseragamkan agar kolom Volume/Exercise/Set sejajar
   * antar item (revisi poin 2 lanjutan). Default: dari sesi ini saja.
   */
  lebar?: LebarChip
}

export function HistoryItem({ session, lebar }: HistoryItemProps) {
  // Angka polos — satuan sudah ada di label chip "Volume (kg)".
  const volume = session.volume === null ? 'N/A' : formatNumberID(session.volume)
  const w = lebar ?? hitungLebarChip([session])

  return (
    <li className="min-w-0">
      <Link to={`/workout/${session.id}`} className={KELAS_LINK}>
        {/* Kiri: judul (maks 2 baris §6.7) + tanggal. */}
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 break-words font-semibold text-ink">
            {session.name}
          </p>
          <p className="mt-0.5 text-sm text-ink-muted">
            {formatDateID(session.workoutDate)}
          </p>
        </div>

        {/* Tengah: 3 chip metrik — lebar seragam (kolom sejajar). */}
        <div className="flex shrink-0 items-center gap-1.5">
          <Chip label="Volume (kg)" nilai={volume} minWidth={w.vol} />
          <Chip label="Exercise" nilai={String(session.exerciseCount)} minWidth={w.ex} />
          <Chip label="Set" nilai={String(session.setCount)} minWidth={w.set} />
        </div>

        {IKON_CHEVRON}
      </Link>
    </li>
  )
}

export default HistoryItem
