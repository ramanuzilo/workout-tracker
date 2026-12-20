// ============================================================
// EVOLTRA — fallback Suspense route Progress (TECH_SPEC.md §8.2,
// §10.1 "Route Progress di-lazy-load", backlog T3-07)
//
// Route Progress di-`React.lazy` karena Recharts hanya dipakai di
// halaman ini (§8.2) — chunk-nya terpisah dari bundle awal.
//
// Aturan yang dipegang:
// - bentuk mengikuti halaman final (§11.3): judul → selector →
//   kartu chart 280 px → ringkasan
// - `aria-hidden` — data skeleton tidak diumumkan (§11.1 #5)
// - TANPA `<h1>`: judul "Progress" hanya boleh berasal dari halaman
//   yang sudah siap, supaya tes route membuktikan chunk benar-benar
//   dimuat, bukan menangkap skeleton.
// ============================================================

import { Skeleton } from '@/components/ui/Skeleton'

export function ProgressFallback() {
  return (
    <div aria-hidden="true" className="space-y-4">
      <div className="space-y-1.5">
        <Skeleton className="h-6 w-32 rounded-full" />
        <Skeleton className="h-4 w-56 rounded-full" />
      </div>
      <Skeleton className="h-11 w-full rounded-control" />
      <Skeleton className="h-[280px] rounded-card" />
      <Skeleton className="h-16 rounded-card" />
    </div>
  )
}

export default ProgressFallback
