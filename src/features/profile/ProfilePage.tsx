// ============================================================
// EVOLTRA — ProfilePage (UI_UX_SPEC.md §6.9 P08, TECH_SPEC.md §8.1)
//
// Kartu §6.9, urutan wireframe:
// - **Akun** — email read-only (teks biasa, tanpa input edit)
// - **Tampilan** — ThemeToggle "Tema tampilan" (T4-02)
// - **Exercise** — tautan **Kelola exercise** → `/exercises` di tab
//   yang sama (navigasi client-side, tanpa window.open)
// - **Data & privasi** — penjelasan; tombol **Hapus data workout**
//   ditambahkan pada **T5-01** (butuh RPC)
// - **Keluar** — primary full-width, TANPA dialog (bukan aksi
//   destruktif §6.9); `signOut` sudah membersihkan draft user
//   (`clearDraftsForUser` di `features/auth/api.ts`, §8.3)
// - Footer: wordmark **EVOLTRA** + versi aplikasi (package.json)
//
// Sengaja TIDAK ditampilkan (AC T4-03):
// - pengaturan satuan/notifikasi — di luar MVP (§6.9)
// - display name — fitur Should (T4-04) belum aktif; jangan
//   menampilkan field kosong (§6.9)
// ============================================================

import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { version } from '../../../package.json'
import { Button } from '@/components/ui/Button'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import { useToast } from '@/components/ui/Toast'
import { useAuth } from '@/hooks/useAuth'

/** Kartu §6.9 — pola card app: border line + surface. */
function Kartu({ judul, children }: { judul: string; children: ReactNode }) {
  return (
    <section className="rounded-card border border-line bg-surface p-4">
      <h2 className="mb-3 text-base font-semibold text-ink">{judul}</h2>
      {children}
    </section>
  )
}

export function ProfilePage() {
  const { session, signOut } = useAuth()
  const { error } = useToast()
  const navigate = useNavigate()
  const [keluar, setKeluar] = useState(false)

  // ProtectedRoute menjamin session ada (§8.3) — fallback defensif saja.
  const email = session?.user.email

  async function padaKeluar() {
    setKeluar(true)
    try {
      // Tanpa dialog (§6.9); draft dibersihkan di api.signOut (§8.3).
      await signOut()
      // SIGNED_OUT → ProtectedRoute melempar ke /login; bila tidak
      // (mis. state lambat), tetap arahkan agar tidak menggantung.
      navigate('/login', { replace: true })
    } catch (err) {
      // Hanya userMessage yang tampil (§6.7).
      error((err as { userMessage?: string }).userMessage ?? 'Gagal keluar. Coba lagi.')
      setKeluar(false)
    }
  }

  return (
    <>
      <header className="mb-4">
        <h1 className="text-xl font-bold text-ink">Profile</h1>
      </header>

      <div className="space-y-4">
        <Kartu judul="Akun">
          {email && (
            <>
              <p className="text-base text-ink">{email}</p>
              <p className="mt-1 text-xs text-ink-muted">Email tidak dapat diubah</p>
            </>
          )}
        </Kartu>

        <Kartu judul="Tampilan">
          <ThemeToggle />
        </Kartu>

        <Kartu judul="Exercise">
          <p className="mb-3 text-sm text-ink-muted">Kelola daftar gerakan Anda</p>
          <Button variant="secondary" onClick={() => navigate('/exercises')}>
            Kelola exercise
          </Button>
        </Kartu>

        <Kartu judul="Data & privasi">
          {/* Tombol Hapus data workout = T5-01 (RPC belum tersedia). */}
          <p className="text-sm text-ink-muted">
            Data workout hanya dapat diakses oleh akun Anda.
          </p>
        </Kartu>

        <Button size="lg" className="w-full" loading={keluar} onClick={padaKeluar}>
          Keluar
        </Button>

        <footer className="pb-2 text-sm text-ink-muted">
          <span className="font-semibold text-ink">EVOLTRA</span> · v{version}
        </footer>
      </div>
    </>
  )
}

export default ProfilePage
