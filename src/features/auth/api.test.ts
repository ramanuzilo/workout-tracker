import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'

// Mock client Supabase: tes ini hanya memeriksa kontrak API auth,
// bukan jaringan (TECH_SPEC §8.3).
vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithPassword: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn(),
      getSession: vi.fn(),
    },
  },
}))

// Draft storage dibuat di T2-14; di sini hanya dipastikan dipanggil
// dengan userId yang benar saat logout (§8.3).
vi.mock('@/lib/draft-storage', () => ({
  clearDraftsForUser: vi.fn(),
}))

import { supabase } from '@/lib/supabase'
import { clearDraftsForUser } from '@/lib/draft-storage'
import {
  EMAIL_VERIFICATION_NOTICE,
  getAppBaseUrl,
  mapAuthError,
  signIn,
  signOut,
  signUp,
} from './api'

const auth = supabase.auth as unknown as {
  signInWithPassword: ReturnType<typeof vi.fn>
  signUp: ReturnType<typeof vi.fn>
  signOut: ReturnType<typeof vi.fn>
  getSession: ReturnType<typeof vi.fn>
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('getAppBaseUrl — redirect email §8.3', () => {
  it('mengarah ke base URL aplikasi, bukan route hash', () => {
    const url = getAppBaseUrl()

    expect(url.startsWith(window.location.origin)).toBe(true)
    expect(url.endsWith(import.meta.env.BASE_URL)).toBe(true)
    // Jangan pernah memakai `#/login` (§8.3, §2.3).
    expect(url).not.toContain('#')
    expect(url).not.toContain('/login')
  })
})

describe('mapAuthError — pesan ramah tanpa bocor akun', () => {
  it('invalid_credentials → pesan login yang tidak mengungkap keberadaan email', () => {
    const err = mapAuthError({ code: 'invalid_credentials', message: 'Invalid login credentials' })

    expect(err).toBeInstanceOf(AppError)
    expect(err.code).toBe('auth')
    expect(err.userMessage).toBe('Email atau password tidak cocok. Periksa lalu coba lagi.')
    expect(err.userMessage).not.toMatch(/terdaftar|tidak ditemukan|belum terdaftar/i)
  })

  it('mengenali pesan "Invalid login credentials" tanpa kode', () => {
    const err = mapAuthError({ message: 'Invalid login credentials' })
    expect(err.userMessage).toBe('Email atau password tidak cocok. Periksa lalu coba lagi.')
  })

  it('email_not_confirmed → instruksi cek inbox', () => {
    const err = mapAuthError({ code: 'email_not_confirmed', message: 'Email not confirmed' })
    expect(err.code).toBe('auth')
    expect(err.userMessage).toContain('belum diverifikasi')
  })

  it('weak_password → menyebut minimum 8 karakter', () => {
    const err = mapAuthError({ code: 'weak_password', message: 'Password should be at least 8' })
    expect(err.code).toBe('validation')
    expect(err.userMessage).toBe('Password minimal 8 karakter.')
  })

  it('user_already_exists TIDAK mengonfirmasi email terdaftar (anti-enumerasi)', () => {
    const err = mapAuthError({ code: 'user_already_exists', message: 'User already registered' })

    expect(err.userMessage).not.toMatch(/sudah terdaftar|sudah ada|registered/i)
    expect(err.userMessage).toBe('Periksa email dan password lalu coba lagi.')
  })

  it('rate limit → pesan tunggu dan coba lagi', () => {
    const err = mapAuthError({
      code: 'over_email_send_rate_limit',
      message: 'Email rate limit exceeded',
    })
    expect(err.userMessage).toContain('Terlalu banyak permintaan')
  })

  it('jaringan gagal → pesan koneksi dari pemetaan pusat §6.7', () => {
    const err = mapAuthError({ message: 'TypeError: Failed to fetch' })
    expect(err.code).toBe('network')
    expect(err.userMessage).toBe('Koneksi bermasalah. Periksa internet lalu coba lagi.')
  })

  it('error tak dikenal → pesan umum, tanpa detail mentah', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const err = mapAuthError({ message: 'something odd happened' })

    expect(err.code).toBe('unknown')
    expect(err.userMessage).toBe('Terjadi kesalahan. Coba lagi.')
    expect(err.userMessage).not.toContain('something odd')
    spy.mockRestore()
  })
})

describe('signIn §8.3', () => {
  it('berhasil tanpa error', async () => {
    auth.signInWithPassword.mockResolvedValue({ data: { session: null }, error: null })

    await expect(signIn('a@b.com', 'password123')).resolves.toBeUndefined()
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'a@b.com', password: 'password123' })
  })

  it('kredensial salah → melempar AppError ramah tanpa membocorkan email', async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: { session: null },
      error: { code: 'invalid_credentials', message: 'Invalid login credentials' },
    })

    const gagal = signIn('akun-a@contoh.com', 'password123')
    const err = await gagal.then(
      () => null,
      (e: unknown) => e as AppError,
    )

    expect(err).toBeInstanceOf(AppError)
    expect(err).toMatchObject({
      code: 'auth',
      userMessage: 'Email atau password tidak cocok. Periksa lalu coba lagi.',
    })
    expect(err?.userMessage).not.toContain('akun-a@contoh.com')
  })
})

describe('signUp §8.3', () => {
  it('mengirim emailRedirectTo ke base URL aplikasi, bukan #/login', async () => {
    auth.signUp.mockResolvedValue({
      data: { session: { access_token: 'x' }, user: { id: 'u1' } },
      error: null,
    })

    await signUp('baru@contoh.com', 'password123')

    const dipanggil = auth.signUp.mock.calls[0][0]
    expect(dipanggil.email).toBe('baru@contoh.com')
    expect(dipanggil.options.emailRedirectTo).toBe(getAppBaseUrl())
    expect(dipanggil.options.emailRedirectTo).not.toContain('#')
  })

  it('confirmation aktif (tanpa session) → needsEmailVerification true', async () => {
    auth.signUp.mockResolvedValue({
      data: { session: null, user: { id: 'u2' } },
      error: null,
    })

    await expect(signUp('baru@contoh.com', 'password123')).resolves.toEqual({
      needsEmailVerification: true,
    })
  })

  it('confirmation nonaktif (langsung ada session) → needsEmailVerification false', async () => {
    auth.signUp.mockResolvedValue({
      data: { session: { access_token: 'x' }, user: { id: 'u3' } },
      error: null,
    })

    await expect(signUp('baru@contoh.com', 'password123')).resolves.toEqual({
      needsEmailVerification: false,
    })
  })

  it('error Supabase → dilempar sebagai AppError', async () => {
    auth.signUp.mockResolvedValue({
      data: { session: null, user: null },
      error: { code: 'weak_password', message: 'Password should be at least 8' },
    })

    await expect(signUp('baru@contoh.com', 'abc')).rejects.toMatchObject({
      code: 'validation',
      userMessage: 'Password minimal 8 karakter.',
    })
  })

  it('pesan notice memakai teks spesifikasi', () => {
    expect(EMAIL_VERIFICATION_NOTICE).toBe('Cek email untuk verifikasi')
  })
})

describe('signOut §8.3 — bersihkan state auth dan draft', () => {
  it('mengambil user.id lebih dulu, signOut, lalu clearDraftsForUser', async () => {
    auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-a' } } },
      error: null,
    })
    auth.signOut.mockResolvedValue({ error: null })

    await signOut()

    // Urutan §8.3: user.id diambil sebelum signOut menghapus session.
    expect(auth.getSession.mock.invocationCallOrder[0]).toBeLessThan(
      auth.signOut.mock.invocationCallOrder[0],
    )
    expect(auth.signOut).toHaveBeenCalledTimes(1)
    expect(clearDraftsForUser).toHaveBeenCalledWith('user-a')
  })

  it('signOut gagal → error dilempar dan draft TIDAK dihapus', async () => {
    auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-a' } } },
      error: null,
    })
    auth.signOut.mockResolvedValue({ error: { code: 'api_error', message: 'boom' } })

    await expect(signOut()).rejects.toBeInstanceOf(AppError)
    expect(clearDraftsForUser).not.toHaveBeenCalled()
  })

  it('tanpa session → signOut tetap dipanggil, tidak ada draft yang dihapus', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
    auth.signOut.mockResolvedValue({ error: null })

    await signOut()

    expect(auth.signOut).toHaveBeenCalledTimes(1)
    expect(clearDraftsForUser).not.toHaveBeenCalled()
  })
})
