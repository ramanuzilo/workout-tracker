// ============================================================
// EVOLTRA — ProtectedRoute (TECH_SPEC.md §8.1, §8.3)
//
// Aturan §8.3:
// - `loading` → tampilkan skeleton (bukan redirect kilat, agar tidak
//   ada flash-redirect ke /login saat sesi masih diperiksa)
// - tanpa session → `<Navigate to="/login" replace state={{ from: location }} />`
//   sehingga setelah login pengguna kembali ke halaman asal (§8.1)
//
// Route anak dirender lewat `<Outlet />` sehingga bentuk route tetap
// sesuai route map §8.1 (AppLayout sebagai parent pathless).
// ============================================================

import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { SkeletonList } from '@/components/ui/Skeleton'

/** Skeleton saat pemeriksaan sesi berlangsung (§8.3). */
function RuteMemuat() {
  return (
    <div
      data-testid="rute-memuat"
      className="mx-auto w-full max-w-3xl px-4 pt-[calc(env(safe-area-inset-top)+1rem)]"
    >
      <SkeletonList loading />
    </div>
  )
}

export function ProtectedRoute() {
  const { session, loading } = useAuth()
  const location = useLocation()

  if (loading) return <RuteMemuat />

  if (!session) {
    // `replace` agar tombol kembali browser tidak berputar di rute
    // yang selalu memantulkan ke /login.
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  return <Outlet />
}
