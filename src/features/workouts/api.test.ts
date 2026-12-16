// ============================================================
// EVOLTRA — uji Workout API (TECH_SPEC.md §6.4, §6.7, backlog
// T2-16)
//
// Mock client Supabase: tes memeriksa kontrak PANGGILAN RPC
// (nama fungsi, bentuk payload §6.4) dan pemetaan error — bukan
// jaringan. Perilaku DB (RLS, transaksi) diverifikasi terpisah
// lewat `npm run test:security`.
// ============================================================

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import type { SessionDraft } from '@/types/domain'

const h = vi.hoisted(() => ({
  rpc: vi.fn(),
}))

vi.mock('@/lib/supabase', () => ({
  supabase: { rpc: h.rpc },
}))

import { kePayload, saveWorkoutSession } from './api'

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
