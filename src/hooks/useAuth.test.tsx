import { act, render, renderHook, waitFor } from '@testing-library/react'
import type { Session } from '@supabase/supabase-js'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Listener onAuthStateChange ditangkap agar tes dapat memicu event
// SIGNED_IN/SIGNED_OUT seperti perilaku client Supabase sungguhan.
const h = vi.hoisted(() => ({
  listeners: [] as Array<(event: string, session: unknown) => void>,
  unsubscribe: vi.fn(),
}))

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
      onAuthStateChange: vi.fn(
        (cb: (event: string, session: unknown) => void) => {
          h.listeners.push(cb)
          return { data: { subscription: { unsubscribe: h.unsubscribe } } }
        },
      ),
    },
  },
}))

// API auth dimock terpisah: hook ini hanya mengatur state & orkestrasi.
vi.mock('@/features/auth/api', () => ({
  EMAIL_VERIFICATION_NOTICE: 'Cek email untuk verifikasi',
  signIn: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
}))

import { supabase } from '@/lib/supabase'
import {
  signIn as apiSignIn,
  signOut as apiSignOut,
  signUp as apiSignUp,
} from '@/features/auth/api'
import { AuthProvider, useAuth } from './useAuth'

const auth = supabase.auth as unknown as {
  getSession: ReturnType<typeof vi.fn>
  onAuthStateChange: ReturnType<typeof vi.fn>
}

// Alias bertipe mock: modul yang dimock tetap bertipe fungsi asli.
const mSignIn = apiSignIn as unknown as ReturnType<typeof vi.fn>
const mSignUp = apiSignUp as unknown as ReturnType<typeof vi.fn>
const mSignOut = apiSignOut as unknown as ReturnType<typeof vi.fn>

const sesiA = { access_token: 'token-a', user: { id: 'user-a' } } as unknown as Session

const wrapper = ({ children }: { children: ReactNode }) => (
  <AuthProvider>{children}</AuthProvider>
)

beforeEach(() => {
  vi.clearAllMocks()
  h.listeners.length = 0
  h.unsubscribe.mockClear()
  auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
})

describe('AuthProvider — mount §8.3', () => {
  it('loading true saat memeriksa sesi, lalu false', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper })

    expect(result.current.loading).toBe(true)

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.session).toBeNull()
  })

  it('session dari storage lokal dipulihkan (dasar "sesi bertahan setelah refresh")', async () => {
    auth.getSession.mockResolvedValue({ data: { session: sesiA }, error: null })

    const { result } = renderHook(() => useAuth(), { wrapper })

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.session).toEqual(sesiA)
  })

  it('getSession gagal → loading tetap berakhir, aplikasi tidak terkunci', async () => {
    auth.getSession.mockRejectedValue(new Error('storage rusak'))
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const { result } = renderHook(() => useAuth(), { wrapper })

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.session).toBeNull()
    spy.mockRestore()
  })

  it('berlangganan onAuthStateChange dan berhenti saat unmount', async () => {
    const { unmount } = renderHook(() => useAuth(), { wrapper })

    await waitFor(() => expect(auth.onAuthStateChange).toHaveBeenCalledTimes(1))
    expect(h.listeners).toHaveLength(1)

    unmount()
    expect(h.unsubscribe).toHaveBeenCalledTimes(1)
  })

  it('event SIGNED_IN memperbarui session', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))

    act(() => {
      h.listeners[0]('SIGNED_IN', sesiA)
    })

    await waitFor(() => expect(result.current.session).toEqual(sesiA))
    expect(result.current.loading).toBe(false)
  })

  it('event SIGNED_OUT mengosongkan session (logout membersihkan state auth)', async () => {
    auth.getSession.mockResolvedValue({ data: { session: sesiA }, error: null })
    const { result } = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(result.current.session).toEqual(sesiA))

    act(() => {
      h.listeners[0]('SIGNED_OUT', null)
    })

    await waitFor(() => expect(result.current.session).toBeNull())
  })
})

describe('useAuth — signIn/signUp/signOut', () => {
  it('mengexpos signIn, signUp, dan signOut', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(typeof result.current.signIn).toBe('function')
    expect(typeof result.current.signUp).toBe('function')
    expect(typeof result.current.signOut).toBe('function')
  })

  it('signIn meneruskan email/password ke API', async () => {
    mSignIn.mockResolvedValue(undefined)
    const { result } = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))

    await act(async () => {
      await result.current.signIn('a@contoh.com', 'password123')
    })

    expect(mSignIn).toHaveBeenCalledWith('a@contoh.com', 'password123')
  })

  it('signIn meneruskan error API ke caller (untuk banner halaman Auth)', async () => {
    const { AppError } = await import('@/lib/errors')
    mSignIn.mockRejectedValue(
      new AppError('auth', 'Email atau password tidak cocok. Periksa lalu coba lagi.'),
    )
    const { result } = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))

    await act(async () => {
      await expect(result.current.signIn('a@contoh.com', 'salah')).rejects.toMatchObject({
        code: 'auth',
      })
    })
  })

  it('signUp dengan confirmation aktif menampilkan pesan cek email', async () => {
    mSignUp.mockResolvedValue({ needsEmailVerification: true })
    const { result } = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.verificationNotice).toBeNull()
    await act(async () => {
      await result.current.signUp('baru@contoh.com', 'password123')
    })

    expect(result.current.verificationNotice).toBe('Cek email untuk verifikasi')
    expect(mSignUp).toHaveBeenCalledWith('baru@contoh.com', 'password123')
  })

  it('signUp tanpa email confirmation tidak menampilkan pesan verifikasi', async () => {
    mSignUp.mockResolvedValue({ needsEmailVerification: false })
    const { result } = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))

    await act(async () => {
      await result.current.signUp('baru@contoh.com', 'password123')
    })

    expect(result.current.verificationNotice).toBeNull()
  })

  it('pesan verifikasi hilang saat login atau registrasi baru', async () => {
    mSignUp.mockResolvedValue({ needsEmailVerification: true })
    mSignIn.mockResolvedValue(undefined)
    const { result } = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))

    await act(async () => {
      await result.current.signUp('baru@contoh.com', 'password123')
    })
    expect(result.current.verificationNotice).toBe('Cek email untuk verifikasi')

    await act(async () => {
      await result.current.signIn('baru@contoh.com', 'password123')
    })
    expect(result.current.verificationNotice).toBeNull()
  })

  it('event SIGNED_IN/SIGNED_OUT membersihkan pesan verifikasi yang tertinggal', async () => {
    mSignUp.mockResolvedValue({ needsEmailVerification: true })
    const { result } = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))

    await act(async () => {
      await result.current.signUp('baru@contoh.com', 'password123')
    })
    expect(result.current.verificationNotice).toBe('Cek email untuk verifikasi')

    act(() => {
      h.listeners[0]('SIGNED_IN', sesiA)
    })
    await waitFor(() => expect(result.current.verificationNotice).toBeNull())
  })

  it('signOut meneruskan ke API dan membersihkan pesan verifikasi', async () => {
    mSignOut.mockResolvedValue(undefined)
    const { result } = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))

    await act(async () => {
      await result.current.signOut()
    })

    expect(mSignOut).toHaveBeenCalledTimes(1)
    expect(result.current.verificationNotice).toBeNull()
  })
})

describe('useAuth — kontrak', () => {
  it('melempar pesan jelas bila dipakai tanpa AuthProvider', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => renderHook(() => useAuth())).toThrow('useAuth harus dipakai di dalam <AuthProvider>.')
    spy.mockRestore()
  })

  it('AuthProvider membungkus children', () => {
    const { getByText } = render(
      <AuthProvider>
        <p>di dalam provider</p>
      </AuthProvider>,
    )
    expect(getByText('di dalam provider')).toBeTruthy()
  })
})
