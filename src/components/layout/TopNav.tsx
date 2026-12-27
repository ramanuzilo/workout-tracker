// ============================================================
// EVOLTRA — TopNav (UI_UX_SPEC.md §3.2, §5.2; TECH_SPEC.md §8.2)
//
// Aturan yang dipegang:
// - desktop & tablet saja (≥ 768 px); mobile memakai BottomNav (§3.3)
// - tinggi 64 px, border bawah, latar --color-surface (§5.2)
// - wordmark EVOLTRA di kiri — TEKS, tanpa aset logo final (T1-17)
// - urutan item §3.2 (kecuali Workout — lihat di bawah); item aktif:
//   garis bawah + tebal + --color-primary (§7.4/§1812);
//   aria-current="page" (§12.2)
// - tombol primary "Mulai Workout" selalu terlihat di kanan (§5.2)
// - REVISI KEPUTUSAN USER (21 Des 2026): item nav "Workout" DISIMPAN
//   (tidak dihapus dari NAV_ITEMS) tetapi DISSEMBUNYIKAN dari top nav
//   desktop — tujuannya 100% sama dengan tombol "Mulai Workout"
//   (keduanya → /workout/new) sehingga membingungkan. BottomNav mobile
//   tetap 5 item. Deviasi tercatat di UI_UX_SPEC §3.2/§5.2 + backlog
//   T1-17. Konsekuensi: path /workout/* tidak punya indikator item
//   aktif di top nav (CTA bukan item navigasi).
// - sticky mengikuti bar (default ikut scroll bila digulir) — tidak
//   ada aturan khusus di spec; editor & Auth tidak memakai shell ini
// ============================================================

import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { NAV_ITEMS } from './nav-items'

/** Item nav top nav desktop: NAV_ITEMS tanpa "Workout" (revisi user — tujuan sama dgn CTA). */
const NAV_ITEMS_TOP = NAV_ITEMS.filter((item) => item.key !== 'workout')

const IKON_PLUS = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    className="h-5 w-5"
    aria-hidden="true"
    focusable="false"
  >
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  </svg>
)

export function TopNav() {
  const { pathname } = useLocation()
  const navigate = useNavigate()

  return (
    <header
      data-testid="top-nav"
      className="sticky top-0 z-40 hidden border-b border-line bg-surface md:block"
    >
      <div className="mx-auto flex h-16 max-w-5xl items-center gap-2 px-4 sm:px-6">
        <Link
          to="/"
          // min-h-touch: wordmark adalah link navigasi → target sentuh
          // ≥44 px (spec §12.1, audit T4-05; sebelumnya hanya 28 px).
          className="flex min-h-touch shrink-0 items-center rounded-control text-lg font-bold tracking-wide text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
        >
          EVOLTRA
        </Link>

        <nav aria-label="Navigasi utama" className="ml-auto flex min-w-0 items-stretch self-stretch">
          {NAV_ITEMS_TOP.map((item) => {
            const aktif = item.aktif(pathname)

            return (
              <Link
                key={item.key}
                to={item.to}
                aria-current={aktif ? 'page' : undefined}
                className={[
                  // Layout penuh dipertahankan: garis bawah item aktif
                  // tetap di dasar header (border-b-2 pada link).
                  'group flex items-center whitespace-nowrap border-b-2 px-2.5 text-sm transition-colors',
                  'focus-visible:outline-none',
                  aktif
                    ? 'border-primary font-semibold text-primary'
                    : 'border-transparent font-medium text-ink-muted hover:text-ink',
                ].join(' ')}
              >
                {/* Revisi T4-12 (user): ring fokus pada span INI —
                    tinggi 44 px (min-h-touch) SEPERTI ring logo
                    EVOLTRA & tombol CTA, bukan selebar tinggi
                    header 64 px. rounded-control + ring-2 + offset-2
                    = persis BASE_CLASSES Button. */}
                <span className="flex min-h-touch items-center rounded-control group-focus-visible:ring-2 group-focus-visible:ring-offset-2">
                  {item.label}
                </span>
              </Link>
            )
          })}
        </nav>

        <Button
          className="shrink-0"
          size="sm"
          icon={IKON_PLUS}
          onClick={() => navigate('/workout/new')}
        >
          Mulai Workout
        </Button>
      </div>
    </header>
  )
}

export default TopNav
