// ============================================================
// EVOLTRA — uji Progress API (revisi T4-12 #7, UI_UX_SPEC §6.8)
//
// `getPerformedExerciseIds` diuji dengan client tiruan inline:
// - kontrak query: `from('workout_exercises').select('exercise_id')`
//   TANPA filter client (RLS §6.2 — pola getExerciseEntries);
// - kemunculan ganda → satu ID (Set);
// - error → AppError §6.7 (bukan error mentah).
// ============================================================

import { describe, expect, it } from 'vitest'
import { AppError } from '@/lib/errors'
import { getPerformedExerciseIds } from './api'

/** Tiruan minimal: `from().select()` → thenable `{data, error}`. */
function klien(data: unknown, error: unknown = null) {
  const catat = { from: '', select: '' as string }
  const client = {
    catat,
    from: (tabel: string) => {
      catat.from = tabel
      return {
        select: (kolom: string) => {
          catat.select = kolom
          return Promise.resolve({ data, error })
        },
      }
    },
  }
  return client as unknown as NonNullable<Parameters<typeof getPerformedExerciseIds>[0]> & {
    catat: typeof catat
  }
}

describe('getPerformedExerciseIds (revisi T4-12 #7)', () => {
  it('query polos workout_exercises + select exercise_id — tanpa filter client (RLS §6.2)', async () => {
    const k = klien([])

    await getPerformedExerciseIds(k)

    expect(k.catat.from).toBe('workout_exercises')
    expect(k.catat.select).toBe('exercise_id')
    // Tidak ada `.eq` sama sekali — tidak ada filter user_id/client.
  })

  it('kemunculan ganda → satu ID (Set)', async () => {
    const k = klien([
      { exercise_id: 'e-a' },
      { exercise_id: 'e-b' },
      { exercise_id: 'e-a' }, // sesi kedua exercise sama
    ])

    const hasil = await getPerformedExerciseIds(k)

    expect(hasil).toBeInstanceOf(Set)
    expect([...hasil].sort()).toEqual(['e-a', 'e-b'])
  })

  it('tanpa baris → Set kosong (bukan error)', async () => {
    await expect(getPerformedExerciseIds(klien([]))).resolves.toEqual(new Set())
  })

  it('error query → AppError §6.7 (bukan error mentah)', async () => {
    const k = klien(null, { message: 'TypeError: Failed to fetch' })

    const galat = await getPerformedExerciseIds(k).catch((e: unknown) => e)

    expect(galat).toBeInstanceOf(AppError)
    expect((galat as AppError).userMessage).not.toMatch(/select|exercise_id|PostgREST/i)
  })
})
