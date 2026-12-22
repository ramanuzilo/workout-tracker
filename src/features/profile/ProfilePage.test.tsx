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
// ============================================================

import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { version } from '../../../package.json'
import { ThemeProvider } from '@/components/layout/ThemeProvider'
import { ToastProvider } from '@/components/ui/Toast'
import { useAuth, type AuthState } from '@/hooks/useAuth'
import { ProfilePage } from './ProfilePage'

vi.mock('@/hooks/useAuth', () => ({
  useAuth: vi.fn(),
}))

const EMAIL = 'user1@example.com'

function sesi(email: string | null): AuthState['session'] {
  return { user: { email } } as unknown as AuthState['session']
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

  it('TIDAK ada tombol "Hapus data workout" (menunggu RPC, T5-01)', () => {
    renderProfile()
    expect(screen.queryByRole('button', { name: /Hapus data/i })).toBeNull()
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

  it('kartu Data & privasi menjelaskan akses data (tanpa tombol destruktif)', () => {
    renderProfile()
    expect(screen.getByText('Data workout hanya dapat diakses oleh akun Anda.')).toBeTruthy()
  })

  it('header halaman tetap "Profile" (T1-16)', () => {
    renderProfile()
    expect(screen.getByRole('heading', { level: 1, name: 'Profile' })).toBeTruthy()
  })
})
