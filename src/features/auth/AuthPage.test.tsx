import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { NavigateFunction, Location } from 'react-router-dom'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { ToastProvider } from '@/components/ui/Toast'

// ------------------------------------------------------------------
// Mock useAuth: state di luar React agar tes dapat menyetel sesi /
// loading / verificationNotice kapan pun (mirip perilaku AuthProvider
// sungguhan yang memperbarui state lewat onAuthStateChange).
// ------------------------------------------------------------------
const h = vi.hoisted(() => {
  const listeners = new Set<() => void>()

  const mocks = {
    signIn: vi.fn<(email: string, password: string) => Promise<void>>(),
    signUp: vi.fn<(email: string, password: string) => Promise<void>>(),
    signOut: vi.fn<() => Promise<void>>(),
    /** `track` analytics (T4-08) — sign_up dicatat setelah session. */
    track: vi.fn(),
  }

  type Snap = {
    session: { user: { id: string } } | null
    loading: boolean
    verificationNotice: string | null
  }

  const awal = (): Snap => ({ session: null, loading: false, verificationNotice: null })

  let snap = awal()
  let cache: (Snap & typeof mocks) | null = null

  return {
    listeners,
    mocks,
    get() {
      if (cache === null) cache = { ...snap, ...mocks }
      return cache
    },
    set(patch: Partial<Snap>) {
      snap = { ...snap, ...patch }
      cache = null
      for (const cb of listeners) cb()
    },
    reset() {
      snap = awal()
      cache = null
      mocks.signIn.mockReset()
      mocks.signUp.mockReset()
      mocks.signOut.mockReset()
      mocks.track.mockReset()
    },
  }
})

vi.mock('@/hooks/useAuth', async () => {
  const react = await import('react')
  return {
    useAuth: () =>
      react.useSyncExternalStore(
        (cb: () => void) => {
          h.listeners.add(cb)
          return () => {
            h.listeners.delete(cb)
          }
        },
        h.get,
      ),
  }
})

vi.mock('@/lib/analytics', () => ({ track: h.mocks.track }))

import { AuthPage, sanitizeRedirectPath } from './AuthPage'

const SESI = { user: { id: 'u-test' } }

/** Pengamat lokasi: mencatat path terakhir agar tes bisa memeriksa redirect. */
function Pengamat({ onNav, onLokasi }: { onNav: (n: NavigateFunction) => void; onLokasi: (l: Location) => void }) {
  const navigate = useNavigate()
  const lokasi = useLocation()
  onNav(navigate)
  onLokasi(lokasi)
  return null
}

function renderHalaman() {
  const lokasi: Location[] = []
  let navigate: NavigateFunction = () => {}
  const nav = (n: NavigateFunction) => {
    navigate = n
  }
  const lihat = (l: Location) => {
    lokasi.push(l)
  }

  const utils = render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/login']}>
        <AuthPage />
        <Pengamat onNav={nav} onLokasi={lihat} />
      </MemoryRouter>
    </ToastProvider>,
  )

  const pathTerakhir = () => lokasi[lokasi.length - 1]?.pathname
  const aturState = (state: unknown) => {
    act(() => {
      navigate('/login', { state, replace: true })
    })
  }

  return { ...utils, pathTerakhir, aturState, lokasi }
}

async function isiField(user: ReturnType<typeof userEvent.setup>, email: string, password: string) {
  await user.type(screen.getByLabelText('Email'), email)
  await user.type(screen.getByLabelText('Password'), password)
}

beforeEach(() => {
  h.reset()
})

// ------------------------------------------------------------------
// Wordmark & tata letak (acceptance T1-15)
// ------------------------------------------------------------------
describe('AuthPage — wordmark & aksesibilitas dasar', () => {
  it('menampilkan wordmark EVOLTRA (h1) dan tagline di atas form', () => {
    renderHalaman()

    expect(screen.getByRole('heading', { level: 1, name: 'EVOLTRA' })).toBeTruthy()
    expect(screen.getByText('Evolution Through Action')).toBeTruthy()
    // Form tetap ada di bawahnya.
    expect(document.querySelector('form')).toBeTruthy()
  })

  it('fokus awal di field email (autofocus §6.1)', () => {
    renderHalaman()

    expect(document.activeElement).toBe(screen.getByLabelText('Email'))
  })

  it('satu h1; judul form memakai h2 (§12.2)', () => {
    renderHalaman()

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 2, name: 'Masuk' })).toBeTruthy()
  })
})

// ------------------------------------------------------------------
// Toggle mode (§6.1: field TIDAK di-reset)
// ------------------------------------------------------------------
describe('AuthPage — toggle Masuk/Daftar', () => {
  it('mengganti judul, label tombol, dan helper tanpa mereset field', async () => {
    const user = userEvent.setup()
    renderHalaman()

    await isiField(user, 'budi@contoh.com', 'password123')

    await user.click(screen.getByRole('radio', { name: 'Daftar' }))

    expect(screen.getByRole('heading', { level: 2, name: 'Daftar' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Daftar' })).toBeTruthy()
    // Field tidak di-reset (§6.1).
    expect(screen.getByLabelText('Email')).toHaveProperty('value', 'budi@contoh.com')
    expect(screen.getByLabelText('Password')).toHaveProperty('value', 'password123')
    // Helper password hanya di mode daftar.
    expect(screen.getByText('Minimal 8 karakter.')).toBeTruthy()
    expect(screen.getByLabelText('Password').getAttribute('autocomplete')).toBe('new-password')
  })

  it('tautan mode di bawah tombol juga berpindah mode', async () => {
    const user = userEvent.setup()
    renderHalaman()

    // Mode login → "Belum punya akun? Daftar" membawa ke mode daftar.
    await user.click(screen.getByRole('button', { name: 'Belum punya akun? Daftar' }))

    expect(screen.getByRole('heading', { level: 2, name: 'Daftar' })).toBeTruthy()
    expect(screen.getByText('Minimal 8 karakter.')).toBeTruthy()

    // Kembali ke login → helper password hilang lagi.
    await user.click(screen.getByRole('button', { name: 'Sudah punya akun? Masuk' }))

    expect(screen.getByRole('heading', { level: 2, name: 'Masuk' })).toBeTruthy()
    expect(screen.queryByText('Minimal 8 karakter.')).toBeNull()
  })

  it('banner error lama dibersihkan saat berganti mode', async () => {
    const user = userEvent.setup()
    h.mocks.signIn.mockRejectedValue(new AppError('auth', 'Email atau password tidak cocok. Periksa lalu coba lagi.'))
    renderHalaman()

    await isiField(user, 'budi@contoh.com', 'password123')
    await user.click(screen.getByRole('button', { name: 'Masuk' }))
    expect(await screen.findByRole('alert')).toBeTruthy()

    await user.click(screen.getByRole('radio', { name: 'Daftar' }))

    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('panah kiri/kanan pada radiogroup memindah mode dan fokus (§12.3)', async () => {
    const user = userEvent.setup()
    renderHalaman()

    const masuk = screen.getByRole('radio', { name: 'Masuk' })
    masuk.focus()
    await user.keyboard('{ArrowRight}')

    const daftar = screen.getByRole('radio', { name: 'Daftar' })
    expect(daftar.getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(daftar)

    await user.keyboard('{ArrowLeft}')
    expect(masuk.getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(masuk)
  })
})

// ------------------------------------------------------------------
// Validasi (§7.3): blur format, submit kelengkapan, fokus field pertama
// ------------------------------------------------------------------
describe('AuthPage — validasi', () => {
  it('submit kosong → error format email & password, ringkasan, fokus ke email', async () => {
    const user = userEvent.setup()
    renderHalaman()

    await user.click(screen.getByRole('button', { name: 'Masuk' }))

    expect(screen.getByText('Masukkan email yang valid.')).toBeTruthy()
    expect(screen.getByText('Password minimal 8 karakter.')).toBeTruthy()
    // >1 error → ringkasan (§7.3).
    expect(screen.getByText('Periksa kembali isian Anda.')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByLabelText('Email'))
    // Tidak ada request jaringan saat validasi client gagal.
    expect(h.mocks.signIn).not.toHaveBeenCalled()
  })

  it('password < 8 karakter ditolak dengan pesan jelas', async () => {
    const user = userEvent.setup()
    renderHalaman()

    await isiField(user, 'budi@contoh.com', 'abc123')
    await user.click(screen.getByRole('button', { name: 'Masuk' }))

    expect(screen.getByText('Password minimal 8 karakter.')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByLabelText('Password'))
    expect(h.mocks.signIn).not.toHaveBeenCalled()
  })

  it('format email divalidasi saat blur; diperbaiki → error hilang', async () => {
    const user = userEvent.setup()
    renderHalaman()

    const email = screen.getByLabelText('Email')
    await user.type(email, 'bukan-email')
    await user.tab()

    expect(screen.getByText('Masukkan email yang valid.')).toBeTruthy()

    await user.clear(email)
    await user.type(email, 'budi@contoh.com')

    expect(screen.queryByText('Masukkan email yang valid.')).toBeNull()
  })
})

// ------------------------------------------------------------------
// Login: banner ramah, tidak membocorkan email, redirect aman
// ------------------------------------------------------------------
describe('AuthPage — login', () => {
  it('kredensial salah → banner persis copy §6.1 tanpa membocorkan email', async () => {
    const user = userEvent.setup()
    h.mocks.signIn.mockRejectedValue(
      new AppError('auth', 'Email atau password tidak cocok. Periksa lalu coba lagi.'),
    )
    renderHalaman()

    await isiField(user, 'budi@contoh.com', 'password123')
    await user.click(screen.getByRole('button', { name: 'Masuk' }))

    const banner = await screen.findByRole('alert')
    expect(banner.textContent).toBe('Email atau password tidak cocok. Periksa lalu coba lagi.')
    // Tidak membocorkan apakah email terdaftar (anti-enumerasi §6.1).
    expect(banner.textContent).not.toContain('budi@contoh.com')
    expect(banner.textContent).not.toMatch(/terdaftar|tidak ditemukan/i)
    // Login gagal tidak mengarahkan di mana pun.
    expect(h.mocks.signIn).toHaveBeenCalledWith('budi@contoh.com', 'password123')
  })

  it('login sukses → diarahkan ke Dashboard `/`', async () => {
    const user = userEvent.setup()
    h.mocks.signIn.mockImplementation(async () => {
      h.set({ session: SESI })
    })
    const { pathTerakhir } = renderHalaman()

    await isiField(user, 'budi@contoh.com', 'password123')
    await user.click(screen.getByRole('button', { name: 'Masuk' }))

    await waitFor(() => expect(pathTerakhir()).toBe('/'))
    // Bukan halaman register → tanpa toast "Akun berhasil dibuat."
    expect(screen.queryByText('Akun berhasil dibuat.')).toBeNull()
    // Analytics T4-08: login BUKAN sign_up.
    expect(h.mocks.track).not.toHaveBeenCalledWith('sign_up')
  })

  it('kembali ke tujuan asal yang aman (`/history`)', async () => {
    const user = userEvent.setup()
    h.mocks.signIn.mockImplementation(async () => {
      h.set({ session: SESI })
    })
    const { pathTerakhir, aturState } = renderHalaman()
    aturState({ from: '/history' })

    await isiField(user, 'budi@contoh.com', 'password123')
    await user.click(screen.getByRole('button', { name: 'Masuk' }))

    await waitFor(() => expect(pathTerakhir()).toBe('/history'))
  })

  it('tujuan tidak aman (`//evil.com`) jatuh ke `/`', async () => {
    const user = userEvent.setup()
    h.mocks.signIn.mockImplementation(async () => {
      h.set({ session: SESI })
    })
    const { pathTerakhir, aturState } = renderHalaman()
    aturState({ from: '//evil.com' })

    await isiField(user, 'budi@contoh.com', 'password123')
    await user.click(screen.getByRole('button', { name: 'Masuk' }))

    await waitFor(() => expect(pathTerakhir()).toBe('/'))
  })

  it('sudah login saat mount → langsung redirect (publik, §8.1)', async () => {
    h.set({ session: SESI })
    const { pathTerakhir } = renderHalaman()

    await waitFor(() => expect(pathTerakhir()).toBe('/'))
  })

  it('loading sesi true → redirect ditahan (anti flash-redirect §8.3)', async () => {
    h.set({ session: SESI, loading: true })
    const { pathTerakhir } = renderHalaman()

    await waitFor(() => expect(document.querySelector('form')).toBeTruthy())
    expect(pathTerakhir()).toBe('/login')

    act(() => {
      h.set({ loading: false })
    })
    await waitFor(() => expect(pathTerakhir()).toBe('/'))
  })
})

// ------------------------------------------------------------------
// Register & kartu verifikasi
// ------------------------------------------------------------------
describe('AuthPage — register', () => {
  it('password < 8 karakter ditolak sebelum request dikirim', async () => {
    const user = userEvent.setup()
    renderHalaman()

    await user.click(screen.getByRole('radio', { name: 'Daftar' }))
    await isiField(user, 'baru@contoh.com', 'abc')
    await user.click(screen.getByRole('button', { name: 'Daftar' }))

    expect(screen.getByText('Password minimal 8 karakter.')).toBeTruthy()
    expect(h.mocks.signUp).not.toHaveBeenCalled()
  })

  it('register tanpa email confirmation → Dashboard + toast "Akun berhasil dibuat."', async () => {
    const user = userEvent.setup()
    h.mocks.signUp.mockImplementation(async () => {
      h.set({ session: SESI })
    })
    const { pathTerakhir } = renderHalaman()

    await user.click(screen.getByRole('radio', { name: 'Daftar' }))
    await isiField(user, 'baru@contoh.com', 'password123')
    await user.click(screen.getByRole('button', { name: 'Daftar' }))

    expect(await screen.findByText('Akun berhasil dibuat.')).toBeTruthy()
    await waitFor(() => expect(pathTerakhir()).toBe('/'))
    expect(h.mocks.signUp).toHaveBeenCalledWith('baru@contoh.com', 'password123')
    // Analytics T4-08: sign_up dicatat SETELAH session aktif
    // (TECH_SPEC §11.1) — tanpa props/PII.
    expect(h.mocks.track).toHaveBeenCalledWith('sign_up')
    expect(h.mocks.track).toHaveBeenCalledTimes(1)
  })

  it('register dengan email confirmation → kartu "Cek email Anda"', async () => {
    const user = userEvent.setup()
    h.mocks.signUp.mockImplementation(async () => {
      h.set({ verificationNotice: 'Cek email untuk verifikasi' })
    })
    renderHalaman()

    await user.click(screen.getByRole('radio', { name: 'Daftar' }))
    await isiField(user, 'baru@contoh.com', 'password123')
    await user.click(screen.getByRole('button', { name: 'Daftar' }))

    const kartu = await screen.findByRole('status')
    expect(kartu.textContent).toContain('Cek email Anda')
    expect(kartu.textContent).toContain('Kami mengirim tautan verifikasi ke baru@contoh.com.')
    // Tidak ada redirect saat menunggu verifikasi.
    expect(h.mocks.signUp).toHaveBeenCalledTimes(1)
    // Analytics T4-08: session BELUM aktif (menunggu verifikasi)
    // → sign_up belum dicatat (§11.1).
    expect(h.mocks.track).not.toHaveBeenCalledWith('sign_up')
  })

  it('kartu verifikasi: "Kembali ke Masuk" mengembalikan ke form mode login', async () => {
    const user = userEvent.setup()
    h.set({ verificationNotice: 'Cek email untuk verifikasi' })
    renderHalaman()

    // notice awal → kartu tampil saat mount
    const kartu = await screen.findByRole('status')
    expect(kartu.textContent).toContain('Cek email Anda')

    await user.click(screen.getByRole('button', { name: 'Kembali ke Masuk' }))

    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.getByRole('heading', { level: 2, name: 'Masuk' })).toBeTruthy()
    expect(document.querySelector('form')).toBeTruthy()
  })
})

// ------------------------------------------------------------------
// State proses & tombol lihat password
// ------------------------------------------------------------------
describe('AuthPage — proses & password', () => {
  it('saat proses: tombol aria-busy + label "Memproses…", field disabled', async () => {
    const user = userEvent.setup()
    h.mocks.signIn.mockImplementation(() => new Promise(() => {}))
    renderHalaman()

    await isiField(user, 'budi@contoh.com', 'password123')
    await user.click(screen.getByRole('button', { name: 'Masuk' }))

    const tombol = await screen.findByRole('button', { name: 'Memproses…' })
    expect(tombol.getAttribute('aria-busy')).toBe('true')
    expect(screen.getByLabelText('Email')).toHaveProperty('disabled', true)
    expect(screen.getByLabelText('Password')).toHaveProperty('disabled', true)
    // Klik ganda tidak mengirim dua request.
    expect(h.mocks.signIn).toHaveBeenCalledTimes(1)
  })

  it('tombol lihat password mengubah aria-label dan type input (§6.1)', async () => {
    const user = userEvent.setup()
    renderHalaman()

    const input = screen.getByLabelText('Password')
    expect(input.getAttribute('type')).toBe('password')

    const tombol = screen.getByRole('button', { name: 'Tampilkan password' })
    await user.click(tombol)

    expect(screen.getByLabelText('Password').getAttribute('type')).toBe('text')
    expect(screen.getByRole('button', { name: 'Sembunyikan password' })).toBeTruthy()
  })
})

// ------------------------------------------------------------------
// sanitizeRedirectPath — tujuan redirect aman (§8.1)
// ------------------------------------------------------------------
describe('sanitizeRedirectPath', () => {
  it('mempertahankan path internal', () => {
    expect(sanitizeRedirectPath('/history')).toBe('/history')
    expect(sanitizeRedirectPath('/workout/new')).toBe('/workout/new')
  })

  it('menerima objek location (dipakai ProtectedRoute)', () => {
    expect(sanitizeRedirectPath({ pathname: '/progress' })).toBe('/progress')
  })

  it('menolak URL absolut, protocol-relative, dan backslash', () => {
    expect(sanitizeRedirectPath('https://evil.com')).toBe('/')
    expect(sanitizeRedirectPath('//evil.com')).toBe('/')
    expect(sanitizeRedirectPath('/\\evil.com')).toBe('/')
    expect(sanitizeRedirectPath('javascript:alert(1)')).toBe('/')
  })

  it('null/undefined/nilai aneh → `/`', () => {
    expect(sanitizeRedirectPath(null)).toBe('/')
    expect(sanitizeRedirectPath(undefined)).toBe('/')
    expect(sanitizeRedirectPath(123)).toBe('/')
    expect(sanitizeRedirectPath({})).toBe('/')
  })
})
