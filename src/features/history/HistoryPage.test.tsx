// ============================================================
// EVOLTRA — uji HistoryPage / P06 (UI_UX_SPEC.md §6.7, D11,
// backlog T3-02)
//
// `useHistory` di-mock: halaman diuji perilaku UI (pengelompokan
// per bulan, urutan, volume N/A, akumulasi pagination, empty/
// error/loading) — bukan jaringan. Perilaku query & hook sudah
// diuji di `features/history/api.test.ts` dan `hooks/
// useHistory.test.ts` (T3-01); perilaku item ada di
// `HistoryItem` lewat test ini.
// ============================================================

import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import type { AsyncState } from '@/hooks/useAsync'
import type { ListSessionsResult } from '@/features/history/api'
import type { SessionSummary } from '@/types/domain'

const h = vi.hoisted(() => ({
  useHistory: vi.fn(),
}))

vi.mock('@/hooks/useHistory', () => ({
  useHistory: h.useHistory,
}))

import { HistoryPage } from './HistoryPage'

function sesi(
  id: string,
  name: string,
  workoutDate: string,
  over: Partial<SessionSummary> = {},
): SessionSummary {
  return {
    id,
    name,
    workoutDate,
    exerciseCount: 2,
    setCount: 4,
    volume: 1700,
    ...over,
  }
}

/** Halaman 1: 3 sesi Desember (hasMore true). */
const HAL1: ListSessionsResult = {
  items: [
    sesi('s1', 'Push Day', '2026-12-18'),
    // bodyweight-only → N/A (§7.1)
    sesi('s2', 'Pull Day', '2026-12-15', { volume: null }),
    sesi('s3', 'Leg Day', '2026-12-10', {
      exerciseCount: 1,
      setCount: 2,
      volume: 860,
    }),
  ],
  hasMore: true,
}

/** Halaman 2: sisa — Desember (merge bulan) + November. */
const HAL2: ListSessionsResult = {
  items: [
    sesi('s4', 'Core Day', '2026-12-05', { volume: 300 }),
    sesi('s5', 'Old Day', '2026-11-28'),
  ],
  hasMore: false,
}

function state(over: Partial<AsyncState<ListSessionsResult>> = {}): AsyncState<ListSessionsResult> {
  return {
    data: null,
    loading: true,
    error: null,
    refetch: vi.fn(),
    ...over,
  }
}

function renderHalaman() {
  return render(
    <MemoryRouter initialEntries={['/history']}>
      <Routes>
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/workout/new" element={<div>EDITOR_WORKOUT_BARU</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

/** href seluruh item dalam urutan tampil. */
const hrefItem = () =>
  screen
    .getAllByRole('link')
    .map((a) => a.getAttribute('href'))

beforeEach(() => {
  vi.clearAllMocks()
  h.useHistory.mockReturnValue(state({ data: HAL1, loading: false }))
})

describe('HistoryPage — daftar & pengelompokan (T3-02)', () => {
  it('label per bulan (D11) + item terurut tanggal terbaru', async () => {
    renderHalaman()

    expect(screen.getByRole('heading', { level: 1, name: 'History' })).toBeTruthy()
    const labels = screen.getAllByRole('heading', { level: 2 }).map((x) => x.textContent)
    expect(labels).toEqual(['Desember 2026'])

    // urutan = tanggal terbaru dulu (§6.7)
    expect(hrefItem()).toEqual(['/workout/s1', '/workout/s2', '/workout/s3'])
  })

  it('anatomi item: nama, tanggal, meta, volume + chevron', () => {
    renderHalaman()

    expect(screen.getByText('Push Day')).toBeTruthy()
    expect(screen.getByText('18 Des 2026')).toBeTruthy()
    // dua item pertama berbagi meta sama → pakai getAll
    expect(screen.getAllByText('2 exercise · 4 set').length).toBeGreaterThan(0)
    expect(screen.getByText('1.700 kg')).toBeTruthy()
    // volume null → N/A (bukan 0)
    expect(screen.getByText('N/A')).toBeTruthy()
    // chevron dekoratif (aria-hidden) — tidak ikut terbaca
    expect(document.querySelector('svg[aria-hidden="true"]')).toBeTruthy()
  })

  it('dua bulan → dua label berurutan (Desember lalu November)', () => {
    h.useHistory.mockReturnValue(
      state({
        data: { items: [sesi('a', 'A', '2026-12-01'), sesi('b', 'B', '2026-11-30')], hasMore: false },
        loading: false,
      }),
    )

    renderHalaman()

    const labels = screen.getAllByRole('heading', { level: 2 }).map((x) => x.textContent)
    expect(labels).toEqual(['Desember 2026', 'November 2026'])
    expect(hrefItem()).toEqual(['/workout/a', '/workout/b'])
  })
})

describe('HistoryPage — pagination kumulatif (T3-02)', () => {
  it('Muat lebih banyak → data BARU ditambah, data lama TIDAK hilang + merge bulan', async () => {
    const user = userEvent.setup()
    // Mock berbasis ARGUMEN (bukan urutan panggilan): render ulang
    // berapa pun selalu konsisten — offset 0 → hal.1, offset 30 → hal.2.
    h.useHistory.mockImplementation((opts?: { offset?: number }) =>
      state({
        data: (opts?.offset ?? 0) === 0 ? HAL1 : HAL2,
        loading: false,
      }),
    )

    renderHalaman()
    expect(hrefItem()).toHaveLength(3)

    await user.click(screen.getByRole('button', { name: 'Muat lebih banyak' }))

    await waitFor(() => expect(hrefItem()).toHaveLength(5))
    // data halaman 1 tetap ada + halaman 2 menempel
    expect(hrefItem()).toEqual([
      '/workout/s1',
      '/workout/s2',
      '/workout/s3',
      '/workout/s4',
      '/workout/s5',
    ])
    // merge mulus: 4 sesi Desember dalam SATU grup, November menyusul
    const labels = screen.getAllByRole('heading', { level: 2 }).map((x) => x.textContent)
    expect(labels).toEqual(['Desember 2026', 'November 2026'])
    expect(screen.getByText('Core Day')).toBeTruthy()
    expect(screen.getByText('Old Day')).toBeTruthy()

    // hook dipanggil ulang dengan offset = jumlah yang sudah tampil
    // (3 di mock ini; 30 pada data nyata — sengaja berbasis jumlah
    // agar gagal muat tidak pernah melewatkan halaman)
    expect(h.useHistory).toHaveBeenLastCalledWith({ limit: 30, offset: 3 })
  })

  it('saat memuat: tombol "Memuat…" aria-disabled (§6.7)', () => {
    h.useHistory.mockReturnValue(state({ data: HAL1, loading: true }))

    renderHalaman()

    const tombol = screen.getByRole('button', { name: 'Memuat…' })
    expect(tombol.getAttribute('aria-disabled')).toBe('true')
    expect(screen.queryByRole('button', { name: 'Muat lebih banyak' })).toBeNull()
  })

  it('habis (hasMore false) → "Semua workout sudah ditampilkan." tanpa tombol', () => {
    h.useHistory.mockReturnValue(
      state({ data: { items: HAL1.items, hasMore: false }, loading: false }),
    )

    renderHalaman()

    expect(screen.getByText('Semua workout sudah ditampilkan.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Muat lebih banyak' })).toBeNull()
  })
})

describe('HistoryPage — state kosong & error (T3-02)', () => {
  it('empty total: "Belum ada riwayat" + Mulai Workout → ke editor', async () => {
    const user = userEvent.setup()
    h.useHistory.mockReturnValue(
      state({ data: { items: [], hasMore: false }, loading: false }),
    )

    renderHalaman()

    expect(screen.getByText('Belum ada riwayat')).toBeTruthy()
    expect(
      screen.getByText('Workout yang Anda simpan akan muncul di sini.'),
    ).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Mulai Workout' }))
    expect(screen.getByText('EDITOR_WORKOUT_BARU')).toBeTruthy()
  })

  it('loading awal: TIDAK menampilkan empty state', () => {
    h.useHistory.mockReturnValue(state({ loading: true }))

    renderHalaman()

    expect(screen.queryByText('Belum ada riwayat')).toBeNull()
    expect(screen.queryAllByRole('link')).toHaveLength(0)
  })

  it('error awal: banner pesan ramah + Coba lagi → refetch', async () => {
    const user = userEvent.setup()
    const refetch = vi.fn()
    h.useHistory.mockReturnValue(
      state({
        loading: false,
        error: new AppError('network', 'Koneksi bermasalah. Periksa internet lalu coba lagi.'),
        refetch,
      }),
    )

    renderHalaman()

    const banner = screen.getByRole('alert')
    expect(banner.textContent).toContain(
      'Koneksi bermasalah. Periksa internet lalu coba lagi.',
    )
    // tanpa teks mentah
    expect(banner.textContent).not.toContain('TypeError')

    await user.click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('gagal memuat lebih banyak: data lama tetap + "Gagal memuat. Coba lagi." di bawah daftar', async () => {
    const user = userEvent.setup()
    const refetch = vi.fn()
    // Data IDENTIK di kedua offset (useAsync mempertahankan data lama
    // saat error) → daftar tidak boleh tersentuh.
    h.useHistory.mockImplementation((opts?: { offset?: number }) =>
      state({
        data: HAL1,
        loading: false,
        error:
          (opts?.offset ?? 0) === 0
            ? null
            : new AppError('network', 'Koneksi bermasalah.'),
        refetch,
      }),
    )

    renderHalaman()
    await user.click(screen.getByRole('button', { name: 'Muat lebih banyak' }))

    await waitFor(() => expect(screen.getByText('Gagal memuat.')).toBeTruthy())
    // item lama tidak hilang (acceptance: pagination tak menghapus data)
    expect(hrefItem()).toEqual(['/workout/s1', '/workout/s2', '/workout/s3'])
    expect(screen.getByRole('button', { name: 'Coba lagi' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Muat lebih banyak' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })
})
