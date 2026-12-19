// ============================================================
// EVOLTRA — uji hook useDashboard (TECH_SPEC.md §8.4, backlog T3-04)
//
// Kontrak: `hitungPeriode(period)` + `countSessions()` digabung ke
// `AsyncState<DashboardSummary>`; `hasAnyData`/`hasDataInPeriod`
// diturunkan dari keduanya; perubahan periode memicu refetch dan
// ringkasan periode LAMA tidak pernah disajikan sebagai data baru;
// error → AppError + `refetch` mencoba lagi.
// ============================================================

import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import type { DashboardPeriod } from '@/types/domain'

const h = vi.hoisted(() => ({
  hitungPeriode: vi.fn(),
  countSessions: vi.fn(),
}))

vi.mock('@/features/dashboard/api', () => ({
  hitungPeriode: h.hitungPeriode,
}))
vi.mock('@/features/history/api', () => ({
  countSessions: h.countSessions,
}))

import { useDashboard } from './useDashboard'

/** Hasil `hitungPeriode` (tanpa flag — dihitung hook). */
function ringkasan(period: DashboardPeriod, over: Record<string, unknown> = {}) {
  return {
    period,
    sessionCount: 4,
    setCount: 12,
    volume: 3240,
    truncated: false,
    ...over,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  h.hitungPeriode.mockImplementation((p: DashboardPeriod) =>
    Promise.resolve(ringkasan(p)),
  )
  h.countSessions.mockResolvedValue(11)
})

describe('useDashboard — agregasi periode (T3-04)', () => {
  it('memanggil hitungPeriode(period) + countSessions → AsyncState terisi', async () => {
    const { result } = renderHook(() => useDashboard(7))

    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(h.hitungPeriode).toHaveBeenCalledWith(7)
    expect(h.countSessions).toHaveBeenCalledTimes(1)
    expect(result.current.data).toMatchObject({
      period: 7,
      sessionCount: 4,
      setCount: 12,
      volume: 3240,
      truncated: false,
      hasAnyData: true, // countSessions = 11 > 0
      hasDataInPeriod: true, // sessionCount 4 > 0
    })
    expect(result.current.error).toBeNull()
  })

  it("periode 'all' diteruskan apa adanya", async () => {
    const { result } = renderHook(() => useDashboard('all'))

    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(h.hitungPeriode).toHaveBeenCalledWith('all')
    expect(result.current.data?.period).toBe('all')
  })

  it('total 0 → hasAnyData false; sesi periode 0 → hasDataInPeriod false; volume null tetap', async () => {
    h.countSessions.mockResolvedValue(0)
    h.hitungPeriode.mockImplementation((p: DashboardPeriod) =>
      Promise.resolve(ringkasan(p, { sessionCount: 0, setCount: 0, volume: null })),
    )

    const { result } = renderHook(() => useDashboard(7))

    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.data).toMatchObject({
      sessionCount: 0,
      setCount: 0, // 0 tetap 0
      volume: null, // bodyweight/ kosong → null, bukan 0
      hasAnyData: false,
      hasDataInPeriod: false,
    })
  })

  it('truncated (cap 5.000) diteruskan ke UI sebagai sinyal banner', async () => {
    h.hitungPeriode.mockImplementation((p: DashboardPeriod) =>
      Promise.resolve(ringkasan(p, { truncated: true, sessionCount: 5000 })),
    )

    const { result } = renderHook(() => useDashboard('all'))

    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.data?.truncated).toBe(true)
  })
})

describe('useDashboard — perubahan periode (T3-04)', () => {
  it('ganti periode → refetch; data periode LAMA tidak tampil sebagai data baru', async () => {
    // Periode pertama selesai; periode kedua menggantung sampai
    // kita lepaskan — jendela inilah yang menguji penyembunyian.
    let lepas!: (v: unknown) => void
    h.hitungPeriode
      .mockImplementationOnce(() => Promise.resolve(ringkasan(7)))
      .mockImplementationOnce(
        () =>
          new Promise((res) => {
            lepas = res
          }),
      )

    const { result, rerender } = renderHook(
      ({ period }: { period: DashboardPeriod }) => useDashboard(period),
      { initialProps: { period: 7 as DashboardPeriod } },
    )
    await waitFor(() => expect(result.current.data?.period).toBe(7))

    rerender({ period: 'all' })

    // Refetch terjadi, tapi ringkasan 7 hari tidak boleh terbaca
    // sebagai ringkasan 'all'.
    await waitFor(() => expect(h.hitungPeriode).toHaveBeenCalledTimes(2))
    expect(result.current.loading).toBe(true)
    expect(result.current.data).toBeNull()

    lepas(ringkasan('all', { sessionCount: 40 }))
    await waitFor(() => expect(result.current.data?.period).toBe('all'))
    expect(result.current.data?.sessionCount).toBe(40)
  })

  it('error pada periode baru → data null + error (bukan data periode lama)', async () => {
    h.hitungPeriode
      .mockImplementationOnce(() => Promise.resolve(ringkasan(7)))
      .mockImplementationOnce(() =>
        Promise.reject(new AppError('network', 'Koneksi bermasalah.')),
      )

    const { result, rerender } = renderHook(
      ({ period }: { period: DashboardPeriod }) => useDashboard(period),
      { initialProps: { period: 7 as DashboardPeriod } },
    )
    await waitFor(() => expect(result.current.data?.period).toBe(7))

    rerender({ period: 30 })

    await waitFor(() => expect(result.current.error).not.toBeNull())
    expect(result.current.error?.code).toBe('network')
    expect(result.current.data).toBeNull()
  })

  it('refetch periode sama → data lama dipertahankan (anti kedip); refetch memanggil ulang', async () => {
    const { result } = renderHook(() => useDashboard(30))
    await waitFor(() => expect(result.current.data?.period).toBe(30))

    // Gagal di periode yang sama: data yang sudah tampil tetap ada.
    h.hitungPeriode.mockRejectedValueOnce(new AppError('network', 'Koneksi bermasalah.'))
    result.current.refetch()

    await waitFor(() => expect(result.current.error).not.toBeNull())
    expect(result.current.data).not.toBeNull()
    expect(result.current.data?.period).toBe(30)

    // Coba lagi → pulih
    h.hitungPeriode.mockResolvedValueOnce(ringkasan(30))
    result.current.refetch()
    await waitFor(() => expect(result.current.error).toBeNull())
    expect(result.current.data?.period).toBe(30)
  })
})

describe('useDashboard — error §6.7 (T3-04)', () => {
  it('countSessions gagal → error AppError, refetch mencoba lagi', async () => {
    h.countSessions
      .mockRejectedValueOnce(new AppError('network', 'Koneksi bermasalah.'))
      .mockResolvedValueOnce(5)

    const { result } = renderHook(() => useDashboard(7))

    await waitFor(() => expect(result.current.error).not.toBeNull())
    expect(result.current.error?.code).toBe('network')
    expect(result.current.data).toBeNull()

    result.current.refetch()
    await waitFor(() => expect(result.current.error).toBeNull())
    expect(result.current.data?.hasAnyData).toBe(true)
    expect(h.countSessions).toHaveBeenCalledTimes(2)
  })
})
