// ============================================================
// EVOLTRA — uji HistoryPage / P06 (UI_UX_SPEC.md §6.7, D11,
// backlog T3-02 + T3-03)
//
// `useHistory` + `useSessionCount` di-mock: halaman diuji perilaku
// UI (pengelompokan per bulan, urutan, volume N/A, akumulasi
// pagination, empty/error/loading, filter tanggal & counter) —
// bukan jaringan. Perilaku query & hook sudah diuji di
// `features/history/api.test.ts` dan `hooks/useHistory.test.ts`
// (T3-01/T3-03); perilaku item ada di `HistoryItem` lewat test ini.
// ============================================================

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { rentangHariTerakhir } from '@/lib/date'
import type { AsyncState } from '@/hooks/useAsync'
import type { ListSessionsResult } from '@/features/history/api'
import type { SessionSummary } from '@/types/domain'

const h = vi.hoisted(() => ({
  useHistory: vi.fn(),
  useSessionCount: vi.fn(),
}))

vi.mock('@/hooks/useHistory', () => ({
  useHistory: h.useHistory,
  useSessionCount: h.useSessionCount,
}))

import { HistoryPage } from './HistoryPage'

function sesi(
  id: string,
  name: string,
  workoutDate: string,
  over: Partial<SessionSummary> = {},
): SessionSummary {
  const gabung = {
    exerciseCount: 2,
    setCount: 4,
    volume: 1700 as number | null,
    ...over,
  }
  return {
    id,
    name,
    workoutDate,
    ...gabung,
    // Kategori turunan dari volume (default: weight training).
    volumeWeightTraining:
      'volumeWeightTraining' in over ? over.volumeWeightTraining ?? null : gabung.volume,
    volumeCalisthenics:
      'volumeCalisthenics' in over ? over.volumeCalisthenics ?? null : null,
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

/** State untuk `useSessionCount` (AsyncState<number>). */
function stateAngka(over: Partial<AsyncState<number>> = {}): AsyncState<number> {
  return {
    data: 0,
    loading: false,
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
  h.useSessionCount.mockReturnValue(stateAngka())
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

  it('header SATU KOLOM: judul → filter → counter (revisi poin 3)', () => {
    renderHalaman()

    const h1 = screen.getByRole('heading', { level: 1, name: 'History' })
    const filter = screen.getByRole('group', { name: 'Filter tanggal' })
    const counter = screen.getByText('0 workout')
    const sebelum = (a: Node, b: Node) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

    expect(sebelum(h1, filter)).toBe(true)
    expect(sebelum(filter, counter)).toBe(true)
  })

  it('anatomi item: judul+tanggal kiri, 3 chip Volume/Exercise/Set + chevron (revisi poin 2)', () => {
    renderHalaman()

    expect(screen.getByText('Push Day')).toBeTruthy()
    expect(screen.getByText('18 Des 2026')).toBeTruthy()
    // Chip metrik gaya history_card.png — label di atas, angka polos
    // (unit di label "Volume (kg)" — konsisten revisi sumbu Y poin 5).
    expect(screen.getAllByText('Volume (kg)').length).toBeGreaterThan(0)
    expect(screen.getAllByText('1.700').length).toBeGreaterThan(0)
    expect(screen.queryByText('1.700 kg')).toBeNull()
    expect(screen.getAllByText('Exercise').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Set').length).toBeGreaterThan(0)
    // volume null → N/A (bukan 0)
    expect(screen.getByText('N/A')).toBeTruthy()
    // chevron dekoratif (aria-hidden) — tidak ikut terbaca
    expect(document.querySelector('svg[aria-hidden="true"]')).toBeTruthy()
  })

  it('chip SAMA besar semua (LEBAR_CHIP 80px) — tidak ikut data (revisi 25 Des)', () => {
    renderHalaman()

    const minWidth = (label: string) =>
      screen
        .getAllByText(label)
        .map((e) => (e.parentElement as HTMLElement).style.minWidth)

    // Konstanta LEBAR_CHIP yang sama untuk ketiga chip → identik,
    // seragam antar item & stabil walau data berganti.
    expect(minWidth('Volume (kg)')).toEqual(['80px', '80px', '80px'])
    expect(minWidth('Exercise')).toEqual(['80px', '80px', '80px'])
    expect(minWidth('Set')).toEqual(['80px', '80px', '80px'])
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
    // agar gagal muat tidak pernah melewatkan halaman); filter
    // default 30 hari tetap terpasang (T3-03)
    const r30 = rentangHariTerakhir(30)
    expect(h.useHistory).toHaveBeenLastCalledWith({
      from: r30.from,
      to: r30.to,
      limit: 30,
      offset: 3,
    })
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

  it('Coba lagi → banner TETAP tampil selama retry + tombol loading (§11.9, T3-08)', () => {
    const refetch = vi.fn()
    h.useHistory.mockReturnValue(
      state({
        loading: false,
        error: new AppError('network', 'Koneksi bermasalah.'),
        refetch,
      }),
    )

    // Pohon BARU tiap render ulang — elemen identik di-bail-out React
    // (props sama) sehingga DOM tidak ikut diperbarui.
    const buatPohon = () => (
      <MemoryRouter initialEntries={['/history']}>
        <Routes>
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/workout/new" element={<div>EDITOR_WORKOUT_BARU</div>} />
        </Routes>
      </MemoryRouter>
    )
    const { rerender } = render(buatPohon())
    expect(screen.getByRole('alert').textContent).toContain('Koneksi bermasalah.')

    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(refetch).toHaveBeenCalledTimes(1)

    // useAsync masuk loading dan menghapus error — banner wajib
    // menahan pesan lama dengan tombol loading, bukan menghilang
    // (§11.9: "tombol berubah menjadi loading, bukan menghilang").
    h.useHistory.mockReturnValue(state({ loading: true }))
    rerender(buatPohon())

    expect(screen.getByRole('alert').textContent).toContain('Koneksi bermasalah.')
    expect(screen.getByRole('button', { name: 'Coba lagi' }).getAttribute('aria-busy')).toBe(
      'true',
    )

    // Retry sukses → banner hilang dan daftar tampil.
    h.useHistory.mockReturnValue(state({ data: HAL1, loading: false }))
    rerender(buatPohon())
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('Push Day')).toBeTruthy()
  })

  it('gagal memuat lebih banyak: data lama tetap + "Gagal memuat. Coba lagi." di bawah daftar', async () => {
    const user = userEvent.setup()
    const refetch = vi.fn()
    // Data IDENTIK di kedua offset (useAsync mempertahankan data lama
    // saat error) → daftar tidak boleh tersentuh. Error dibuat SEKALI
    // di luar mock: identitasnya wajib stabil antar render seperti
    // `useAsync` (state React) — membuat `new AppError` tiap panggilan
    // memicu efek `[state.error]` di useBannerRetry tanpa henti (T3-08).
    const errLebih = new AppError('network', 'Koneksi bermasalah.')
    h.useHistory.mockImplementation((opts?: { offset?: number }) =>
      state({
        data: HAL1,
        loading: false,
        error: (opts?.offset ?? 0) === 0 ? null : errLebih,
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

describe('HistoryPage — filter tanggal (T3-03)', () => {
  it('default 30 hari: query memakai rentang 30 hari + counter total tampil', () => {
    h.useSessionCount.mockReturnValue(stateAngka({ data: 11 }))

    renderHalaman()

    const r30 = rentangHariTerakhir(30)
    expect(h.useHistory).toHaveBeenLastCalledWith({
      from: r30.from,
      to: r30.to,
      limit: 30,
      offset: 0,
    })
    expect(screen.getByText('11 workout')).toBeTruthy()
    expect(screen.getByRole('button', { name: '30 hari' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('klik "7 hari" → rentang 7 hari + daftar direset (data lama tidak menempel)', async () => {
    const user = userEvent.setup()
    const r7 = rentangHariTerakhir(7)
    // Konstanta STABIL — identitas `data` sama tiap render (mock yang
    // membuat objek baru tiap panggilan membuat effect identitas
    // berputar tanpa henti → render loop).
    const DATA_7HARI: ListSessionsResult = {
      items: [sesi('x', 'Rentang Pendek', '2026-12-18')],
      hasMore: false,
    }
    // Mock berbasis argumen: rentang 7 hari → data berbeda.
    h.useHistory.mockImplementation((opts?: { from?: string }) =>
      state({
        data: opts?.from === r7.from ? DATA_7HARI : HAL1,
        loading: false,
      }),
    )

    renderHalaman()
    expect(hrefItem()).toHaveLength(3)

    await user.click(screen.getByRole('button', { name: '7 hari' }))

    // hanya data rentang baru — 3 item lama hilang (reset halaman 1)
    await waitFor(() => expect(hrefItem()).toEqual(['/workout/x']))
    expect(h.useHistory).toHaveBeenLastCalledWith({
      from: r7.from,
      to: r7.to,
      limit: 30,
      offset: 0,
    })
    expect(screen.getByRole('button', { name: '7 hari' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('klik "Semua" → tanpa filter (from/to undefined)', async () => {
    const user = userEvent.setup()

    renderHalaman()
    await user.click(screen.getByRole('button', { name: 'Semua' }))

    expect(h.useHistory).toHaveBeenLastCalledWith({
      from: undefined,
      to: undefined,
      limit: 30,
      offset: 0,
    })
    expect(screen.getByRole('button', { name: 'Semua' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('counter TIDAK berubah saat filter berganti (angka di luar daftar)', async () => {
    const user = userEvent.setup()
    h.useSessionCount.mockReturnValue(stateAngka({ data: 11 }))

    renderHalaman()
    expect(screen.getByText('11 workout')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: '90 hari' }))
    expect(screen.getByText('11 workout')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Semua' }))
    expect(screen.getByText('11 workout')).toBeTruthy()
  })

  it('gagal memuat counter → counter disembunyikan, daftar tetap tampil', () => {
    h.useSessionCount.mockReturnValue(
      stateAngka({ data: null, error: new AppError('network', 'Koneksi bermasalah.') }),
    )

    renderHalaman()

    expect(screen.queryByText(/^\d+ workout$/)).toBeNull()
    expect(hrefItem()).toHaveLength(3)
  })

  it('empty filter: ada data di luar rentang → "Tidak ada workout pada periode ini" + Tampilkan semua', async () => {
    const user = userEvent.setup()
    h.useHistory.mockReturnValue(
      state({ data: { items: [], hasMore: false }, loading: false }),
    )
    h.useSessionCount.mockReturnValue(stateAngka({ data: 11 }))

    renderHalaman()

    expect(screen.getByText('Tidak ada workout pada periode ini')).toBeTruthy()
    expect(screen.getByText('Ubah rentang tanggal untuk melihat data lain.')).toBeTruthy()
    // BUKAN empty total
    expect(screen.queryByText('Belum ada riwayat')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Tampilkan semua' }))
    expect(h.useHistory).toHaveBeenLastCalledWith({
      from: undefined,
      to: undefined,
      limit: 30,
      offset: 0,
    })
  })

  it('empty filter dari preset 7 hari → aksi "Tampilkan 30 hari" (naik bertahap)', async () => {
    const user = userEvent.setup()
    h.useHistory.mockReturnValue(
      state({ data: { items: [], hasMore: false }, loading: false }),
    )
    h.useSessionCount.mockReturnValue(stateAngka({ data: 11 }))

    renderHalaman()
    await user.click(screen.getByRole('button', { name: '7 hari' }))

    await user.click(screen.getByRole('button', { name: 'Tampilkan 30 hari' }))
    const r30 = rentangHariTerakhir(30)
    expect(h.useHistory).toHaveBeenLastCalledWith({
      from: r30.from,
      to: r30.to,
      limit: 30,
      offset: 0,
    })
  })

  it('empty total TETAP "Belum ada riwayat" walau filter aktif (count = 0)', () => {
    h.useHistory.mockReturnValue(
      state({ data: { items: [], hasMore: false }, loading: false }),
    )
    h.useSessionCount.mockReturnValue(stateAngka({ data: 0 }))

    renderHalaman()

    expect(screen.getByText('Belum ada riwayat')).toBeTruthy()
    expect(screen.queryByText('Tidak ada workout pada periode ini')).toBeNull()
  })

  it('chip Kustom → panel tanggal Dari / Sampai + tombol Terapkan', async () => {
    const user = userEvent.setup()

    renderHalaman()
    expect(screen.queryByRole('button', { name: 'Terapkan' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Kustom' }))

    expect(screen.getByLabelText(/^Dari/)).toBeTruthy()
    expect(screen.getByLabelText(/^Sampai/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Terapkan' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Kustom' }).getAttribute('aria-pressed')).toBe('true')
    // membuka panel BELUM mengubah query — filter berubah saat Terapkan
    const r30 = rentangHariTerakhir(30)
    expect(h.useHistory).toHaveBeenLastCalledWith({
      from: r30.from,
      to: r30.to,
      limit: 30,
      offset: 0,
    })
  })

  it('Kustom valid (Dari ≤ Sampai) → Terapkan → query memakai rentang kustom', async () => {
    const user = userEvent.setup()

    renderHalaman()
    await user.click(screen.getByRole('button', { name: 'Kustom' }))
    fireEvent.change(screen.getByLabelText(/^Dari/), { target: { value: '2026-12-01' } })
    fireEvent.change(screen.getByLabelText(/^Sampai/), { target: { value: '2026-12-10' } })
    await user.click(screen.getByRole('button', { name: 'Terapkan' }))

    expect(h.useHistory).toHaveBeenLastCalledWith({
      from: '2026-12-01',
      to: '2026-12-10',
      limit: 30,
      offset: 0,
    })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('Kustom Dari > Sampai → error inline + filter TIDAK diterapkan (§6.7)', async () => {
    const user = userEvent.setup()

    renderHalaman()
    await user.click(screen.getByRole('button', { name: 'Kustom' }))
    fireEvent.change(screen.getByLabelText(/^Dari/), { target: { value: '2026-12-10' } })
    fireEvent.change(screen.getByLabelText(/^Sampai/), { target: { value: '2026-12-01' } })
    await user.click(screen.getByRole('button', { name: 'Terapkan' }))

    // error inline, filter tetap default30 hari (belum diterapkan)
    expect(screen.getByRole('alert').textContent).toContain(
      'Tanggal Dari tidak boleh setelah Tanggal Sampai.',
    )
    const r30 = rentangHariTerakhir(30)
    expect(h.useHistory).toHaveBeenLastCalledWith({
      from: r30.from,
      to: r30.to,
      limit: 30,
      offset: 0,
    })

    // memperbaiki tanggal → Terapkan sukses, error hilang
    fireEvent.change(screen.getByLabelText(/^Sampai/), { target: { value: '2026-12-20' } })
    await user.click(screen.getByRole('button', { name: 'Terapkan' }))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(h.useHistory).toHaveBeenLastCalledWith({
      from: '2026-12-10',
      to: '2026-12-20',
      limit: 30,
      offset: 0,
    })
  })

  it('pencegahan Kustom: Sampai < Dari → error live SEBELUM Terapkan + query tidak jalan', async () => {
    const user = userEvent.setup()

    renderHalaman()
    await user.click(screen.getByRole('button', { name: 'Kustom' }))
    const dari = screen.getByLabelText(/^Dari/) as HTMLInputElement
    const sampai = screen.getByLabelText(/^Sampai/) as HTMLInputElement

    // Belum ada rentang → tidak ada pembatasan silang.
    expect(dari.max).toBe('')
    expect(sampai.min).toBe('')

    // Dari diisi dulu → Sampai dibatasi Dari (min silang).
    fireEvent.change(dari, { target: { value: '2026-12-10' } })
    expect(sampai.min).toBe('2026-12-10')

    // Sampai sebelum Dari → error muncul langsung saat diubah,
    // SEBELUM tombol Terapkan disentuh; query tetap default 30 hari.
    fireEvent.change(sampai, { target: { value: '2026-12-01' } })
    expect(screen.getByRole('alert').textContent).toContain(
      'Tanggal Dari tidak boleh setelah Tanggal Sampai.',
    )
    const r30 = rentangHariTerakhir(30)
    expect(h.useHistory).toHaveBeenLastCalledWith({
      from: r30.from,
      to: r30.to,
      limit: 30,
      offset: 0,
    })

    // Terapkan pun tetap tidak menerapkan (jaring pengaman) —
    // atribut max Dari juga terisi dari Sampai (silang dua arah).
    await user.click(screen.getByRole('button', { name: 'Terapkan' }))
    expect(dari.max).toBe('2026-12-01')
    expect(h.useHistory).toHaveBeenLastCalledWith({
      from: r30.from,
      to: r30.to,
      limit: 30,
      offset: 0,
    })

    // Perbaiki → error hilang saat diubah, Terapkan sukses.
    fireEvent.change(sampai, { target: { value: '2026-12-20' } })
    expect(screen.queryByRole('alert')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Terapkan' }))
    expect(h.useHistory).toHaveBeenLastCalledWith({
      from: '2026-12-10',
      to: '2026-12-20',
      limit: 30,
      offset: 0,
    })
  })

  it('loading awal → gate 300 ms: chip nyata dulu, lalu skeleton filter (§11.3, T3-08)', () => {
    vi.useFakeTimers()
    h.useHistory.mockReturnValue(state({ loading: true }))

    renderHalaman()

    // Sebelum 300 ms: chip filter tampil nyata — respons cepat tidak
    // berkedip ke skeleton; panel kustom tertutup; tanpa empty.
    expect(screen.getByRole('button', { name: '7 hari' })).toBeTruthy()
    expect(document.querySelector('.animate-pulse')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Terapkan' })).toBeNull()
    expect(screen.queryByText('Belum ada riwayat')).toBeNull()

    act(() => {
      vi.advanceTimersByTime(300)
    })

    // Sesudah gate: skeleton filter menggantikan chip (§11.3).
    expect(screen.queryByRole('button', { name: '7 hari' })).toBeNull()
    expect(screen.queryByRole('group', { name: 'Filter tanggal' })).toBeNull()
    expect(document.querySelector('.animate-pulse')).not.toBeNull()
    expect(screen.queryByRole('button', { name: 'Terapkan' })).toBeNull()
    expect(screen.queryByText('Belum ada riwayat')).toBeNull()

    vi.useRealTimers()
  })
})
