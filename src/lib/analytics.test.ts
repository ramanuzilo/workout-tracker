// ============================================================
// EVOLTRA — uji `track()` analytics (TECH_SPEC.md §11.2,
// backlog T4-08)
//
// Client Supabase di-mock penuh: unit ini menguji kontrak
// fire-and-forget `track` —
// - tanpa session → skip tanpa insert (auth.uid() belum ada);
// - dengan session → insert `user_id`/`event`/`props` (default {});
// - kegagalan insert HANYA `console.error` — tidak melempar,
//   tidak menggagalkan pemanggil (PRD §9.3).
// ============================================================

import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  getSession: vi.fn(),
  insert: vi.fn(),
  from: vi.fn(),
}))

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: { getSession: h.getSession },
    from: h.from,
  },
}))

import { track } from './analytics'

const SESI = { user: { id: 'user-123' } }

beforeEach(() => {
  vi.clearAllMocks()
  h.from.mockReturnValue({ insert: h.insert })
  h.insert.mockResolvedValue({ error: null })
})

describe('track — TECH_SPEC §11.2 (T4-08)', () => {
  it('tanpa session → skip, tanpa insert', async () => {
    h.getSession.mockResolvedValue({ data: { session: null } })

    await track('progress_viewed')

    expect(h.getSession).toHaveBeenCalledTimes(1)
    expect(h.from).not.toHaveBeenCalled()
    expect(h.insert).not.toHaveBeenCalled()
  })

  it('session aktif → insert user_id + event + props default {}', async () => {
    h.getSession.mockResolvedValue({ data: { session: SESI } })

    await track('sign_up')

    expect(h.from).toHaveBeenCalledWith('analytics_events')
    expect(h.insert).toHaveBeenCalledWith({
      user_id: 'user-123',
      event: 'sign_up',
      props: {},
    })
  })

  it('props ikut tersimpan saat diberikan', async () => {
    h.getSession.mockResolvedValue({ data: { session: SESI } })

    await track('workout_saved', { exerciseCount: 2, setCount: 5, isEdit: false })

    expect(h.insert).toHaveBeenCalledWith({
      user_id: 'user-123',
      event: 'workout_saved',
      props: { exerciseCount: 2, setCount: 5, isEdit: false },
    })
  })

  it('insert gagal → hanya console.error, TIDAK melempar (PRD §9.3)', async () => {
    h.getSession.mockResolvedValue({ data: { session: SESI } })
    const galat = { code: '42501', message: 'new row violates RLS' }
    h.insert.mockResolvedValue({ error: galat })
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})

    await expect(track('set_logged', { trackingType: 'weighted' })).resolves.toBeUndefined()

    expect(err).toHaveBeenCalledWith('[analytics]', galat)
    err.mockRestore()
  })

  it('getSession gagal/reject → tidak melempar ke pemanggil', async () => {
    h.getSession.mockRejectedValue(new Error('jaringan putus'))

    await expect(track('exercise_deleted')).resolves.toBeUndefined()
    expect(h.insert).not.toHaveBeenCalled()
  })

  it('hanya memanggil insert tepat satu kali per track (fire-and-forget aman)', async () => {
    h.getSession.mockResolvedValue({ data: { session: SESI } })

    void track('exercise_added', { category: 'calisthenics' })
    await Promise.resolve()
    await Promise.resolve()

    expect(h.insert).toHaveBeenCalledTimes(1)
  })
})
