// ============================================================
// EVOLTRA — BottomNav (UI_UX_SPEC.md §3.2, §5.1; TECH_SPEC.md §8.2)
//
// Aturan yang dipegang:
// - mobile saja (< 768 px); desktop memakai TopNav (§3.3)
// - tinggi 64 px (§3.3: 56–64 px) + safe-area bawah (§5.6)
// - latar --color-surface-raised, border atas (§5.1)
// - item tengah Workout: tepat di tengah, SEJAJAR dengan tab lain
//   (revisi keputusan user: tanpa terangkat), bentuk rounded
//   rectangle ±56×48 px (sedikit lebih besar dari tab 44×44),
//   latar --color-primary, teks --color-on-primary, ikon plus
//   (revisi T1-17: tanpa barbel)
// - REVISI (keputusan user): tanpa label teks — ikon saja;
//   nama item tetap terbaca screen reader lewat aria-label (§12.5)
// - highlight aktif berukuran TETAP (pill h-11 w-11; tengah rounded
//   rectangle h-12 w-14) agar tidak "loncat" mengikuti lebar konten
//   saat ganti tab
// - item aktif: --color-primary + indikator bentuk (pill),
//   bukan warna saja (§3.2, §12.6) + aria-current="page"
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
      <ul className="mx-auto grid h-16 max-w-5xl grid-cols-5">
        {NAV_ITEMS.map((item) => {
          const aktif = item.aktif(pathname)
          const tengah = item.key === 'workout'

          return (
            <li key={item.key} className="flex items-center justify-center">
              <Link
                to={item.to}
                aria-label={item.label}
                aria-current={aktif ? 'page' : undefined}
                className={[
                  'flex items-center justify-center transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-raised',
                  tengah
                    ? // Aksi tengah: sejajar (tanpa translate), rounded
                      // rectangle 56×48 — sedikit lebih besar dari tab.
                      'h-12 w-14 rounded-2xl bg-primary text-on-primary shadow-raised'
                    : // Ukuran tetap 44×44 (min touch §12.7) → highlight
                      // seragam, tidak mengikuti lebar konten.
                      [
                        'h-11 w-11 rounded-full',
                        aktif ? 'bg-primary-soft text-primary' : 'text-ink-muted',
                      ].join(' '),
                ].join(' ')}
              >
                <span className="h-6 w-6">{item.ikon}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

export default BottomNav
