// ============================================================
// EVOLTRA — NotFoundPage (UI_UX_SPEC.md §6.10 P09, TECH_SPEC.md §8.1)
//
// Aturan §6.10:
// - judul "Halaman tidak ditemukan" + alasan singkat, TANPA detail
//   teknis/URL
// - CTA **Ke Dashboard**
// - belum login → tanpa navigasi bawah (halaman publik biasa)
// - sudah login → tampilkan App Shell (dan bottom nav pada T1-17)
//
// Route `*` berada di luar ProtectedRoute (§8.1) sehingga halaman ini
// tidak pernah ikut melempar pengguna ke /login.
// ============================================================

import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { Button } from '@/components/ui/Button'
import { AppLayout } from '@/components/layout/AppLayout'
import { SkeletonList } from '@/components/ui/Skeleton'

const IKON_404 = (
  <span
    aria-hidden="true"
    className="flex h-16 w-16 items-center justify-center rounded-card border border-line bg-surface text-xl font-bold tracking-widest text-ink-muted"
  >
    404
  </span>
)

function IsiNotFound({ onDashboard }: { onDashboard: () => void }) {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 text-center [overflow-wrap:anywhere]">
      {IKON_404}
      <h1 className="mt-4 text-xl font-bold text-ink">Halaman tidak ditemukan</h1>
      <p className="mt-1 max-w-xs text-sm text-ink-muted">
        Tautan mungkin salah atau halaman sudah dipindahkan.
      </p>
      <Button variant="primary" size="lg" className="mt-5 w-full max-w-xs" onClick={onDashboard}>
        Ke Dashboard
      </Button>
    </div>
  )
}

export function NotFoundPage() {
  const navigate = useNavigate()
  const { session, loading } = useAuth()

  const keDashboard = () => navigate('/')

  // Pemeriksaan sesi belum selesai → skeleton dulu (§8.3): tanpa ini
  // halaman sempat render cabang "belum login" lalu berganti ke App
  // Shell, yang berarti CTA-nya dirender dua kali (kedip + node lama
  // terlepas dari DOM).
  if (loading) {
    return (
      <main id="konten-utama" className="min-h-screen bg-bg">
        <div
          data-testid="rute-memuat"
          className="mx-auto w-full max-w-5xl px-4 pt-[calc(env(safe-area-inset-top)+1rem)]"
        >
          <SkeletonList loading />
        </div>
      </main>
    )
  }

  // Sudah login → tampilkan App Shell agar bottom nav tetap ada
  // (UI_UX §6.10). Tanpa session → halaman publik tanpa shell.
  if (session) {
    return (
      <AppLayout>
        <IsiNotFound onDashboard={keDashboard} />
      </AppLayout>
    )
  }

  return (
    <main id="konten-utama" className="min-h-screen bg-bg">
      <IsiNotFound onDashboard={keDashboard} />
    </main>
  )
}

export default NotFoundPage
