// ============================================================
// EVOLTRA — uji Workout API (TECH_SPEC.md §6.4, §6.6, §6.7,
// backlog T2-16, T2-17)
//
// Mock client Supabase: tes memeriksa kontrak PANGGILAN (select
// §6.6 / RPC §6.4, bentuk payload, pemetaan error) — bukan jaringan.
// Perilaku DB (RLS, transaksi) diverifikasi terpisah lewat
// `npm run test:security`.
// ============================================================

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import type { SessionDraft } from '@/types/domain'

const h = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
}))

vi.mock('@/lib/supabase', () => ({
  supabase: { rpc: h.rpc, from: h.from },
}))

import {
  deleteWorkoutSession,
  getPreviousSets,
  getWorkoutSession,
  kePayload,
  saveWorkoutSession,
} from './api'

/** Chain `from().select().eq().single()` untuk query getWorkoutSession. */
function builderSelect(hasil: unknown) {
  const b = {
    select: vi.fn(),
    eq: vi.fn(),
    single: vi.fn(),
  }
  b.select.mockReturnThis()
  b.eq.mockReturnThis()
  b.single.mockResolvedValue(hasil)
  h.from.mockReturnValue(b)
  return b
}

const DRAFT: SessionDraft = {
  name: 'Push Day',
  workoutDate: '2026-12-05',
  notes: 'Fokus form',
  exercises: [
    {
      exerciseId: 'ex-bench',
      order: 0,
      sets: [
        { setNumber: 1, reps: 10, weight: 60 },
        { setNumber: 2, reps: 8, weight: 62.5 },
      ],
    },
    {
      exerciseId: 'ex-pushup',
      order: 1,
      sets: [{ setNumber: 1, reps: 15, weight: 0 }], // bodyweight → weight 0 (§7.7)
    },
  ],
}

beforeEach(() => {
  vi.clearAllMocks()
  h.rpc.mockResolvedValue({ data: 'uuid-sesi-1', error: null })
})

describe('kePayload — kontrak RPC §6.4', () => {
  it('mode create: id null + snake_case + urutan array dipertahankan', () => {
    const p = kePayload(DRAFT)

    expect(p.id).toBeNull()
    expect(p.name).toBe('Push Day')
    expect(p.workout_date).toBe('2026-12-05')
    expect(p.notes).toBe('Fokus form')
    expect(p.exercises).toEqual([
      {
        exercise_id: 'ex-bench',
        sets: [
          { reps: 10, weight: 60 },
          { reps: 8, weight: 62.5 },
        ],
      },
      { exercise_id: 'ex-pushup', sets: [{ reps: 15, weight: 0 }] },
    ])
    // `exercise_order` / `set_number` TIDAK dikirim — dihitung server.
    expect(JSON.stringify(p)).not.toContain('exercise_order')
    expect(JSON.stringify(p)).not.toContain('set_number')
  })

  it('mode edit: id sesi ikut dalam payload', () => {
    expect(kePayload({ ...DRAFT, id: 'sesi-9' }).id).toBe('sesi-9')
    expect(kePayload({ ...DRAFT, id: undefined }).id).toBeNull()
  })
})

describe('saveWorkoutSession — §8.7', () => {
  it('memanggil RPC dengan payload §6.4 dan mengembalikan session id', async () => {
    const hasil = await saveWorkoutSession(DRAFT)

    expect(h.rpc).toHaveBeenCalledTimes(1)
    expect(h.rpc).toHaveBeenCalledWith('save_workout_session', {
      p_payload: kePayload(DRAFT),
    })
    expect(hasil).toBe('uuid-sesi-1')
  })

  it('error RPC P0001 (exercise tanpa set / tanpa exercise) → AppError validation', async () => {
    h.rpc.mockResolvedValue({
      data: null,
      error: { code: 'P0001', message: 'workout_requires_exercise' },
    })

    await expect(saveWorkoutSession(DRAFT)).rejects.toMatchObject({
      name: 'AppError',
      code: 'validation',
      userMessage: 'Data workout belum lengkap.',
    })
  })

  it('error RPC P0002 (sesi sudah dihapus di tab lain) → not_found (§8.7#9)', async () => {
    h.rpc.mockResolvedValue({
      data: null,
      error: { code: 'P0002', message: 'session_not_found' },
    })

    await expect(saveWorkoutSession(DRAFT)).rejects.toMatchObject({
      code: 'not_found',
      userMessage: 'Sesi workout tidak ditemukan.',
    })
  })

  it('jaringan gagal → AppError ramah, tanpa pesan mentah', async () => {
    h.rpc.mockRejectedValue(new TypeError('Failed to fetch'))

    const error = await saveWorkoutSession(DRAFT).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(AppError)
    expect((error as AppError).userMessage).not.toContain('Failed to fetch')
  })

  it('exception tak terduga saat membaca hasil → tetap AppError', async () => {
    h.rpc.mockImplementation(() => {
      throw new Error('rpc putus')
    })

    const error = await saveWorkoutSession(DRAFT).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(AppError)
    expect((error as AppError).userMessage).not.toContain('rpc putus')
  })
})

// ------------------------------------------------------------
// T2-17 — getWorkoutSession (§6.6)
// ------------------------------------------------------------

/** Baris nested §6.6 — sengaja TIDAK terurut (sort client di API);
 *  `exercise_order` 1-based seperti constraint DB (§5.3). */
const BARIS = {
  id: 'sesi-1',
  name: 'Push Day',
  workout_date: '2026-12-10',
  notes: null,
  workout_exercises: [
    {
      id: 'we-1',
      exercise_order: 2,
      exercises: {
        id: 'ex-pushup',
        name: 'Push-up',
        category: 'calisthenics',
        tracking_type: 'bodyweight',
        is_custom: false,
      },
      workout_sets: [{ id: 's-4', set_number: 4, reps: 15, weight: 0 }],
    },
    {
      id: 'we-0',
      exercise_order: 1,
      exercises: {
        id: 'ex-bench',
        name: 'Bench Press',
        category: 'weight_training',
        tracking_type: 'weighted',
        is_custom: false,
      },
      workout_sets: [
        { id: 's-3', set_number: 3, reps: 8, weight: 62.5 },
        { id: 's-1', set_number: 1, reps: 10, weight: 60 },
        { id: 's-2', set_number: 2, reps: 5, weight: 70 },
      ],
    },
  ],
}

describe('getWorkoutSession — §6.6', () => {
  it('select nested dua level + filter id + sort CLIENT exercise & set', async () => {
    const b = builderSelect({ data: BARIS, error: null })

    const hasil = await getWorkoutSession('sesi-1')

    expect(h.from).toHaveBeenCalledWith('workout_sessions')
    const select = b.select.mock.calls[0][0] as string
    expect(select).toContain('workout_exercises')
    expect(select).toContain('exercises (id, name, category, tracking_type, is_custom)')
    expect(select).toContain('workout_sets (id, set_number, reps, weight)')
    expect(b.eq).toHaveBeenCalledWith('id', 'sesi-1')
    expect(b.single).toHaveBeenCalledTimes(1)

    // Urut di CLIENT (acceptance T2-17): exercise_order → set_number.
    expect(hasil.exercises.map((e) => e.order)).toEqual([1, 2])
    expect(hasil.exercises.map((e) => e.exerciseId)).toEqual(['ex-bench', 'ex-pushup'])
    expect(hasil.exercises[0].sets.map((s) => s.setNumber)).toEqual([1, 2, 3])
    expect(hasil.exercises[0].sets.map((s) => s.id)).toEqual(['s-1', 's-2', 's-3'])

    // Mapping camelCase (§6.2) + notes null → '' (SessionDraft).
    expect(hasil.id).toBe('sesi-1')
    expect(hasil.workoutDate).toBe('2026-12-10')
    expect(hasil.notes).toBe('')
    expect(hasil.exercises[0].exercise).toEqual({
      id: 'ex-bench',
      name: 'Bench Press',
      category: 'weight_training',
      trackingType: 'weighted',
      isCustom: false,
    })
    expect(hasil.exercises[0].sets[0]).toEqual({
      id: 's-1',
      setNumber: 1,
      reps: 10,
      weight: 60,
    })
  })

  it('relasi kosong (exercise/sets null) → aman, tanpa crash', async () => {
    builderSelect({
      data: {
        ...BARIS,
        workout_exercises: [
          { id: 'we-x', exercise_order: 1, exercises: null, workout_sets: null },
        ],
      },
      error: null,
    })

    const hasil = await getWorkoutSession('sesi-1')

    expect(hasil.exercises).toHaveLength(1)
    expect(hasil.exercises[0].exerciseId).toBe('')
    expect(hasil.exercises[0].exercise).toBeUndefined()
    expect(hasil.exercises[0].sets).toEqual([])
  })

  it('tidak ada baris / RLS menyembunyikan (PGRST116) → not_found, tanpa pesan mentah', async () => {
    builderSelect({
      data: null,
      error: { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' },
    })

    const error = await getWorkoutSession('sesi-orang-lain').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(AppError)
    expect((error as AppError).code).toBe('not_found')
    expect((error as AppError).userMessage).not.toContain('PGRST116')
    expect((error as AppError).userMessage).not.toContain('JSON object')
  })

  it('data & error sama-sama null → not_found defensif', async () => {
    builderSelect({ data: null, error: null })

    await expect(getWorkoutSession('sesi-1')).rejects.toMatchObject({
      name: 'AppError',
      code: 'not_found',
    })
  })

  it('jaringan gagal → AppError network yang ramah', async () => {
    const b = builderSelect(null)
    b.single.mockRejectedValue(new TypeError('Failed to fetch'))

    const error = await getWorkoutSession('sesi-1').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(AppError)
    expect((error as AppError).code).toBe('network')
    expect((error as AppError).userMessage).not.toContain('Failed to fetch')
  })
})

// ------------------------------------------------------------
// T2-19 — deleteWorkoutSession (§6.3: delete().eq('id', id))
// ------------------------------------------------------------

/** Chain `from().delete().eq()` — `eq` menyelesaikan permintaan. */
function builderHapus(hasil: { error: unknown }) {
  const b = {
    delete: vi.fn(),
    eq: vi.fn(),
  }
  b.delete.mockReturnThis()
  b.eq.mockResolvedValue(hasil)
  h.from.mockReturnValue(b)
  return b
}

describe('deleteWorkoutSession — §6.3 (T2-19)', () => {
  it('kontrak: from(workout_sessions).delete().eq(id) → void', async () => {
    const b = builderHapus({ error: null })

    await expect(deleteWorkoutSession('sesi-1')).resolves.toBeUndefined()

    expect(h.from).toHaveBeenCalledWith('workout_sessions')
    expect(b.delete).toHaveBeenCalledTimes(1)
    // Hanya filter id (§6.3) — child dihapus server lewat cascade.
    expect(b.eq).toHaveBeenCalledWith('id', 'sesi-1')
  })

  it('error server → AppError terpetakan, tanpa pesan mentah', async () => {
    builderHapus({ error: { code: '42501', message: 'new row violates row-level security' } })

    const error = await deleteWorkoutSession('sesi-1').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(AppError)
    expect((error as AppError).code).toBe('forbidden')
    expect((error as AppError).userMessage).not.toContain('row-level security')
  })

  it('jaringan gagal → AppError network yang ramah', async () => {
    const b = builderHapus({ error: null })
    b.eq.mockRejectedValue(new TypeError('Failed to fetch'))

    const error = await deleteWorkoutSession('sesi-1').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(AppError)
    expect((error as AppError).code).toBe('network')
    expect((error as AppError).userMessage).not.toContain('Failed to fetch')
  })
})

// ------------------------------------------------------------
// T2-20 — getPreviousSets (§6.3, §6.5 RPC get_previous_sets)
// ------------------------------------------------------------

describe('getPreviousSets — §6.5 (T2-20)', () => {
  beforeEach(() => {
    h.rpc.mockReset()
  })

  it('kontrak: RPC get_previous_sets(p_exercise_id) → PreviousSet[] camelCase', async () => {
    h.rpc.mockResolvedValue({
      data: [
        { session_id: 's-9', workout_date: '2026-12-05', set_number: 1, reps: 10, weight: 60 },
        { session_id: 's-9', workout_date: '2026-12-05', set_number: 2, reps: 8, weight: 62.5 },
      ],
      error: null,
    })

    const hasil = await getPreviousSets('e-bench')

    expect(h.rpc).toHaveBeenCalledTimes(1)
    expect(h.rpc).toHaveBeenCalledWith('get_previous_sets', { p_exercise_id: 'e-bench' })
    // Mapping toPreviousSet (domain) — urutan server (set_number) dipertahankan.
    expect(hasil).toEqual([
      { sessionId: 's-9', workoutDate: '2026-12-05', setNumber: 1, reps: 10, weight: 60 },
      { sessionId: 's-9', workoutDate: '2026-12-05', setNumber: 2, reps: 8, weight: 62.5 },
    ])
  })

  it('tanpa riwayat (data kosong/null) → [] — empty state, bukan error', async () => {
    h.rpc.mockResolvedValue({ data: [], error: null })
    await expect(getPreviousSets('e-baru')).resolves.toEqual([])

    h.rpc.mockResolvedValue({ data: null, error: null })
    await expect(getPreviousSets('e-baru')).resolves.toEqual([])
  })

  it('error server → AppError terpetakan, tanpa pesan mentah', async () => {
    h.rpc.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'permission denied for function get_previous_sets' },
    })

    const error = await getPreviousSets('e-bench').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(AppError)
    expect((error as AppError).code).toBe('forbidden')
    expect((error as AppError).userMessage).not.toContain('permission denied')
  })

  it('jaringan gagal → AppError network yang ramah', async () => {
    h.rpc.mockRejectedValue(new TypeError('Failed to fetch'))

    const error = await getPreviousSets('e-bench').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(AppError)
    expect((error as AppError).code).toBe('network')
    expect((error as AppError).userMessage).not.toContain('Failed to fetch')
  })
})
