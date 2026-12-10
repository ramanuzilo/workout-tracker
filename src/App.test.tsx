// ============================================================
// EVOLTRA — uji route map App (TECH_SPEC.md §8.1)
//
// App memakai HashRouter, jadi setiap tes menyetel `window.location.hash`
// SEBELUM render — perilaku yang sama dengan membuka/refresh URL hash.
// `@/lib/supabase` dimock agar AuthProvider nyata dapat mengontrol
// session/loading tanpa jaringan.
// ============================================================

import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  listeners: [] as Array<(event: string, session: unknown) => void>,
  unsubscribe: vi.fn(),
  getSession: vi.fn<() => Promise<{ data: { session: unknown } }>>(),
}))

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: h.getSession,
      onAuthStateChange: vi.fn(
        (cb: (event: string, session: unknown) => void) => {
          h.listeners.push(cb)
          return { data: { subscription: { unsubscribe: h.unsubscribe } } }
        },
      ),
    },
  },
}))

import App from './App'

const SESI = { access_token: 'token-uji', user: { id: 'u1', email: 'budi@contoh.com' } }

/** Buka aplikasi pada route hash tertentu (meniru buka/refresh URL). */
function buka(hash: string) {
  window.location.hash = hash
  return render(<App />)
}

const adaShell = () => document.querySelector('[data-testid="app-shell"]') !== null

beforeEach(() => {
  vi.clearAllMocks()
  h.listeners.length = 0
  h.getSession.mockResolvedValue({ data: { session: null } })
  window.location.hash = '#/'
})

describe('App — route privat tanpa session (§8.1/§8.3)', () => {
  it.each(['#/', '#/history', '#/progress', '#/exercises', '#/profile', '#/workout/new'])(
    'route %s → diarahkan ke /login',
    async (hash) => {
      buka(hash)

      expect(await screen.findByRole('heading', { level: 1, name: 'EVOLTRA' })).toBeTruthy()
      expect(window.location.hash).toBe('#/login')
    },
  )

  it('redirect ke /login memakai replace (state.from diamankan untuk kembali)', async () => {
    buka('#/history')

    await screen.findByRole('heading', { level: 1, name: 'EVOLTRA' })
    // AuthPage membaca location.state.from untuk kembali setelah login.
    expect(window.location.hash).toBe('#/login')
  })
})

describe('App — route dengan session', () => {
  it('session ada → halaman privat tampil, bukan login', async () => {
    h.getSession.mockResolvedValue({ data: { session: SESI } })

    buka('#/history')

    expect(await screen.findByRole('heading', { level: 1, name: 'History' })).toBeTruthy()
    // Halaman Auth memakai h1 EVOLTRA; wordmark di TopNav adalah link,
    // jadi heading EVOLTRA hanya boleh muncul di /login.
    expect(screen.queryByRole('heading', { level: 1, name: 'EVOLTRA' })).toBeNull()
    expect(window.location.hash).toBe('#/history')
  })

  it.each([
    ['#/', 'Dashboard'],
    ['#/history', 'History'],
    ['#/progress', 'Progress'],
    ['#/profile', 'Profile'],
    ['#/exercises', 'Exercise Library'],
    ['#/workout/sesi-1', 'Detail Workout'],
  ])('route %s dapat dibuka → "%s" + AppLayout', async (hash, judul) => {
    h.getSession.mockResolvedValue({ data: { session: SESI } })

    buka(hash)

    expect(await screen.findByRole('heading', { level: 1, name: judul })).toBeTruthy()
    expect(adaShell()).toBe(true)
  })

  it('tagline Auth TIDAK tampil di halaman operasional', async () => {
    h.getSession.mockResolvedValue({ data: { session: SESI } })

    buka('#/')

    await screen.findByRole('heading', { level: 1, name: 'Dashboard' })
    expect(screen.queryByText('Evolution Through Action')).toBeNull()
  })

  it('sudah login membuka /login → redirect ke Dashboard (§8.1)', async () => {
    h.getSession.mockResolvedValue({ data: { session: SESI } })

    buka('#/login')

    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeTruthy()
    expect(window.location.hash).toBe('#/')
  })
})

describe('App — loading sesi (anti flash-redirect §8.3)', () => {
  it('loading → skeleton, route tetap; sesi siap → halaman tampil', async () => {
    let selesai: (v: { data: { session: unknown } }) => void = () => {}
    h.getSession.mockReturnValue(
      new Promise((res) => {
        selesai = res
      }),
    )

    buka('#/history')

    // Lebih dari delay skeleton (300 ms) tanpa hasil pemeriksaan sesi.
    await new Promise((r) => setTimeout(r, 350))

    // Tidak ada redirect kilat ke /login dan tidak ada halaman tujuan.
    expect(window.location.hash).toBe('#/history')
    expect(screen.queryByText('EVOLTRA')).toBeNull()
    expect(screen.queryByRole('heading', { name: 'History' })).toBeNull()
    // Skeleton tampil (aria-hidden, mengikuti bentuk konten §11.3).
    expect(document.querySelector('.animate-pulse')).toBeTruthy()

    await act(async () => {
      selesai({ data: { session: SESI } })
    })

    expect(await screen.findByRole('heading', { level: 1, name: 'History' })).toBeTruthy()
  })
})

describe('App — editor mode fokus D3/D8 (di luar AppLayout)', () => {
  it('#/workout/new → "Workout Baru" tanpa AppLayout', async () => {
    h.getSession.mockResolvedValue({ data: { session: SESI } })

    buka('#/workout/new')

    expect(await screen.findByRole('heading', { level: 1, name: 'Workout Baru' })).toBeTruthy()
    expect(adaShell()).toBe(false)
  })

  it('#/workout/:id/edit → "Edit Workout" tanpa AppLayout', async () => {
    h.getSession.mockResolvedValue({ data: { session: SESI } })

    buka('#/workout/sesi-1/edit')

    expect(await screen.findByRole('heading', { level: 1, name: 'Edit Workout' })).toBeTruthy()
    expect(adaShell()).toBe(false)
  })

  it('#/workout → redirect ke /workout/new', async () => {
    h.getSession.mockResolvedValue({ data: { session: SESI } })

    buka('#/workout')

    expect(await screen.findByRole('heading', { level: 1, name: 'Workout Baru' })).toBeTruthy()
    expect(window.location.hash).toBe('#/workout/new')
    expect(adaShell()).toBe(false)
  })
})

describe('App — NotFound (route *, UI_UX §6.10)', () => {
  it('tanpa session: NotFound tampil tanpa AppLayout, tidak crash', async () => {
    buka('#/halaman-yang-tidak-ada')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Halaman tidak ditemukan' }),
    ).toBeTruthy()
    expect(adaShell()).toBe(false)
    // Tanpa detail teknis/URL (§6.10).
    expect(screen.queryByText(/halaman-yang-tidak-ada/)).toBeNull()
  })

  it('dengan session: NotFound tampil di dalam AppLayout (§6.10)', async () => {
    h.getSession.mockResolvedValue({ data: { session: SESI } })

    buka('#/halaman-yang-tidak-ada')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Halaman tidak ditemukan' }),
    ).toBeTruthy()
    expect(adaShell()).toBe(true)
  })

  it('CTA "Ke Dashboard" tanpa session → terpantul ke /login', async () => {
    const user = userEvent.setup()
    buka('#/halaman-yang-tidak-ada')

    await user.click(await screen.findByRole('button', { name: 'Ke Dashboard' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'EVOLTRA' })).toBeTruthy()
    expect(window.location.hash).toBe('#/login')
  })

  it('CTA "Ke Dashboard" dengan session → Dashboard', async () => {
    const user = userEvent.setup()
    h.getSession.mockResolvedValue({ data: { session: SESI } })
    buka('#/halaman-yang-tidak-ada')

    await user.click(await screen.findByRole('button', { name: 'Ke Dashboard' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeTruthy()
    expect(window.location.hash).toBe('#/')
  })
})

describe('App — refresh pada route hash tidak menghasilkan 404', () => {
  it.each(['#/workout/new', '#/history', '#/progress', '#/exercises', '#/profile'])(
    'muat ulang langsung di %s → halaman yang benar',
    async (hash) => {
      h.getSession.mockResolvedValue({ data: { session: SESI } })

      buka(hash)

      const halaman = await screen.findByRole('heading', { level: 1 })
      expect(halaman).toBeTruthy()
      expect(screen.queryByRole('heading', { name: 'Halaman tidak ditemukan' })).toBeNull()
    },
  )
})

describe('App — navigasi shell (T1-17, §3.3/§8.2)', () => {
  const adaTop = () => document.querySelector('[data-testid="top-nav"]') !== null
  const adaBottom = () => document.querySelector('[data-testid="bottom-nav"]') !== null

  it.each(['#/', '#/history', '#/progress', '#/profile', '#/exercises', '#/workout/sesi-1'])(
    'route shell %s → TopNav + BottomNav tampil',
    async (hash) => {
      h.getSession.mockResolvedValue({ data: { session: SESI } })

      buka(hash)

      await screen.findByRole('heading', { level: 1 })
      expect(adaTop()).toBe(true)
      expect(adaBottom()).toBe(true)
    },
  )

  it('editor mode fokus → TANPA nav (D3)', async () => {
    h.getSession.mockResolvedValue({ data: { session: SESI } })

    buka('#/workout/new')

    await screen.findByRole('heading', { level: 1, name: 'Workout Baru' })
    expect(adaTop()).toBe(false)
    expect(adaBottom()).toBe(false)
  })

  it('halaman Auth → TANPA nav (§3.3)', async () => {
    buka('#/login')

    await screen.findByRole('heading', { level: 1, name: 'EVOLTRA' })
    expect(adaTop()).toBe(false)
    expect(adaBottom()).toBe(false)
  })

  it('NotFound dengan session → memakai AppShell + nav (§6.10)', async () => {
    h.getSession.mockResolvedValue({ data: { session: SESI } })

    buka('#/halaman-yang-tidak-ada')

    await screen.findByRole('heading', { level: 1, name: 'Halaman tidak ditemukan' })
    expect(adaTop()).toBe(true)
    expect(adaBottom()).toBe(true)
  })

  it('NotFound tanpa session → TANPA nav (§6.10)', async () => {
    buka('#/halaman-yang-tidak-ada')

    await screen.findByRole('heading', { level: 1, name: 'Halaman tidak ditemukan' })
    expect(adaTop()).toBe(false)
    expect(adaBottom()).toBe(false)
  })
})
