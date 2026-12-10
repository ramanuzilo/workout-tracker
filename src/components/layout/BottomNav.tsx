// ============================================================
// EVOLTRA — BottomNav (UI_UX_SPEC.md §3.2, §5.1; TECH_SPEC.md §8.2)
//
// Aturan yang dipegang:
// - mobile saja (< 768 px); desktop memakai TopNav (§3.3)
// - tinggi 64 px (§3.3: 56–64 px) + safe-area bawah (§5.6)
// - latar --color-surface-raised, border atas (§5.1)
// - item tengah Workout: tepat di tengah, terangkat 8 px
//   (§3.2: 8–12 px), latar --color-primary, teks --color-on-primary,
//   area sentuh ≥ 48×48 px, sedikit lebih besar dari item lain;
//   ikon plus + label "Workout" (revisi T1-17: tanpa barbel, tanpa
//   tanda + pada label)
// - label penuh selalu terlihat (§3.2); ikon dekoratif aria-hidden
// - item aktif: --color-primary + tebal + indikator bentuk (pill),
//   bukan warna saja (§3.2, §12.6)
// - tanpa FAB terpisah (§3.3) — aksi Workout HANYA di sini (mobile)
// - dirender hanya di dalam AppLayout: editor (mode fokus) dan
//   halaman Auth tidak mendapat bottom nav (§3.3)
// ============================================================

import { Link, useLocation } from 'react-router-dom'
import { NAV_ITEMS } from './nav-items'

export function BottomNav() {
  const { pathname } = useLocation()

  return (
    <nav
      data-testid="bottom-nav"
      aria-label="Navigasi utama"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface-raised pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="mx-auto grid h-16 max-w-3xl grid-cols-5">
        {NAV_ITEMS.map((item) => {
          const aktif = item.aktif(pathname)
          const tengah = item.key === 'workout'

          return (
            <li key={item.key} className="flex items-center justify-center">
              <Link
                to={item.to}
                aria-current={aktif ? 'page' : undefined}
                className={[
                  'flex min-h-touch flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1',
                  'text-xs leading-none transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-raised',
                  tengah
                    ? // Aksi tengah: terangkat 8 px, ≥48×48, primary (§3.2).
                      '-translate-y-2 min-h-[48px] min-w-[48px] gap-1 bg-primary px-2.5 py-2 font-semibold text-on-primary shadow-raised'
                    : aktif
                      ? 'bg-primary-soft font-semibold text-primary'
                      : 'font-medium text-ink-muted',
                ].join(' ')}
              >
                <span className="h-6 w-6">{item.ikon}</span>
                <span className="whitespace-nowrap">{item.label}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

export default BottomNav
