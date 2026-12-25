// ============================================================
// EVOLTRA — uji DashboardPage / P02 (UI_UX_SPEC.md §6.2, §9.2,
// TECH_SPEC.md §8.9, backlog T3-05)
//
// `useDashboard` + `useHistory` di-mock: halaman diuji perilaku
// UI — urutan informasi, helper periode, kartu ringkasan (N/A, 0,
// non-interaktif), daftar maks 5 + navigasi, empty/banner/skeleton/
// error, dan keyboard segmented. Perilaku hook & agregasi sudah
// diuji di `hooks/useDashboard.test.ts` + `__tests__/dashboard-
// summary.test.ts` (T3-04).
//
// Penting: mock hook harus mengembalikan objek STABIL per periode
// (mockReturnValue / cache per argumen) — objek baru tiap panggilan
// membuat efek identitas berputar (pelajaran T3-02: render loop →
// OOM). `vi.clearAllMocks()` di beforeEach TIDAK menghapus
// implementasi; mockReturnValue berikutnya menimpanya.
// ============================================================

import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { rentangHariTerakhir } from '@/lib/date'
import { AppError } from '@/lib/errors'
import type { AsyncState } from '@/hooks/useAsync'
import type { DashboardSummary } from '@/hooks/useDashboard'
import type { ListSessionsResult } from '@/features/history/api'
import type { DashboardPeriod, SessionSummary } from '@/types/domain'

const h = vi.hoisted(() => ({
  useDashboard: vi.fn(),
  useHistory: vi.fn(),
}))

vi.mock('@/hooks/useDashboard', () => ({ useDashboard: h.useDashboard }))
// `useSessionCount` disertakan agar mock lengkap bila modul ini
// juga diimpor pihak lain (pelajaran T3-03).
vi.mock('@/hooks/useHistory', () => ({
  useHistory: h.useHistory,
  useSessionCount: vi.fn(),
}))

import { DashboardPage } from './DashboardPage'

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
    // Kategori turunan dari volume (default: weight training);
    // sesi tanpa load → kedua kategori null (§7.1).
    volumeWeightTraining:
      'volumeWeightTraining' in over ? over.volumeWeightTraining ?? null : gabung.volume,
    volumeCalisthenics:
      'volumeCalisthenics' in over ? over.volumeCalisthenics ?? null : null,
  }
}

/** Daftar "Workout terakhir" (3 item; satu bodyweight → N/A). */
const LIST_A: ListSessionsResult = {
  items: [
    sesi('s1', 'Push Day', '2026-12-18'),
    sesi('s2', 'Pull Day', '2026-12-15', { volume: null }),
    sesi('s3', 'Leg Day', '2026-12-10', { exerciseCount: 1, setCount: 2, volume: 860 }),
  ],
  hasMore: false,
}

function ringkasan(over: Partial<DashboardSummary> = {}): DashboardSummary {
  return {
    period: 7,
    sessionCount: 4,
    setCount: 38,
    volume: 3240,
    truncated: false,
    hasAnyData: true,
    hasDataInPeriod: true,
    // Sumber grafik (revisi 24 Des 2026) — default = daftar uji.
    items: LIST_A.items,
    ...over,
  }
}

function stateRingkasan(
  data: DashboardSummary | null,
  over: Partial<AsyncState<DashboardSummary>> = {},
): AsyncState<DashboardSummary> {
  return { data, loading: data === null, error: null, refetch: vi.fn(), ...over }
}

function stateList(
  data: ListSessionsResult | null,
  over: Partial<AsyncState<ListSessionsResult>> = {},
): AsyncState<ListSessionsResult> {
  return { data, loading: data === null, error: null, refetch: vi.fn(), ...over }
}

function DetailDummy() {
  const { id } = useParams()
  return <div>DETAIL_{id}</div>
}

function renderDashboard() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/history" element={<div>HALAMAN_HISTORY</div>} />
        <Route path="/workout/new" element={<div>EDITOR_WORKOUT_BARU</div>} />
        <Route path="/workout/:id" element={<DetailDummy />} />
      </Routes>
    </MemoryRouter>,
  )
}

/** true bila `a` muncul sebelum `b` dalam dokumen. */
const sebelum = (a: Element, b: Element) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

beforeEach(() => {
  vi.clearAllMocks()
  h.useDashboard.mockReturnValue(stateRingkasan(ringkasan()))
  h.useHistory.mockReturnValue(stateList(LIST_A))
})

afterEach(() => {
  vi.useRealTimers()
})

describe('DashboardPage — urutan informasi & kartu (T3-05)', () => {
  it('default 7 hari: useDashboard(7) + useHistory rentang 7 hari limit 3', () => {
    renderDashboard()

    expect(h.useDashboard).toHaveBeenCalledWith(7)
    const r = rentangHariTerakhir(7)
    expect(h.useHistory).toHaveBeenCalledWith({
      from: r.from,
      to: r.to,
      limit: 3,
      offset: 0,
    })

    const segmen7 = screen.getByRole('radio', { name: '7 hari' })
    expect(segmen7.getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: '30 hari' }).getAttribute('aria-checked')).toBe('false')
    expect(screen.getByRole('radio', { name: 'Semua' }).getAttribute('aria-checked')).toBe('false')
    // Roving tabindex: hanya segmen aktif berhenti di urutan Tab.
    expect(segmen7.getAttribute('tabindex')).toBe('0')
    expect(screen.getByRole('radio', { name: '30 hari' }).getAttribute('tabindex')).toBe('-1')
  })

  it('urutan: periode → volume → workout/set → grafik → workout terakhir (§6.2, revisi 24 Des)', async () => {
    renderDashboard()

    const periode = screen.getByRole('radiogroup', { name: 'Periode ringkasan' })
    const volume = screen.getByText('3.240 kg')
    const workout = screen.getByText('Workout', { selector: 'p' })
    const aktivitas = await screen.findByRole('region', { name: 'Aktivitas' })
    const volumeChart = await screen.findByRole('region', { name: 'Volume per hari' })
    const daftar = screen.getByRole('region', { name: 'Workout terakhir' })

    expect(sebelum(periode, volume)).toBe(true)
    expect(sebelum(volume, workout)).toBe(true)
    expect(sebelum(workout, aktivitas)).toBe(true)
    expect(sebelum(aktivitas, volumeChart)).toBe(true)
    expect(sebelum(volumeChart, daftar)).toBe(true)
  })

  it('kartu: TOTAL VOLUME 3.240 kg tanpa helper "dari N workout" (revisi user), Workout 4, Set 38', () => {
    renderDashboard()

    expect(screen.getByText('TOTAL VOLUME')).toBeTruthy()
    expect(screen.getByText('3.240 kg')).toBeTruthy()
    // Helper "dari N workout" dihapus — jumlah workout ada di kartu
    // "Workout" (revisi user 21 Des 2026).
    expect(screen.queryByText(/dari \d+ workout/)).toBeNull()
    expect(screen.getByText('Workout', { selector: 'p' }).parentElement?.textContent).toContain('4')
    expect(screen.getByText('Set', { selector: 'p' }).parentElement?.textContent).toContain('38')
  })

  it('daftar: "Workout terakhir" + Lihat semua → History; klik item → detail', async () => {
    renderDashboard()

    expect(screen.getByText('Push Day')).toBeTruthy()
    expect(screen.getByText('Pull Day')).toBeTruthy()
    // Chip Volume angka polos — satuan di label (revisi poin 2).
    expect(screen.getByText('1.700')).toBeTruthy()

    const lihatSemua = screen.getByRole('link', { name: 'Lihat semua' })
    expect(lihatSemua.getAttribute('href')).toBe('/history')

    fireEvent.click(screen.getByRole('link', { name: /Push Day/ }))
    expect(await screen.findByText('DETAIL_s1')).toBeTruthy()
  })

  it('chip SAMA besar semua — LEBAR_CHIP 80px di ketiga chip (revisi 25 Des)', () => {
    renderDashboard()

    // Konstanta LEBAR_CHIP yang sama → ketiga chip identik.
    // selector 'span' → hanya chip (bukan label kartu "Set").
    expect(
      screen
        .getAllByText('Volume (kg)', { selector: 'span' })
        .map((e) => (e.parentElement as HTMLElement).style.minWidth),
    ).toEqual(['80px', '80px', '80px'])
    expect(
      screen
        .getAllByText('Exercise', { selector: 'span' })
        .map((e) => (e.parentElement as HTMLElement).style.minWidth),
    ).toEqual(['80px', '80px', '80px'])
    expect(
      screen
        .getAllByText('Set', { selector: 'span' })
        .map((e) => (e.parentElement as HTMLElement).style.minWidth),
    ).toEqual(['80px', '80px', '80px'])
  })

  it('maksimal 3 item walau data lebih banyak (revisi user 24 Des 2026)', () => {
    h.useHistory.mockReturnValue(
      stateList({
        items: Array.from({ length: 7 }, (_, i) =>
          sesi(`x${i}`, `Workout ${i}`, '2026-12-18'),
        ),
        hasMore: false,
      }),
    )

    renderDashboard()

    const item = screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/workout/'))
    expect(item).toHaveLength(3)
  })

  it('kartu ringkasan TIDAK interaktif — hanya Lihat semua yang dapat diklik (AC)', () => {
    renderDashboard()

    const kartuHero = screen.getByText('3.240 kg').closest('div')!
    expect(within(kartuHero).queryByRole('button')).toBeNull()
    expect(within(kartuHero).queryByRole('link')).toBeNull()

    const kartuWorkout = screen.getByText('Workout', { selector: 'p' }).closest('div')!
    expect(within(kartuWorkout).queryByRole('button')).toBeNull()
    expect(within(kartuWorkout).queryByRole('link')).toBeNull()
  })
})

describe('DashboardPage — helper periode (T3-05)', () => {
  it('periode 7 → rentang AKTUAL "13–19 Des 2026" (bukan label kabur)', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 19, 12, 0, 0))

    renderDashboard()

    expect(screen.getByText('13–19 Des 2026')).toBeTruthy()
  })

  it("'Semua' → helper 'Sejak workout pertama' + cakupan di hero; TANPA rentang palsu", () => {
    const sAll = stateRingkasan(
      ringkasan({ period: 'all', sessionCount: 40, setCount: 90, volume: 9999 }),
    )
    const s7 = stateRingkasan(ringkasan())
    h.useDashboard.mockImplementation((p: DashboardPeriod) =>
      p === 'all' ? sAll : s7,
    )

    renderDashboard()
    fireEvent.click(screen.getByRole('radio', { name: 'Semua' }))

    expect(h.useDashboard).toHaveBeenLastCalledWith('all')
    // Tanpa filter tanggal (§9.2 — seluruh riwayat).
    expect(h.useHistory).toHaveBeenLastCalledWith({ limit: 3, offset: 0 })
    expect(screen.getByText('Sejak workout pertama')).toBeTruthy()
    expect(screen.getByText('9.999 kg')).toBeTruthy()
    // Helper "dari 40 workout · seluruh riwayat" dihapus (revisi user).
    expect(screen.queryByText(/dari \d+ workout/)).toBeNull()
    // Rentang tanggal palsu tidak ada (AC).
    expect(screen.queryByText(/\d+–\d+ \w+ \d{4}/)).toBeNull()
  })
})

describe('DashboardPage — state kosong, banner & error (T3-05)', () => {
  it('total data 0 → empty besar "Belum ada workout" + Mulai Workout Pertama', async () => {
    h.useDashboard.mockReturnValue(
      stateRingkasan(
        ringkasan({ sessionCount: 0, setCount: 0, volume: null, hasAnyData: false, hasDataInPeriod: false }),
      ),
    )
    h.useHistory.mockReturnValue(stateList({ items: [], hasMore: false }))

    renderDashboard()

    expect(screen.getByText('Belum ada workout')).toBeTruthy()
    expect(
      screen.getByText('Catat latihan pertama Anda untuk melihat ringkasan dan progres.'),
    ).toBeTruthy()
    expect(screen.queryByText('TOTAL VOLUME')).toBeNull() // tanpa kartu

    fireEvent.click(screen.getByRole('button', { name: 'Mulai Workout Pertama' }))
    expect(await screen.findByText('EDITOR_WORKOUT_BARU')).toBeTruthy()
  })

  it("'Semua' tanpa data → empty besar, BUKAN banner periode kosong (§6.2)", () => {
    const sKosong = stateRingkasan(
      ringkasan({ period: 'all', sessionCount: 0, setCount: 0, volume: null, hasAnyData: false, hasDataInPeriod: false }),
    )
    h.useDashboard.mockReturnValue(sKosong)
    h.useHistory.mockReturnValue(stateList({ items: [], hasMore: false }))

    renderDashboard()
    fireEvent.click(screen.getByRole('radio', { name: 'Semua' }))

    expect(screen.getByText('Belum ada workout')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull() // tanpa banner
  })

  it('periode 7 kosong tapi ada data lama → banner + Tampilkan semua + Lihat semua di History', () => {
    h.useDashboard.mockReturnValue(
      stateRingkasan(
        ringkasan({ sessionCount: 0, setCount: 0, volume: null, hasDataInPeriod: false }),
      ),
    )
    h.useHistory.mockReturnValue(stateList({ items: [], hasMore: false }))

    renderDashboard()

    // Banner, bukan empty besar.
    expect(screen.queryByText('Belum ada workout')).toBeNull()
    const banner = screen.getByRole('alert')
    expect(banner.textContent).toContain('Tidak ada workout dalam 7 hari terakhir.')
    expect(
      within(banner).getByRole('link', { name: 'Lihat semua di History' }).getAttribute('href'),
    ).toBe('/history')

    // Kartu 0 tetap tampil (0 sah §6.2) — Workout & Set sama-sama 0.
    expect(screen.getAllByText('0', { selector: 'p' })).toHaveLength(2)

    // Aksi "Tampilkan semua" → pindah ke periode 'all'.
    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan semua' }))
    expect(h.useDashboard).toHaveBeenLastCalledWith('all')
  })

  it('volume semua bodyweight → N/A + helper, bukan "0 kg" (§7.1)', () => {
    h.useDashboard.mockReturnValue(
      stateRingkasan(ringkasan({ volume: null })),
    )

    renderDashboard()

    // `N/A` juga muncul di item bodyweight — targetkan kartu (p).
    expect(screen.getByText('N/A', { selector: 'p' })).toBeTruthy()
    expect(screen.getByText('Tidak ada beban eksternal tercatat.')).toBeTruthy()
    expect(screen.queryByText('0 kg')).toBeNull()
    expect(screen.queryByText(/dari 4 workout/)).toBeNull()
  })

  it('truncated (cap 5.000) → banner batas §8.4', () => {
    h.useDashboard.mockReturnValue(
      stateRingkasan(ringkasan({ period: 'all', truncated: true })),
    )

    renderDashboard()

    expect(screen.getByText('Ringkasan memuat 5.000 workout terbaru.')).toBeTruthy()
  })

  it('error memuat → banner pesan ramah + Coba lagi → refetch', () => {
    const s = stateRingkasan(null, {
      loading: false,
      error: new AppError('network', 'Koneksi bermasalah.'),
    })
    h.useDashboard.mockReturnValue(s)

    renderDashboard()

    expect(screen.getByRole('alert').textContent).toContain('Koneksi bermasalah.')
    expect(screen.queryByText('Belum ada workout')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(s.refetch).toHaveBeenCalledTimes(1)
  })

  it('loading awal → skeleton gate 300 ms (§11.3); sebelum itu tanpa konten', () => {
    vi.useFakeTimers()
    h.useDashboard.mockReturnValue(stateRingkasan(null))
    h.useHistory.mockReturnValue(stateList(null))

    renderDashboard()

    // Belum ada kartu, empty, maupun skeleton sebelum 300 ms.
    expect(screen.queryByText('3.240 kg')).toBeNull()
    expect(screen.queryByText('Belum ada workout')).toBeNull()
    expect(document.querySelector('.animate-pulse')).toBeNull()

    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(document.querySelector('.animate-pulse')).not.toBeNull()
    expect(document.querySelector('[aria-hidden="true"].animate-pulse')).not.toBeNull()
  })

  it('ringkasan sukses + daftar gagal → angka tetap + banner Coba lagi di area daftar (§11.8, T3-08)', () => {
    const refetchDaftar = vi.fn()
    h.useDashboard.mockReturnValue(stateRingkasan(ringkasan()))
    h.useHistory.mockReturnValue(
      stateList(null, {
        loading: false,
        error: new AppError('network', 'Koneksi bermasalah.'),
        refetch: refetchDaftar,
      }),
    )

    renderDashboard()

    // Data yang ada TETAP tampil (angka ringkasan sukses) — §11.8
    // baris 1: "tampilkan data yang ada + banner error di bawah/
    // atas daftar".
    expect(screen.getByText('3.240 kg')).toBeTruthy()

    // Banner ATAS khusus ringkasan → tidak ada; kegagalan daftar
    // tampil sebagai banner di area "Workout terakhir" saja.
    const banner = screen.getByRole('alert')
    expect(banner.textContent).toContain('Koneksi bermasalah.')
    const section = screen.getByRole('region', { name: 'Workout terakhir' })
    expect(section.contains(banner)).toBe(true)

    fireEvent.click(within(banner).getByRole('button', { name: 'Coba lagi' }))
    expect(refetchDaftar).toHaveBeenCalledTimes(1)
  })

  it('Coba lagi ringkasan → banner TETAP tampil selama retry + tombol loading (§11.9, T3-08)', () => {
    const refetch = vi.fn()
    h.useDashboard.mockReturnValue(
      stateRingkasan(null, {
        loading: false,
        error: new AppError('network', 'Koneksi bermasalah.'),
        refetch,
      }),
    )
    h.useHistory.mockReturnValue(stateList(null, { loading: false }))

    // Pohon BARU tiap render ulang — elemen identik di-bail-out React.
    const buatPohon = () => (
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/history" element={<div>HALAMAN_HISTORY</div>} />
          <Route path="/workout/new" element={<div>EDITOR_WORKOUT_BARU</div>} />
          <Route path="/workout/:id" element={<DetailDummy />} />
        </Routes>
      </MemoryRouter>
    )
    const { rerender } = render(buatPohon())
    expect(screen.getByRole('alert').textContent).toContain('Koneksi bermasalah.')

    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(refetch).toHaveBeenCalledTimes(1)

    // useAsync masuk loading dan menghapus error — banner menahan
    // pesan lama dengan tombol loading, bukan menghilang (§11.9).
    h.useDashboard.mockReturnValue(stateRingkasan(null, { loading: true }))
    rerender(buatPohon())

    expect(screen.getByRole('alert').textContent).toContain('Koneksi bermasalah.')
    expect(screen.getByRole('button', { name: 'Coba lagi' }).getAttribute('aria-busy')).toBe(
      'true',
    )

    // Retry sukses → banner hilang, angka tampil.
    h.useDashboard.mockReturnValue(stateRingkasan(ringkasan()))
    rerender(buatPohon())
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('3.240 kg')).toBeTruthy()
  })

  it('ringkasan tiba lebih dulu → skeleton daftar gate 300 ms (§11.3, T3-08)', () => {
    vi.useFakeTimers()
    h.useDashboard.mockReturnValue(stateRingkasan(ringkasan()))
    h.useHistory.mockReturnValue(stateList(null)) // daftar masih loading

    renderDashboard()

    // Angka langsung tampil; skeleton daftar belum sebelum 300 ms
    // (respons cepat tidak berkedip — keputusan T3-05 yang kini
    // berlaku juga untuk skeleton daftar). Fallback lazy chunk
    // grafik boleh tampil lebih dulu — yang digate adalah skeleton
    // DAFTAR di dalam region "Workout terakhir".
    expect(screen.getByText('3.240 kg')).toBeTruthy()
    const daftar = screen.getByRole('region', { name: 'Workout terakhir' })
    expect(daftar.querySelector('.animate-pulse')).toBeNull()

    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(document.querySelector('.animate-pulse')).not.toBeNull()
    vi.useRealTimers()
  })
})

describe('DashboardPage — keyboard & pergantian periode (T3-05)', () => {
  it('ArrowRight pindah ke 30 hari (aria-checked + fokus); ArrowLeft memutar ke Semua', () => {
    renderDashboard()

    fireEvent.keyDown(screen.getByRole('radio', { name: '7 hari' }), { key: 'ArrowRight' })
    expect(screen.getByRole('radio', { name: '30 hari' }).getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: '30 hari' }))

    fireEvent.keyDown(screen.getByRole('radio', { name: '30 hari' }), { key: 'ArrowLeft' })
    expect(screen.getByRole('radio', { name: '7 hari' }).getAttribute('aria-checked')).toBe('true')

    fireEvent.keyDown(screen.getByRole('radio', { name: '7 hari' }), { key: 'ArrowLeft' })
    expect(screen.getByRole('radio', { name: 'Semua' }).getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Semua' }))
  })

  it('ganti periode → angka & daftar periode LAMA disembunyikan (bukan data baru)', () => {
    const s7 = stateRingkasan(ringkasan())
    const l7 = stateList(LIST_A)
    const sMuat = stateRingkasan(null)
    const lMuat = stateList(null)
    h.useDashboard.mockImplementation((p: DashboardPeriod) => (p === 7 ? s7 : sMuat))
    // DashboardPage memanggil useDashboard SEBELUM useHistory pada
    // render yang sama → argumen periode terakhir tersedia.
    h.useHistory.mockImplementation(() =>
      h.useDashboard.mock.calls.at(-1)?.[0] === 7 ? l7 : lMuat,
    )

    renderDashboard()
    expect(screen.getByText('Push Day')).toBeTruthy()
    expect(screen.getByText('3.240 kg')).toBeTruthy()

    fireEvent.click(screen.getByRole('radio', { name: '30 hari' }))

    // Data periode lama tidak pernah disajikan sebagai data baru.
    expect(screen.queryByText('Push Day')).toBeNull()
    expect(screen.queryByText('3.240 kg')).toBeNull()
    expect(h.useDashboard).toHaveBeenLastCalledWith(30)
    expect(h.useHistory).toHaveBeenLastCalledWith(
      expect.objectContaining({ limit: 3, offset: 0 }),
    )
  })
})

describe('DashboardPage — grafik (revisi user 24 Des 2026)', () => {
  it('dua kartu grafik tampil SEBELUM "Workout terakhir" + legenda seri', async () => {
    renderDashboard()

    const aktivitas = await screen.findByRole('region', { name: 'Aktivitas' })
    const volume = await screen.findByRole('region', { name: 'Volume per hari' })
    const daftar = screen.getByRole('region', { name: 'Workout terakhir' })

    expect(sebelum(volume, daftar)).toBe(true)
    expect(aktivitas.querySelector('h2')?.textContent).toBe('Aktivitas')

    // Legenda seri memakai token warna baru (§9.7).
    expect(volume.textContent).toContain('Weight training')
    expect(volume.textContent).toContain('Calisthenics')
    // Ada sesi tanpa load (s2) + sesi ber-beban → legenda penanda.
    expect(volume.textContent).toContain('Tanpa beban')
  })

  it('periode kosong → grafik TETAP tampil dengan catatan + banner (keputusan user)', async () => {
    h.useDashboard.mockReturnValue(
      stateRingkasan(
        ringkasan({ sessionCount: 0, setCount: 0, volume: null, hasDataInPeriod: false, items: [] }),
      ),
    )
    h.useHistory.mockReturnValue(stateList({ items: [], hasMore: false }))

    renderDashboard()

    const aktivitas = await screen.findByRole('region', { name: 'Aktivitas' })
    const volume = await screen.findByRole('region', { name: 'Volume per hari' })
    expect(aktivitas.textContent).toContain('Belum ada workout pada periode ini.')
    expect(volume.textContent).toContain('Belum ada workout pada periode ini.')

    // Banner periode (§6.2) tetap tampil bersama grafik.
    expect(screen.getByRole('alert').textContent).toContain(
      'Tidak ada workout dalam 7 hari terakhir.',
    )
  })

  it('seluruh sesi tanpa beban → catatan N/A, bukan batang/label 0 kg (§7.1)', async () => {
    h.useDashboard.mockReturnValue(
      stateRingkasan(
        ringkasan({
          volume: null,
          items: [sesi('s1', 'Push Day', '2026-12-18', { volume: null })],
        }),
      ),
    )

    renderDashboard()

    const volume = await screen.findByRole('region', { name: 'Volume per hari' })
    expect(volume.textContent).toContain('Tidak ada beban eksternal tercatat.')
    expect(volume.textContent).not.toContain('0 kg')
  })

  it('total data 0 → empty besar, grafik TIDAK tampil', async () => {
    h.useDashboard.mockReturnValue(
      stateRingkasan(
        ringkasan({
          sessionCount: 0,
          setCount: 0,
          volume: null,
          hasAnyData: false,
          hasDataInPeriod: false,
          items: [],
        }),
      ),
    )
    h.useHistory.mockReturnValue(stateList({ items: [], hasMore: false }))

    renderDashboard()

    expect(await screen.findByText('Belum ada workout')).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Aktivitas' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Volume per hari' })).toBeNull()
  })
})
