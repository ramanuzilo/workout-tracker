// ============================================================
// EVOLTRA — Item daftar History (UI_UX_SPEC.md §6.7 "Item anatomy",
// D11, backlog T3-02)
//
// Anatomi §6.7: (1) nama sesi tebal maks 2 baris, (2) tanggal
// `5 Des 2026`, (3) `2 exercise · 4 set`, (4) volume
// (`1.700 kg` / `N/A`) + chevron.
//
// - Seluruh item adalah target tap (`Link` penuh) — tanpa tombol
//   kecil di dalamnya; menu hapus TIDAK di list (§6.7, hapus di
//   Session Detail).
// - Volume `null` → `N/A` (§7.1/§7.6 — null ≠ 0).
// - Chevron `›` dekoratif (aria-hidden); label link dibaca dari
//   teks lengkap nama + tanggal.
// ============================================================

import { Link } from 'react-router-dom'
import { formatNumberID } from '@/lib/calculations'
import { formatDateID } from '@/lib/date'
import type { SessionSummary } from '@/types/domain'

const KELAS_LINK = [
  'flex min-w-0 items-start gap-3 rounded-card border border-line bg-surface px-4 py-3',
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

export interface HistoryItemProps {
  session: SessionSummary
}

export function HistoryItem({ session }: HistoryItemProps) {
  const volume =
    session.volume === null ? 'N/A' : `${formatNumberID(session.volume)} kg`

  return (
    <li className="min-w-0">
      <Link to={`/workout/${session.id}`} className={KELAS_LINK}>
        <div className="min-w-0 flex-1">
          {/* Maks 2 baris (§6.7); break-words menahan nama tanpa spasi. */}
          <p className="line-clamp-2 break-words font-semibold text-ink">
            {session.name}
          </p>

          <p className="mt-1 text-sm text-ink-muted">
            {formatDateID(session.workoutDate)}
          </p>

          <p className="mt-0.5 text-sm text-ink-muted">
            {session.exerciseCount} exercise · {session.setCount} set
          </p>

          {/* Baris 4: volume + chevron (§6.7). */}
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-ink">{volume}</span>
            {IKON_CHEVRON}
          </div>
        </div>
      </Link>
    </li>
  )
}

export default HistoryItem
