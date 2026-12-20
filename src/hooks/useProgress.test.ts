// ============================================================
// EVOLTRA — uji hook useProgress (TECH_SPEC.md §8.4 tabel hook,
// §7.2, backlog T3-06)
//
// Kontrak: `useProgress(exerciseId)` = `getExerciseEntries` +
// `buildProgressPoints` → `AsyncState<ProgressPoint[]>`;
// - `exerciseId = null` → SKIP (tanpa permintaan, `data = null`,
//   `loading = false`);
// - titik selalu milik exercise AKTIF — hasil exercise lama tidak
//   pernah disajikan sebagai titik exercise baru (guard stale);
// - titik tanpa external load tetap `topWeight = null` (gap §7.1);
// - error → AppError + `refetch` mencoba lagi; pada exercise yang
//   sama, data yang sudah tampil tetap dipertahankan (§11.8).
// ============================================================

import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExerciseEntry } from '@/features/progress/api'
import { AppError } from '@/lib/errors'

const h = vi.hoisted(() => ({
  getExerciseEntries: vi.fn(),
}))

vi.mock('@/features/progress/api', () => ({
  getExerciseEntries: h.getExerciseEntries,
}))

import { useProgress } from './useProgress'

/** Exercise A: 2 entri / 2 tanggal (satu hari campur beban & bodyweight). */
const entriA: ExerciseEntry[] = [
  {
    date: '2026-12-05',
    sets: [
      { setNumber: 1, weight: 100, reps: 5 },
      { setNumber: 2, weight: 0, reps: 10 },
    ],
  },
  { date: '2026-12-12', sets: [{ setNumber: 1, weight: 102.5, reps: 3 }] },
]

/** Exercise B: bodyweight murni → topWeight null. */
const entriB: ExerciseEntry[] = [
  { date: '2026-11-30', sets: [{ setNumber: 1, weight: 0, reps: 20 }] },
]

beforeEach(() => {
  vi.clearAllMocks()
  h.getExerciseEntries.mockResolvedValue(entriA)
})

describe('useProgress — komposisi §7.2 (T3-06)', () => {
  it('exerciseId null → skip: tanpa permintaan, data null, bukan loading', async () => {
    const { result } = renderHook(() => useProgress(null))

    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(h.getExerciseEntries).not.toHaveBeenCalled()
    expect(result.current.data).toBeNull()
    expect(result.current.error).toBeNull()
  })

  it('memanggil getExerciseEntries(id) lalu buildProgressPoints → titik terurut naik', async () => {
    const { result } = renderHook(() => useProgress('ex-a'))

    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(h.getExerciseEntries).toHaveBeenCalledWith('ex-a')
    expect(result.current.error).toBeNull()
    expect(result.current.data).toEqual([
      { date: '2026-12-05', topWeight: 100, totalReps: 15 }, // 5 + 10
      { date: '2026-12-12', topWeight: 102.5, totalReps: 3 },
    ])
  })

  it('exercise bodyweight → topWeight null (gap), bukan 0; reps tetap', async () => {
    h.getExerciseEntries.mockResolvedValue(entriB)

    const { result } = renderHook(() => useProgress('ex-b'))

    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.data).toEqual([
      { date: '2026-11-30', topWeight: null, totalReps: 20 },
    ])
  })

  it('tanpa riwayat → [] (empty state halaman), bukan error', async () => {
    h.getExerciseEntries.mockResolvedValue([])

    const { result } = renderHook(() => useProgress('ex-a'))

    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.data).toEqual([])
    expect(result.current.error).toBeNull()
  })
})

describe('useProgress — guard stale antar exercise (T3-06)', () => {
  it('ganti exercise → titik lama disembunyikan sampai titik baru tiba', async () => {
    h.getExerciseEntries.mockResolvedValueOnce(entriA)
    let lepas!: (v: ExerciseEntry[]) => void
    h.getExerciseEntries.mockImplementationOnce(
      () =>
        new Promise<ExerciseEntry[]>((res) => {
          lepas = res
        }),
    )

    const { result, rerender } = renderHook(
      ({ id }: { id: string | null }) => useProgress(id),
      { initialProps: { id: 'ex-a' as string | null } },
    )
    await waitFor(() => expect(result.current.data).toHaveLength(2))

    rerender({ id: 'ex-b' })

    await waitFor(() => expect(h.getExerciseEntries).toHaveBeenCalledTimes(2))
    expect(result.current.loading).toBe(true)
    // Titik A tidak boleh terbaca sebagai titik B.
    expect(result.current.data).toBeNull()

    lepas(entriB)
    await waitFor(() => expect(result.current.data).toHaveLength(1))
    expect(result.current.data?.[0].date).toBe('2026-11-30')
    expect(result.current.data?.[0].topWeight).toBeNull()
  })

  it('kembali ke null (batal memilih) → data hilang, bukan loading', async () => {
    const { result, rerender } = renderHook(
      ({ id }: { id: string | null }) => useProgress(id),
      { initialProps: { id: 'ex-a' as string | null } },
    )
    await waitFor(() => expect(result.current.data).toHaveLength(2))

    rerender({ id: null })

    expect(result.current.data).toBeNull()
    expect(result.current.loading).toBe(false)
  })
})

describe('useProgress — error §6.7 (T3-06)', () => {
  it('query gagal → error AppError, data null; refetch mencoba lagi', async () => {
    h.getExerciseEntries
      .mockRejectedValueOnce(new AppError('network', 'Koneksi bermasalah.'))
      .mockResolvedValueOnce(entriA)

    const { result } = renderHook(() => useProgress('ex-a'))

    await waitFor(() => expect(result.current.error).not.toBeNull())
    expect(result.current.error?.code).toBe('network')
    expect(result.current.data).toBeNull()

    result.current.refetch()
    await waitFor(() => expect(result.current.error).toBeNull())
    expect(result.current.data).toHaveLength(2)
    expect(h.getExerciseEntries).toHaveBeenCalledTimes(2)
  })

  it('refetch gagal pada exercise yang sama → data yang tampil tetap ada (§11.8)', async () => {
    const { result } = renderHook(() => useProgress('ex-a'))
    await waitFor(() => expect(result.current.data).toHaveLength(2))

    h.getExerciseEntries.mockRejectedValueOnce(new AppError('network', 'Koneksi bermasalah.'))
    result.current.refetch()

    await waitFor(() => expect(result.current.error).not.toBeNull())
    expect(result.current.data).toHaveLength(2) // konteks tidak hilang

    h.getExerciseEntries.mockResolvedValueOnce(entriA)
    result.current.refetch()
    await waitFor(() => expect(result.current.error).toBeNull())
    expect(result.current.data).toHaveLength(2)
  })
})
