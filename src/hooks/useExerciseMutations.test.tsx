// ============================================================
// EVOLTRA — uji hook useExerciseMutations (TECH_SPEC.md §8.4,
// backlog T2-04)
//
// API di-mock: hook ini hanya diuji orkestrasi state — loading per
// aksi, penyimpanan error + rethrow, invalidasi daftar HANYA saat
// sukses, dan resetError. Perilaku query API diuji di
// `features/exercises/api.test.ts`; RLS/integrasi di
// `test/security/exercise-crud.security.test.ts`.
// ============================================================

import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import type { Exercise, ExerciseInput } from '@/types/domain'

const h = vi.hoisted(() => ({
  createExercise: vi.fn(),
  updateExercise: vi.fn(),
  deleteExercise: vi.fn(),
  listExercises: vi.fn(),
  /** `track` analytics (T4-08). */
  track: vi.fn(),
}))

vi.mock('@/features/exercises/api', () => ({
  createExercise: h.createExercise,
  updateExercise: h.updateExercise,
  deleteExercise: h.deleteExercise,
  listExercises: h.listExercises,
}))

vi.mock('@/lib/analytics', () => ({ track: h.track }))

import { jumlahPendengarExerciseList, subscribeExerciseList } from '@/features/exercises/invalidation'
import { useExerciseMutations } from './useExerciseMutations'
import { useExercises } from './useExercises'

const INPUT: ExerciseInput = {
  name: 'Cable Fly',
  category: 'weight_training',
  trackingType: 'weighted',
}

const BARU: Exercise = {
  id: 'c1',
  name: 'Cable Fly',
  category: 'weight_training',
  trackingType: 'weighted',
  isCustom: true,
}

const GALAT = new AppError('validation', 'Nama exercise sudah ada. Gunakan nama lain.')

/** Promise yang diselesaikan tes secara manual — untuk menguji loading. */
function tertunda<T>(): {
  janji: Promise<T>
  selesaikan: (v: T) => void
} {
  let selesaikan!: (v: T) => void
  const janji = new Promise<T>((res) => {
    selesaikan = res
  })
  return { janji, selesaikan }
}

beforeEach(() => {
  vi.clearAllMocks()
  h.createExercise.mockResolvedValue(BARU)
  h.updateExercise.mockResolvedValue(BARU)
  h.deleteExercise.mockResolvedValue(undefined)
  h.listExercises.mockResolvedValue([])
  h.track.mockResolvedValue(undefined)
})

describe('useExerciseMutations — loading per aksi §8.4', () => {
  it('saat create berjalan, creating=true dan updating/deleting tetap false', async () => {
    const { janji, selesaikan } = tertunda<Exercise>()
    h.createExercise.mockReturnValue(janji)

    const { result } = renderHook(() => useExerciseMutations())

    act(() => {
      void result.current.createExercise(INPUT)
    })

    expect(result.current.creating).toBe(true)
    expect(result.current.updating).toBe(false)
    expect(result.current.deleting).toBe(false)

    await act(async () => {
      selesaikan(BARU)
      await janji
    })

    await waitFor(() => expect(result.current.creating).toBe(false))
  })

  it('loading per aksi saling independen (delete tidak menyalakan creating)', async () => {
    const { janji, selesaikan } = tertunda<void>()
    h.deleteExercise.mockReturnValue(janji)

    const { result } = renderHook(() => useExerciseMutations())

    act(() => {
      void result.current.deleteExercise('c1')
    })

    expect(result.current.deleting).toBe(true)
    expect(result.current.creating).toBe(false)
    expect(result.current.updating).toBe(false)

    await act(async () => {
      selesaikan(undefined)
      await janji
    })

    await waitFor(() => expect(result.current.deleting).toBe(false))
  })
})

describe('useExerciseMutations — invalidasi daftar (T2-04)', () => {
  it('create sukses → daftar di-invalidate (pendengar dipanggil)', async () => {
    const { result } = renderHook(() => useExerciseMutations())
    const pendengar = vi.fn()
    const berhenti = subscribeExerciseList(pendengar)

    await act(async () => {
      await result.current.createExercise(INPUT)
    })

    expect(pendengar).toHaveBeenCalledTimes(1)
    berhenti()
  })

  it('update sukses dan delete sukses → invalidate masing-masing sekali', async () => {
    const { result } = renderHook(() => useExerciseMutations())
    const pendengar = vi.fn()
    const berhenti = subscribeExerciseList(pendengar)

    await act(async () => {
      await result.current.updateExercise('c1', INPUT)
      await result.current.deleteExercise('c1')
    })

    expect(pendengar).toHaveBeenCalledTimes(2)
    berhenti()
  })

  it('mutasi GAGAL → daftar TIDAK di-invalidate (data tidak berubah)', async () => {
    h.createExercise.mockRejectedValue(GALAT)

    const { result } = renderHook(() => useExerciseMutations())
    const pendengar = vi.fn()
    const berhenti = subscribeExerciseList(pendengar)

    await act(async () => {
      await result.current.createExercise(INPUT).catch(() => undefined)
    })

    expect(pendengar).not.toHaveBeenCalled()
    berhenti()
  })

  it('useExercises berlangganan saat mount dan berhenti saat unmount (tanpa listener bocor)', async () => {
    const awal = jumlahPendengarExerciseList()
    const { unmount } = renderHook(() => useExercises())

    await waitFor(() => expect(jumlahPendengarExerciseList()).toBe(awal + 1))

    unmount()
    expect(jumlahPendengarExerciseList()).toBe(awal)
  })
})

describe('useExerciseMutations — error & resetError §6.7', () => {
  it('gagal → error tersimpan DAN promise tetap reject (caller bisa tampilkan inline)', async () => {
    h.createExercise.mockRejectedValue(GALAT)

    const { result } = renderHook(() => useExerciseMutations())

    let ditolak: unknown = null
    await act(async () => {
      await result.current.createExercise(INPUT).catch((e: unknown) => (ditolak = e))
    })

    expect(ditolak).toBe(GALAT)
    expect(result.current.error).toBe(GALAT)
    expect(result.current.creating).toBe(false)
  })

  it('percobaan baru yang sukses membersihkan error lama', async () => {
    h.createExercise.mockRejectedValueOnce(GALAT).mockResolvedValueOnce(BARU)

    const { result } = renderHook(() => useExerciseMutations())

    await act(async () => {
      await result.current.createExercise(INPUT).catch(() => undefined)
    })
    expect(result.current.error).toBe(GALAT)

    await act(async () => {
      await result.current.createExercise(INPUT)
    })
    expect(result.current.error).toBeNull()
  })

  it('resetError membersihkan banner tanpa menunggu percobaan berikut', async () => {
    h.deleteExercise.mockRejectedValue(GALAT)

    const { result } = renderHook(() => useExerciseMutations())

    await act(async () => {
      await result.current.deleteExercise('c1').catch(() => undefined)
    })
    expect(result.current.error).toBe(GALAT)

    act(() => result.current.resetError())
    expect(result.current.error).toBeNull()
  })
})

// ============================================================
// Analytics (T4-08, TECH_SPEC §11.2): event dicatat SETELAH
// mutasi sukses, props minimal tanpa PII (hanya tipe/kategori).
// ============================================================
describe('useExerciseMutations — analytics (T4-08)', () => {
  it('create sukses → exercise_created {category, trackingType}; gagal → tidak terpicu', async () => {
    const { result } = renderHook(() => useExerciseMutations())

    await act(async () => {
      await result.current.createExercise(INPUT)
    })
    expect(h.track).toHaveBeenCalledWith('exercise_created', {
      category: 'weight_training',
      trackingType: 'weighted',
    })

    h.createExercise.mockRejectedValue(GALAT)
    await act(async () => {
      await result.current.createExercise(INPUT).catch(() => undefined)
    })
    // Hanya 1 panggilan — mutasi gagal tidak mencatat event.
    expect(h.track).toHaveBeenCalledTimes(1)
  })

  it('update sukses → exercise_updated {category, trackingType} — tanpa nama (no PII)', async () => {
    const { result } = renderHook(() => useExerciseMutations())

    await act(async () => {
      await result.current.updateExercise('c1', INPUT)
    })

    expect(h.track).toHaveBeenCalledWith('exercise_updated', {
      category: 'weight_training',
      trackingType: 'weighted',
    })
    const props = h.track.mock.calls[0][1] as Record<string, unknown>
    expect(Object.keys(props)).not.toContain('name')
  })

  it('delete sukses → exercise_deleted tanpa props; gagal → tidak terpicu', async () => {
    const { result } = renderHook(() => useExerciseMutations())

    await act(async () => {
      await result.current.deleteExercise('c1')
    })
    expect(h.track).toHaveBeenCalledWith('exercise_deleted')

    h.deleteExercise.mockRejectedValue(GALAT)
    await act(async () => {
      await result.current.deleteExercise('c1').catch(() => undefined)
    })
    expect(h.track).toHaveBeenCalledTimes(1)
  })

  it('track tidak di-await (fire-and-forget) — mutasi tetap selesai walau track tertunda', async () => {
    h.track.mockReturnValue(new Promise(() => {}))
    const { result } = renderHook(() => useExerciseMutations())

    await act(async () => {
      await result.current.createExercise(INPUT)
    })

    expect(result.current.creating).toBe(false)
    expect(result.current.error).toBeNull()
    expect(h.track).toHaveBeenCalledWith('exercise_created', expect.anything())
  })
})
