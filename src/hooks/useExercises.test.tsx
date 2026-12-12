// ============================================================
// EVOLTRA — uji hook useExercises (TECH_SPEC.md §8.4, backlog T2-01)
//
// API di-mock: hook ini hanya diuji orkestrasi state (loading/error/
// data), debounce pencarian 300 ms, dan pemicu fetch ulang per filter.
// ============================================================

import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import type { Exercise } from '@/types/domain'

const h = vi.hoisted(() => ({
  listExercises: vi.fn(),
}))

vi.mock('@/features/exercises/api', () => ({
  listExercises: h.listExercises,
}))

import { invalidateExerciseList } from '@/features/exercises/invalidation'
import { useExercises, type ExerciseFilters } from './useExercises'

const BENCH: Exercise = {
  id: 'e1',
  name: 'Bench Press',
  category: 'weight_training',
  trackingType: 'weighted',
  isCustom: false,
}

const DIPS: Exercise = {
  id: 'e2',
  name: 'Dips',
  category: 'calisthenics',
  trackingType: 'bodyweight',
  isCustom: true,
}

/** Tidur di dalam act agar update state akibat timer tidak memicu warning. */
const tungguMs = (ms: number): Promise<void> =>
  act(async () => {
    await new Promise((r) => setTimeout(r, ms))
  })

const renderHookDengan = (filters?: ExerciseFilters) =>
  renderHook((props: ExerciseFilters | undefined) => useExercises(props), {
    initialProps: filters,
  })

beforeEach(() => {
  vi.clearAllMocks()
  h.listExercises.mockResolvedValue([BENCH])
})

describe('useExercises — state async §8.4', () => {
  it('loading awal true, lalu terisi data', async () => {
    const { result } = renderHookDengan()

    expect(result.current.loading).toBe(true)
    expect(result.current.data).toBeNull()
    expect(result.current.error).toBeNull()

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.data).toEqual([BENCH])
  })

  it('error API → AppError; refetch memulihkan', async () => {
    h.listExercises
      .mockRejectedValueOnce(new AppError('network', 'Koneksi bermasalah. Periksa internet lalu coba lagi.'))
      .mockResolvedValueOnce([BENCH])

    const { result } = renderHookDengan()

    await waitFor(() => expect(result.current.error).toBeInstanceOf(AppError))
    expect(result.current.error?.code).toBe('network')
    expect(result.current.data).toBeNull()

    act(() => result.current.refetch())

    // Tunggu DATA hasil refetch, bukan `error === null`: error sudah
    // di-clear sejak fetch dimulai (useAsync), jadi menunggu error bisa
    // keburu sebelum promise selesai (flake di bawah beban parallel).
    await waitFor(() => expect(result.current.data).toEqual([BENCH]))
    expect(result.current.error).toBeNull()
  })
})

describe('useExercises — filter & debounce §8.4', () => {
  it('fetch awal memakai filter default (tanpa search, ownership all)', async () => {
    renderHookDengan()

    await waitFor(() => expect(h.listExercises).toHaveBeenCalledTimes(1))
    expect(h.listExercises).toHaveBeenCalledWith({
      search: undefined,
      category: undefined,
      ownership: 'all',
    })
  })

  it('pencarian di-debounce 300 ms — tidak ada query tiap karakter', async () => {
    const { rerender } = renderHookDengan({ search: '' })
    await waitFor(() => expect(h.listExercises).toHaveBeenCalledTimes(1))

    rerender({ search: 'b' })
    rerender({ search: 'be' })
    rerender({ search: 'bench' })

    // Masih di bawah 300 ms: tidak boleh ada query baru.
    await tungguMs(150)
    expect(h.listExercises).toHaveBeenCalledTimes(1)

    // Lewat 300 ms setelah ketikan terakhir → satu query dengan nilai akhir.
    await waitFor(() => expect(h.listExercises).toHaveBeenCalledTimes(2), { timeout: 2000 })
    expect(h.listExercises).toHaveBeenLastCalledWith({
      search: 'bench',
      category: undefined,
      ownership: 'all',
    })
  })

  it('perubahan ownership langsung memicu fetch (tanpa debounce)', async () => {
    const { rerender } = renderHookDengan({ ownership: 'all' })
    await waitFor(() => expect(h.listExercises).toHaveBeenCalledTimes(1))

    rerender({ ownership: 'custom' })

    // Timeout 250 ms < debounce 300 ms: bila filter ini ikut ter-debounce,
    // waitFor pasti kehabisan waktu dan tes gagal.
    await waitFor(() => expect(h.listExercises).toHaveBeenCalledTimes(2), { timeout: 250 })
    expect(h.listExercises).toHaveBeenLastCalledWith({
      search: undefined,
      category: undefined,
      ownership: 'custom',
    })
  })

  it('perubahan kategori langsung memicu fetch dengan kategori baru', async () => {
    const { rerender } = renderHookDengan({ category: undefined })
    await waitFor(() => expect(h.listExercises).toHaveBeenCalledTimes(1))

    rerender({ category: 'calisthenics' })

    // Timeout 250 ms < debounce 300 ms → membuktikan tanpa debounce.
    await waitFor(() => expect(h.listExercises).toHaveBeenCalledTimes(2), { timeout: 250 })
    expect(h.listExercises).toHaveBeenLastCalledWith({
      search: undefined,
      category: 'calisthenics',
      ownership: 'all',
    })
  })

  it('search hanya spasi → diperlakukan sebagai tanpa pencarian', async () => {
    const { rerender } = renderHookDengan({ search: '' })
    await waitFor(() => expect(h.listExercises).toHaveBeenCalledTimes(1))

    rerender({ search: '   ' })

    await waitFor(() => expect(h.listExercises).toHaveBeenCalledTimes(2), { timeout: 2000 })
    expect(h.listExercises).toHaveBeenLastCalledWith({
      search: undefined,
      category: undefined,
      ownership: 'all',
    })
  })

  it('data hasil sebelumnya bertahan saat memuat ulang (tidak berkedip ke kosong)', async () => {
    h.listExercises.mockResolvedValueOnce([BENCH]).mockResolvedValue([DIPS])

    const { result, rerender } = renderHookDengan({ ownership: 'all' })
    await waitFor(() => expect(result.current.data).toEqual([BENCH]))

    rerender({ ownership: 'custom' })

    // Selama fetch baru, data lama masih ada dan loading aktif.
    expect(result.current.data).toEqual([BENCH])
    await waitFor(() => expect(result.current.data).toEqual([DIPS]))
  })
})

describe('useExercises — invalidasi daftar (T2-04)', () => {
  it('invalidateExerciseList() memicu refetch pada instance yang hidup', async () => {
    const { result } = renderHookDengan()
    await waitFor(() => expect(result.current.data).toEqual([BENCH]))
    expect(h.listExercises).toHaveBeenCalledTimes(1)

    act(() => invalidateExerciseList())

    // Refetch: jumlah query naik; tunggu hasil berikutnya (bukan loading,
    // karena useAsync meng-clear error/loading sejak fetch dimulai).
    await waitFor(() => expect(h.listExercises).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(result.current.data).toEqual([BENCH]))
  })

  it('setelah unmount, invalidasi tidak lagi memicu refetch', async () => {
    const { result, unmount } = renderHookDengan()
    await waitFor(() => expect(result.current.data).toEqual([BENCH]))
    expect(h.listExercises).toHaveBeenCalledTimes(1)

    unmount()

    act(() => invalidateExerciseList())

    // Beri waktu debounce/timer potensial berjalan; jumlah query wajib tetap 1.
    await tungguMs(350)
    expect(h.listExercises).toHaveBeenCalledTimes(1)
  })
})
