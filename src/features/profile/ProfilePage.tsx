// ============================================================
// EVOLTRA — ProfilePage (UI_UX_SPEC.md §6.9 P08, TECH_SPEC.md §8.1)
//
// Kartu §6.9, urutan wireframe:
// - **Akun** — email read-only (teks biasa, tanpa input edit)
// - **Tampilan** — ThemeToggle "Tema tampilan" (T4-02)
// - **Exercise** — tautan **Kelola exercise** → `/exercises` di tab
//   yang sama (navigasi client-side, tanpa window.open)
// - **Data & privasi** — penjelasan; tombol **Hapus data workout**
//   (T5-01, §13.7) → dialog destruktif **O03** (fokus awal Batal)
//   → RPC `delete_my_data` → `clearDraftsForUser` → `signOut` →
//   Login. Gagal → banner **Coba lagi** (§6.6) — data di server
//   tidak berubah (RPC atomic).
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

import { useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { version } from '../../../package.json'
import { Banner } from '@/components/ui/Banner'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import { useToast } from '@/components/ui/Toast'
import { useAuth } from '@/hooks/useAuth'
import { AppError, mapSupabaseError } from '@/lib/errors'
import { clearDraftsForUser } from '@/lib/draft-storage'
import { deleteMyData } from './api'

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

  // --- Hapus data workout (T5-01, §13.7 / O03 §6.11) ---
  /** Dialog **O03** terbuka? */
  const [dialogHapus, setDialogHapus] = useState(false)
  /** Proses hapus → label "Menghapus…" + dialog tak bisa ditutup. */
  const [menghapus, setMenghapus] = useState(false)
  /** Guard sinkron — cegah double-klik konfirmasi (pola §8.7#7). */
  const menghapusRef = useRef(false)
  /** Banner error hapus + **Coba lagi** (§6.6, §11.5). */
  const [errorHapus, setErrorHapus] = useState<AppError | null>(null)

  const bukaDialogHapus = () => {
    setErrorHapus(null)
    setDialogHapus(true)
  }

  /**
   * Konfirmasi O03 → RPC `delete_my_data` (§13.7) →
   * `clearDraftsForUser` → `signOut` → Login.
   *
   * Gagal di titik mana pun: dialog tertutup + banner error (data
   * server utuh — RPC atomic); akun & data tidak berubah sehingga
   * **Coba lagi** aman diulang.
   */
  const jalankanHapus = async () => {
    const uid = session?.user.id
    if (!uid || menghapusRef.current) return
    menghapusRef.current = true
    setMenghapus(true)
    setErrorHapus(null)
    try {
      await deleteMyData()
      // Draft lokal ikut dibersihkan (§13.7 langkah 2); signOut
      // juga membersihkan draft (§8.3) — pemanggilan dobel aman.
      clearDraftsForUser(uid)
      await signOut()
      setDialogHapus(false)
      navigate('/login', { replace: true })
    } catch (err) {
      // Hanya userMessage yang tampil (§6.7); dialog tertutup agar
      // banner + **Coba lagi** terlihat (pola §8.8 hapus workout).
      setDialogHapus(false)
      setErrorHapus(err instanceof AppError ? err : mapSupabaseError(err))
    } finally {
      menghapusRef.current = false
      setMenghapus(false)
    }
  }

  return (
    <>
      <header className="mb-4">
        <h1 className="text-xl font-bold text-ink">Profile</h1>
      </header>

      {errorHapus && (
        <div className="mb-4">
          <Banner action={{ label: 'Coba lagi', onClick: jalankanHapus, loading: menghapus }}>
            {errorHapus.userMessage}
          </Banner>
        </div>
      )}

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
          <p className="text-sm text-ink-muted">
            Data workout hanya dapat diakses oleh akun Anda.
          </p>
          {/* T5-01: danger (§6.9 wireframe); klik → O03. */}
          <Button variant="danger" className="mt-3" onClick={bukaDialogHapus}>
            Hapus data workout
          </Button>
        </Kartu>

        <Button size="lg" className="w-full" loading={keluar} onClick={padaKeluar}>
          Keluar
        </Button>

        <footer className="pb-2 text-sm text-ink-muted">
          <span className="font-semibold text-ink">EVOLTRA</span> · v{version}
        </footer>
      </div>

      {/* O03 (§6.11): fokus awal Batal — TIDAK pada tombol
          destruktif; konfirmasi armed setelah dialog tampil. */}
      <ConfirmDialog
        open={dialogHapus}
        title="Hapus data workout?"
        message="Semua sesi workout, set, custom exercise milik Anda, dan data analitik akan dihapus permanen dan tidak dapat dibatalkan. Akun Anda tetap ada dan masih dapat digunakan untuk login."
        confirmLabel="Hapus data workout"
        processing={menghapus}
        processingLabel="Menghapus…"
        onCancel={() => setDialogHapus(false)}
        onConfirm={jalankanHapus}
      />
    </>
  )
}

export default ProfilePage
