// ============================================================
// EVOLTRA — ProfilePage (backlog T4-03; UI_UX_SPEC.md §6.9)
//
// AC:
// - email tidak dapat diedit (teks, bukan input)
// - tema berfungsi dan tersimpan
// - Kelola exercise membuka /exercises di tab yang sama
// - logout tanpa dialog, menghapus draft (api.signOut §8.3),
//   dan kembali ke Login
// - tidak ada pengaturan satuan/notifikasi
// - display name tidak ditampilkan (fitur Should T4-04 belum aktif)
// - footer menampilkan wordmark EVOLTRA dan versi aplikasi
// - layout nyaman di 360 px (dicek via CDP; unit: tanpa overflow
//   struktural — semua konten dalam satu kolom)
// - T5-01 (§13.7): tombol "Hapus data workout" → dialog O03 yang
//   menjelaskan konsekuensi, fokus awal Batal (bukan destruktif);
//   konfirmasi → RPC → clearDraftsForUser → signOut → Login;
//   gagal → banner, tanpa perubahan data/panggilan lanjutan
// ============================================================

import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { version } from '../../../package.json'
import { ThemeProvider } from '@/components/layout/ThemeProvider'
import { ToastProvider } from '@/components/ui/Toast'
import { AppError } from '@/lib/errors'
import { useAuth, type AuthState } from '@/hooks/useAuth'
import { ProfilePage } from './ProfilePage'

vi.mock('@/hooks/useAuth', () => ({
  useAuth: vi.fn(),
}))

// T5-01: mock jalur hapus data — RPC + draft lokal (signOut dari
// useAuth sudah di-mock di atas).
const h = vi.hoisted(() => ({
  hapus: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
  clearDrafts: vi.fn(),
}))

vi.mock('./api', () => ({
  deleteMyData: h.hapus,
}))

vi.mock('@/lib/draft-storage', () => ({
  clearDraftsForUser: h.clearDrafts,
}))

const EMAIL = 'user1@example.com'
const USER_ID = 'user-1'

function sesi(email: string | null): AuthState['session'] {
  return { user: { id: USER_ID, email } } as unknown as AuthState['session']
}

function renderProfile(opts: { email?: string | null; signOut?: Mock<() => Promise<void>> } = {}) {
  const signOut = opts.signOut ?? vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
  vi.mocked(useAuth).mockReturnValue({
    session: sesi(opts.email === undefined ? EMAIL : opts.email),
    loading: false,
    signIn: vi.fn(),
    signUp: vi.fn(),
    signOut,
    verificationNotice: null,
  })

  const hasil = render(
    <MemoryRouter initialEntries={['/profile']}>
      <ThemeProvider>
        <ToastProvider>
          <Routes>
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/exercises" element={<div>Halaman Exercises</div>} />
            <Route path="/login" element={<div>Halaman Login</div>} />
          </Routes>
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>,
  )
  return { ...hasil, signOut }
}

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
})

describe('ProfilePage — Akun (AC: email tidak dapat diedit)', () => {
  it('menampilkan email sebagai teks biasa', () => {
    renderProfile()
    expect(screen.getByText(EMAIL)).toBeTruthy()
  })

  it('TIDAK ada input/textarea sama sekali (email & display name tak bisa diedit)', () => {
    const { container } = renderProfile()
    expect(container.querySelectorAll('input, textarea, select')).toHaveLength(0)
  })

  it('menampilkan penjelasan "Email tidak dapat diubah"', () => {
    renderProfile()
    expect(screen.getByText('Email tidak dapat diubah')).toBeTruthy()
  })

  it('email null (defensif) → kartu Akun tanpa baris kosong', () => {
    renderProfile({ email: null })
    expect(screen.getByRole('heading', { name: 'Akun' })).toBeTruthy()
    expect(screen.queryByText('Email tidak dapat diubah')).toBeNull()
  })
})

describe('ProfilePage — Tampilan (AC: tema berfungsi & tersimpan)', () => {
  it('ThemeToggle "Tema tampilan" hadir di kartu Tampilan', () => {
    renderProfile()
    expect(screen.getByRole('heading', { name: 'Tampilan' })).toBeTruthy()
    expect(screen.getByRole('radiogroup', { name: 'Tema tampilan' })).toBeTruthy()
  })

  it('klik Gelap langsung menerapkan + menyimpan tema', () => {
    renderProfile()
    fireEvent.click(screen.getByRole('radio', { name: 'Gelap' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('workout-theme:v1')).toBe('dark')
  })
})

describe('ProfilePage — Exercise (AC: Kelola exercise → /exercises tab sama)', () => {
  it('klik "Kelola exercise" membuka /exercises (navigasi dalam tab)', () => {
    const bukaTab = vi.spyOn(window, 'open').mockImplementation(() => null)
    renderProfile()
    fireEvent.click(screen.getByRole('button', { name: 'Kelola exercise' }))
    expect(screen.getByText('Halaman Exercises')).toBeTruthy()
    // buka tab baru = window.open — tidak boleh terjadi
    expect(bukaTab).not.toHaveBeenCalled()
    bukaTab.mockRestore()
  })
})

describe('ProfilePage — Keluar (AC: tanpa dialog, kembali ke Login)', () => {
  it('klik Keluar memanggil signOut TANPA dialog dan pindah ke Login', async () => {
    const { signOut } = renderProfile()
    fireEvent.click(screen.getByRole('button', { name: 'Keluar' }))
    expect(await screen.findByText('Halaman Login')).toBeTruthy()
    expect(signOut).toHaveBeenCalledTimes(1)
    // tanpa dialog konfirmasi (§6.9: Keluar bukan aksi destruktif)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('signOut gagal → toast userMessage, TIDAK pindah halaman', async () => {
    const signOut = vi.fn<() => Promise<void>>().mockRejectedValue({ userMessage: 'Gagal keluar. Coba lagi.' })
    renderProfile({ signOut })
    fireEvent.click(screen.getByRole('button', { name: 'Keluar' }))
    expect(await screen.findByText('Gagal keluar. Coba lagi.')).toBeTruthy()
    expect(screen.queryByText('Halaman Login')).toBeNull()
    expect(screen.getByRole('button', { name: 'Keluar' })).toBeTruthy()
  })
})

describe('ProfilePage — konten kartu §6.9', () => {
  it('footer menampilkan wordmark EVOLTRA + versi aplikasi (package.json)', () => {
    renderProfile()
    const footer = screen.getByText(/EVOLTRA/).closest('footer')
    expect(footer).toBeTruthy()
    expect(footer?.textContent).toContain(`v${version}`)
    expect(footer?.textContent).toContain('EVOLTRA')
  })

  it('tombol "Hapus data workout" hadir di kartu Data & privasi (T5-01)', () => {
    renderProfile()
    expect(screen.getByRole('button', { name: 'Hapus data workout' })).toBeTruthy()
  })

  it('TIDAK ada pengaturan satuan/notifikasi (di luar MVP §6.9)', () => {
    renderProfile()
    expect(document.body.textContent).not.toMatch(/satuan|notifikasi/i)
  })

  it('TIDAK menampilkan display name / field nama (fitur Should T4-04 belum aktif)', () => {
    renderProfile()
    expect(screen.queryByLabelText(/nama/i)).toBeNull()
    expect(screen.queryByText(/display name/i)).toBeNull()
  })

  it('urutan kartu sesuai wireframe: Akun → Tampilan → Exercise → Data & privasi', () => {
    renderProfile()
    const judul = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(judul).toEqual(['Akun', 'Tampilan', 'Exercise', 'Data & privasi'])
  })

  it('kartu Data & privasi menjelaskan akses data + tombol destruktif (T5-01)', () => {
    renderProfile()
    expect(screen.getByText('Data workout hanya dapat diakses oleh akun Anda.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Hapus data workout' })).toBeTruthy()
  })

  it('header halaman tetap "Profile" (T1-16)', () => {
    renderProfile()
    expect(screen.getByRole('heading', { level: 1, name: 'Profile' })).toBeTruthy()
  })
})

describe('ProfilePage — Hapus data workout (T5-01, §13.7 / O03)', () => {
  /** Buka dialog O03 dari tombol di kartu; tunggu konfirmasi armed. */
  const bukaDialog = async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Hapus data workout' }))
    const dialog = await screen.findByRole('dialog')
    // Tombol konfirmasi baru aktif SETELAH dialog tampil (O03).
    await waitFor(() => {
      const konfirmasi = within(dialog).getByRole('button', {
        name: 'Hapus data workout',
      }) as HTMLButtonElement
      expect(konfirmasi.disabled).toBe(false)
    })
    return dialog
  }

  it('dialog menjelaskan konsekuensi (permanen, akun tetap) + fokus awal Batal', async () => {
    renderProfile()
    const dialog = await bukaDialog()
    expect(within(dialog).getByRole('heading', { name: 'Hapus data workout?' })).toBeTruthy()
    expect(within(dialog).getByText(/dihapus permanen/)).toBeTruthy()
    expect(within(dialog).getByText(/tidak dapat dibatalkan/)).toBeTruthy()
    expect(within(dialog).getByText(/akun Anda tetap ada/i)).toBeTruthy()
    // Fokus awal pada Batal, BUKAN tombol destruktif (AC T5-01).
    await waitFor(() =>
      expect(document.activeElement).toBe(
        within(dialog).getByRole('button', { name: 'Batal' }),
      ),
    )
  })

  it('Batal menutup dialog tanpa memanggil API', async () => {
    renderProfile()
    const dialog = await bukaDialog()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Batal' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    expect(h.hapus).not.toHaveBeenCalled()
    expect(h.clearDrafts).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Hapus data workout' })).toBeTruthy()
  })

  it('konfirmasi → RPC → clearDraftsForUser → signOut → Login (urutan §13.7)', async () => {
    const { signOut } = renderProfile()
    const dialog = await bukaDialog()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hapus data workout' }))

    expect(await screen.findByText('Halaman Login')).toBeTruthy()
    expect(h.hapus).toHaveBeenCalledTimes(1)
    expect(h.clearDrafts).toHaveBeenCalledWith(USER_ID)
    expect(signOut).toHaveBeenCalledTimes(1)

    // Urutan: RPC dulu, baru draft dibersihkan, baru signOut.
    expect(h.hapus.mock.invocationCallOrder[0]).toBeLessThan(
      h.clearDrafts.mock.invocationCallOrder[0],
    )
    expect(h.clearDrafts.mock.invocationCallOrder[0]).toBeLessThan(
      signOut.mock.invocationCallOrder[0],
    )
  })

  it('saat proses: dialog terbuka dengan "Menghapus…" + Batal disabled', async () => {
    h.hapus.mockReturnValueOnce(new Promise(() => {})) // tak pernah selesai
    renderProfile()
    const dialog = await bukaDialog()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hapus data workout' }))

    expect(await within(dialog).findByRole('button', { name: 'Menghapus…' })).toBeTruthy()
    const batal = within(dialog).getByRole('button', { name: 'Batal' }) as HTMLButtonElement
    expect(batal.disabled).toBe(true)
    expect(screen.queryByText('Halaman Login')).toBeNull()
  })

  it('gagal → banner + Coba lagi; TANPA clearDrafts/signOut (data utuh)', async () => {
    h.hapus.mockRejectedValueOnce(
      new AppError('network', 'Koneksi bermasalah. Periksa internet lalu coba lagi.'),
    )
    renderProfile()
    const dialog = await bukaDialog()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hapus data workout' }))

    // Gagal: dialog tertutup + banner tampil (pola §8.8); tidak
    // pindah halaman, draft & sesi tidak disentuh.
    expect(
      await screen.findByText('Koneksi bermasalah. Periksa internet lalu coba lagi.'),
    ).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(h.clearDrafts).not.toHaveBeenCalled()
    expect(screen.queryByText('Halaman Login')).toBeNull()

    // Coba lagi → retry memanggil RPC ulang.
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }))
    await waitFor(() => expect(h.hapus).toHaveBeenCalledTimes(2))
  })

  it('TIDAK ada tautan/tombol "hapus akun" terpisah (AC T5-01)', () => {
    renderProfile()
    expect(screen.queryByRole('link', { name: /hapus akun/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /hapus akun/i })).toBeNull()
  })
})
