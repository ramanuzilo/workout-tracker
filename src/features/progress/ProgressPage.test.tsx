// ============================================================
// EVOLTRA — uji ProgressPage / P07 (UI_UX_SPEC.md §6.8, §9.3,
// TECH_SPEC.md §8.9 Progress, backlog T3-07)
//
// `useProgress` + `useExercises` di-mock: halaman diuji perilaku
// UI — urutan keputusan (pilih exercise → metrik → grafik → tabel),
// 3 empty state, banner error + Coba lagi, keyboard segmented, dan
// skeleton loading. Perilaku data hook sudah diuji di
// `hooks/useProgress.test.ts` + `__tests__/progress-entries.test.ts`
// (T3-06); perilaku picker di `ExercisePicker.test.tsx` (T2-02).
//
// Penting: mock hook harus mengembalikan objek STABIL per argumen
// (cache per exerciseId/filters) — objek baru tiap panggilan membuat
// efek identitas berputar (pelajaran T3-02/T3-05).
//
// Chart butuh ukuran layout di jsdom → shim `src/test/chart-jsdom.ts`
// dipasang di beforeEach dan dibongkar di afterEach.
// ============================================================

import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import type { AsyncState } from '@/hooks/useAsync'
import type { Exercise, ProgressPoint } from '@/types/domain'
import { bongkarUkuranChart, pasangUkuranChart } from '@/test/chart-jsdom'

const h = vi.hoisted(() => ({
  useProgress: vi.fn(),
  useExercises: vi.fn(),
  /** `track` analytics (T4-08) — progress_viewed saat mount. */
  track: vi.fn(),
  /** `getPerformedExerciseIds` (revisi T4-12 #7) — pemisahan picker. */
  pernah: vi.fn(),
}))

vi.mock('@/hooks/useProgress', () => ({
  useProgress: h.useProgress,
  default: h.useProgress,
}))
vi.mock('@/hooks/useExercises', () => ({ useExercises: h.useExercises }))
vi.mock('@/lib/analytics', () => ({ track: h.track }))
vi.mock('./api', () => ({ getPerformedExerciseIds: h.pernah }))

import { ProgressPage } from './ProgressPage'

const BENCH: Exercise = {
  id: 'e-bench',
  name: 'Bench Press',
  category: 'weight_training',
  trackingType: 'weighted',
  isCustom: false,
}

const SQUAT: Exercise = {
  id: 'e-squat',
  name: 'Squat',
  category: 'weight_training',
  trackingType: 'weighted',
  isCustom: true,
}

const DIPS: Exercise = {
  id: 'e-dips',
  name: 'Dips',
  category: 'calisthenics',
  trackingType: 'bodyweight',
  isCustom: false,
}

const DAFTAR: Exercise[] = [BENCH, SQUAT, DIPS]

function titik(date: string, topWeight: number | null, totalReps: number): ProgressPoint {
  return { date, topWeight, totalReps }
}

/** Tiga sesi weighted — terurut tanggal naik (§7.2). */
const TIGA: ProgressPoint[] = [
  titik('2026-11-10', 50, 30),
  titik('2026-12-03', 60, 36),
  titik('2026-12-05', 62.5, 40),
]

const STATE_KOSONG: AsyncState<ProgressPoint[]> = {
  data: null,
  loading: false,
  error: null,
  refetch: vi.fn(),
}

function stateProgres(
  data: ProgressPoint[] | null,
  over: Partial<AsyncState<ProgressPoint[]>> = {},
): AsyncState<ProgressPoint[]> {
  return { data, loading: data === null, error: null, refetch: vi.fn(), ...over }
}

/** Hasil per exerciseId — objek STABIL selama satu test. */
let progresPerId: Record<string, AsyncState<ProgressPoint[]>> = {}

/** Cache hasil useExercises per kombinasi filter (objek stabil). */
const cacheLatih = new Map<string, AsyncState<Exercise[]>>()

function renderProgress() {
  return render(
    <MemoryRouter initialEntries={['/progress']}>
      <Routes>
        <Route path="/progress" element={<ProgressPage />} />
        <Route path="/workout/new" element={<div>EDITOR_WORKOUT_BARU</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

/** Buka selector lalu pilih exercise bernama `nama` (via sheet). */
async function pilihExercise(user: ReturnType<typeof userEvent.setup>, nama: string) {
  await user.click(screen.getByRole('button', { name: /^Exercise/ }))
  const dialog = await screen.findByRole('dialog', { name: 'Pilih exercise' })
  await user.click(within(dialog).getByRole('button', { name: new RegExp(nama) }))
}

beforeEach(() => {
  vi.clearAllMocks()
  pasangUkuranChart()
  progresPerId = {}
  cacheLatih.clear()
  // Default: Bench Press pernah dilakukan, lainnya belum → terbagi.
  h.pernah.mockResolvedValue(new Set(['e-bench']))

  h.useProgress.mockImplementation((id: string | null) => progresPerId[id ?? ''] ?? STATE_KOSONG)
  h.useExercises.mockImplementation(
    (filters: { search?: string; category?: string } = {}) => {
      const key = JSON.stringify(filters)
      const ada = cacheLatih.get(key)
      if (ada) return ada
      const q = filters.search?.toLowerCase() ?? ''
      const hasil = DAFTAR.filter(
        (e) =>
          (!q || e.name.toLowerCase().includes(q)) &&
          (!filters.category || e.category === filters.category),
      )
      const baru: AsyncState<Exercise[]> = {
        data: hasil,
        loading: false,
        error: null,
        refetch: vi.fn(),
      }
      cacheLatih.set(key, baru)
      return baru
    },
  )
})

afterEach(() => {
  bongkarUkuranChart()
  vi.useRealTimers()
})

describe('ProgressPage — belum pilih exercise (§6.8 state 1)', () => {
  it('empty state + CTA; segmented & chart belum dirender (urutan §9.3)', () => {
    renderProgress()

    expect(screen.getByRole('heading', { level: 1, name: 'Progress' })).toBeTruthy()
    expect(h.useProgress).toHaveBeenCalledWith(null)

    expect(
      screen.getByRole('heading', { level: 2, name: 'Pilih exercise untuk melihat progres' }),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Pilih Exercise' })).toBeTruthy()

    // Sebelum exercise dipilih: tidak ada metrik (urutan 1→2) dan
    // tidak ada chart (§9.3 "chart tidak dirender").
    expect(screen.queryByRole('radiogroup')).toBeNull()
    expect(document.querySelector('svg.recharts-surface')).toBeNull()
    expect(document.querySelector('table')).toBeNull()
  })
})

describe('ProgressPage — memilih exercise & chart (T3-07)', () => {
  it('nama + kategori muncul di selector, Weight default, chart tampil, fokus kembali', async () => {
    const user = userEvent.setup()
    progresPerId = { [BENCH.id]: stateProgres(TIGA) }
    renderProgress()

    await pilihExercise(user, 'Bench Press')

    // Nama exercise terlihat DAN terbaca screen reader (aria-labelledby).
    const selector = await screen.findByRole('button', { name: 'Exercise Bench Press' })
    expect(selector.textContent).toContain('Weight training')
    expect(document.activeElement).toBe(selector)

    // Data diambil untuk exercise terpilih saja (§4.3 — tidak mencampur).
    expect(h.useProgress).toHaveBeenLastCalledWith(BENCH.id)

    // Segmented: Weight default aktif, Reps tidak (§6.8/§9.3).
    const weight = await screen.findByRole('radio', { name: 'Weight' })
    expect(weight.getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: 'Reps' }).getAttribute('aria-checked')).toBe('false')
    expect(weight.getAttribute('tabindex')).toBe('0')
    expect(screen.getByRole('radio', { name: 'Reps' }).getAttribute('tabindex')).toBe('-1')

    // Chart (region berlabel judul metrik) + tabel alternatif.
    expect(await screen.findByRole('region', { name: 'Beban tertinggi per sesi' })).toBeTruthy()
    expect(document.querySelector('svg.recharts-surface')).not.toBeNull()
    expect(document.querySelector('table')).not.toBeNull()
  })

  it('ganti metrik mempertahankan exercise; ganti exercise mempertahankan metrik', async () => {
    const user = userEvent.setup()
    progresPerId = { [BENCH.id]: stateProgres(TIGA), [SQUAT.id]: stateProgres(TIGA) }
    renderProgress()
    await pilihExercise(user, 'Bench Press')

    await user.click(screen.getByRole('radio', { name: 'Reps' }))
    expect(screen.getByRole('radio', { name: 'Reps' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('region', { name: 'Total reps per sesi' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Exercise Bench Press' })).toBeTruthy()

    // Ganti exercise → metrik Reps tetap terpilih (§9.3).
    await pilihExercise(user, 'Squat')
    expect(await screen.findByRole('button', { name: 'Exercise Squat' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Reps' }).getAttribute('aria-checked')).toBe('true')
    expect(h.useProgress).toHaveBeenLastCalledWith(SQUAT.id)
  })

  it('ArrowRight pindah metrik + fokus ikut; memutar di ujung (§12.3)', async () => {
    const user = userEvent.setup()
    progresPerId = { [BENCH.id]: stateProgres(TIGA) }
    renderProgress()
    await pilihExercise(user, 'Bench Press')

    const weight = screen.getByRole('radio', { name: 'Weight' })
    fireEvent.keyDown(weight, { key: 'ArrowRight' })
    expect(screen.getByRole('radio', { name: 'Reps' }).getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Reps' }))

    // Dari ujung kanan → memutar kembali ke Weight (tidak macet).
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Reps' }), { key: 'ArrowRight' })
    expect(screen.getByRole('radio', { name: 'Weight' }).getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Weight' }))
  })
})

describe('ProgressPage — empty state & error (§6.8 state 2–3, §11.8)', () => {
  it('exercise tanpa data → "Belum ada data" + Mulai Workout → editor', async () => {
    const user = userEvent.setup()
    progresPerId = { [BENCH.id]: stateProgres([]) }
    renderProgress()
    await pilihExercise(user, 'Bench Press')

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Belum ada data untuk Bench Press.' }),
    ).toBeTruthy()
    expect(document.querySelector('svg.recharts-surface')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Mulai Workout' }))
    expect(await screen.findByText('EDITOR_WORKOUT_BARU')).toBeTruthy()
  })

  it('satu titik → chart tampil + catatan "butuh minimal 2 sesi"', async () => {
    const user = userEvent.setup()
    progresPerId = { [BENCH.id]: stateProgres([titik('2026-12-05', 62.5, 40)]) }
    renderProgress()
    await pilihExercise(user, 'Bench Press')

    expect(await screen.findByText('Butuh minimal 2 sesi untuk melihat tren.')).toBeTruthy()
    expect(document.querySelector('svg.recharts-surface')).not.toBeNull()
  })

  it('bodyweight pada metrik Weight → catatan N/A, bukan sumbu kosong; tabel tetap ada', async () => {
    const user = userEvent.setup()
    progresPerId = {
      [DIPS.id]: stateProgres([titik('2026-12-05', null, 40), titik('2026-12-12', null, 45)]),
    }
    renderProgress()
    await pilihExercise(user, 'Dips')

    expect(await screen.findByTestId('chart-tanpa-beban')).toBeTruthy()
    expect(document.querySelector('svg.recharts-surface')).toBeNull()
    expect(screen.getByRole('table')).not.toBeNull()

    // Ringkasan jujur: — , bukan 0 kg (D19).
    expect(nilaiRingkasan('Terakhir')).toBe('—')

    // Pindah ke Reps → data ada → chart tampil.
    await user.click(screen.getByRole('radio', { name: 'Reps' }))
    expect(document.querySelector('svg.recharts-surface')).not.toBeNull()
    expect(screen.queryByTestId('chart-tanpa-beban')).toBeNull()
  })

  it('error → banner + Coba lagi; pilihan exercise dan data tetap (§11.8)', async () => {
    const user = userEvent.setup()
    const refetch = vi.fn()
    progresPerId = {
      [BENCH.id]: stateProgres(TIGA, {
        error: new AppError('network', 'Gagal memuat progres.'),
        refetch,
      }),
    }
    renderProgress()
    await pilihExercise(user, 'Bench Press')

    const banner = await screen.findByRole('alert')
    expect(banner.textContent).toContain('Gagal memuat progres.')
    // Tidak ada kode error mentah (§11.5).
    expect(banner.textContent).not.toContain('PGRST')

    await user.click(within(banner).getByRole('button', { name: 'Coba lagi' }))
    expect(refetch).toHaveBeenCalledTimes(1)

    // Pilihan exercise & data yang sudah tampil dipertahankan.
    expect(screen.getByRole('button', { name: 'Exercise Bench Press' })).toBeTruthy()
    expect(document.querySelector('svg.recharts-surface')).not.toBeNull()
  })

  it('Coba lagi → banner TETAP tampil selama retry + tombol loading (§11.9, T3-08)', async () => {
    const user = userEvent.setup()
    const refetch = vi.fn()
    progresPerId = {
      [BENCH.id]: stateProgres(TIGA, {
        error: new AppError('network', 'Gagal memuat progres.'),
        refetch,
      }),
    }

    // Pohon BARU tiap render ulang — elemen identik di-bail-out React.
    const buatPohon = () => (
      <MemoryRouter initialEntries={['/progress']}>
        <Routes>
          <Route path="/progress" element={<ProgressPage />} />
          <Route path="/workout/new" element={<div>EDITOR_WORKOUT_BARU</div>} />
        </Routes>
      </MemoryRouter>
    )
    const { rerender } = render(buatPohon())
    await pilihExercise(user, 'Bench Press')

    const banner = screen.getByRole('alert')
    expect(banner.textContent).toContain('Gagal memuat progres.')

    await user.click(within(banner).getByRole('button', { name: 'Coba lagi' }))
    expect(refetch).toHaveBeenCalledTimes(1)

    // useAsync masuk loading dan menghapus error — banner menahan
    // pesan lama dengan tombol loading, bukan menghilang (§11.9).
    progresPerId = { [BENCH.id]: stateProgres(null) }
    rerender(buatPohon())

    expect(screen.getByRole('alert').textContent).toContain('Gagal memuat progres.')
    expect(screen.getByRole('button', { name: 'Coba lagi' }).getAttribute('aria-busy')).toBe(
      'true',
    )

    // Retry sukses → banner hilang, chart & ringkasan tampil.
    progresPerId = { [BENCH.id]: stateProgres(TIGA) }
    rerender(buatPohon())
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('region', { name: 'Beban tertinggi per sesi' })).toBeTruthy()
  })
})

describe('ProgressPage — tabel alternatif (§9.6)', () => {
  it('ringkasan <details> native + tabel terbaru dulu + penanda metrik aktif', async () => {
    const user = userEvent.setup()
    progresPerId = { [BENCH.id]: stateProgres(TIGA) }
    renderProgress()
    await pilihExercise(user, 'Bench Press')

    // Disclosure native → bisa dibuka dengan keyboard (Space/Enter).
    const summary = await screen.findByText('Lihat data tabel')
    expect(summary.tagName).toBe('SUMMARY')

    const table = screen.getByRole('table')
    // caption sr-only menjelaskan metrik aktif untuk screen reader.
    expect(table.querySelector('caption')?.textContent).toContain('Metrik aktif: Weight')

    const baris = within(table).getAllByRole('row')
    expect(baris.length).toBe(1 + TIGA.length) // header + 3 data

    // Terbaru dulu (5 Des) → terlama (10 Nov) — mengikuti contoh §6.8.
    const sel = within(table).getAllByRole('rowheader')
    expect(sel.map((s) => s.textContent)).toEqual([
      '5 Des 2026',
      '3 Des 2026',
      '10 Nov 2026',
    ])

    // Satuan pada kolom weight; kolom reps angka polos.
    expect(within(table).getByText('62,5 kg')).toBeTruthy()
    expect(within(table).getByText('40')).toBeTruthy()

    // Penanda kolom metrik aktif untuk screen reader.
    expect(within(table).getByText('(metrik aktif)')).toBeTruthy()
  })
})

describe('ProgressPage — filter rentang (revisi poin 4, 25 Des 2026)', () => {
  it('ikon di ujung kanan judul chart → panel floating → Terapkan → tabel ikut terfilter', async () => {
    progresPerId[BENCH.id] = stateProgres(TIGA)
    const user = userEvent.setup()
    renderProgress()
    await pilihExercise(user, 'Bench Press')

    // Sebelum filter: 3 tanggal di tabel.
    expect(screen.getByText('10 Nov 2026')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Filter rentang tanggal' }))
    const panel = screen.getByRole('dialog', { name: 'Filter rentang tanggal' })
    fireEvent.change(within(panel).getByLabelText(/^Dari/), {
      target: { value: '2026-12-01' },
    })
    fireEvent.change(within(panel).getByLabelText(/^Sampai/), {
      target: { value: '2026-12-31' },
    })
    await user.click(within(panel).getByRole('button', { name: 'Terapkan' }))

    // 10 Nov keluar dari rentang; tanggal Des tetap.
    expect(screen.queryByText('10 Nov 2026')).toBeNull()
    expect(screen.getByText('3 Des 2026')).toBeTruthy()
    expect(screen.getByText('5 Des 2026')).toBeTruthy()
  })

  it('tombol Reset pada panel mengembalikan semua tanggal (revisi 25 Des)', async () => {
    progresPerId[BENCH.id] = stateProgres(TIGA)
    const user = userEvent.setup()
    renderProgress()
    await pilihExercise(user, 'Bench Press')

    // Pasang filter Des saja → 10 Nov hilang.
    await user.click(screen.getByRole('button', { name: 'Filter rentang tanggal' }))
    const panel = screen.getByRole('dialog', { name: 'Filter rentang tanggal' })
    fireEvent.change(within(panel).getByLabelText(/^Dari/), {
      target: { value: '2026-12-01' },
    })
    await user.click(within(panel).getByRole('button', { name: 'Terapkan' }))
    expect(screen.queryByText('10 Nov 2026')).toBeNull()

    // Reset → filter dibuang, semua tanggal tampil lagi.
    await user.click(screen.getByRole('button', { name: 'Filter rentang tanggal' }))
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    expect(screen.queryByRole('dialog', { name: 'Filter rentang tanggal' })).toBeNull()
    expect(screen.getByText('10 Nov 2026')).toBeTruthy()
  })

  it('rentang tanpa data → catatan + "Tampilkan semua tanggal" memulihkan', async () => {
    progresPerId[BENCH.id] = stateProgres(TIGA)
    const user = userEvent.setup()
    renderProgress()
    await pilihExercise(user, 'Bench Press')

    await user.click(screen.getByRole('button', { name: 'Filter rentang tanggal' }))
    const panel = screen.getByRole('dialog', { name: 'Filter rentang tanggal' })
    fireEvent.change(within(panel).getByLabelText(/^Dari/), {
      target: { value: '2027-01-01' },
    })
    await user.click(within(panel).getByRole('button', { name: 'Terapkan' }))

    // Kartu tetap tampil dengan catatan rentang — BUKAN "Belum ada
    // data untuk {exercise}" (datanya ada, di luar rentang).
    expect(screen.getByTestId('chart-tanpa-rentang')).toBeTruthy()
    expect(screen.queryByText(/Belum ada data untuk/)).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Tampilkan semua tanggal' }))
    expect(screen.queryByTestId('chart-tanpa-rentang')).toBeNull()
    expect(screen.getByText('10 Nov 2026')).toBeTruthy()
  })
})

describe('ProgressPage — loading (§9.7, §11.3)', () => {
  it('skeleton bentuk final muncul setelah gate 300 ms; tanpa angka 0 palsu', () => {
    vi.useFakeTimers()
    progresPerId = { [BENCH.id]: stateProgres(null) } // data null → loading
    renderProgress()

    fireEvent.click(screen.getByRole('button', { name: /^Exercise/ }))
    const dialog = screen.getByRole('dialog', { name: 'Pilih exercise' })
    fireEvent.click(within(dialog).getByRole('button', { name: /Bench Press/ }))

    expect(screen.getByRole('button', { name: 'Exercise Bench Press' })).toBeTruthy()
    // Gate 300 ms: respons cepat tidak boleh berkedip (§11.3).
    expect(document.querySelector('.animate-pulse')).toBeNull()

    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(document.querySelector('.animate-pulse')).not.toBeNull()
    expect(document.querySelector('[aria-hidden="true"].animate-pulse')).not.toBeNull()

    // Tanpa data: tidak ada chart dan tidak ada angka 0 palsu.
    expect(document.querySelector('svg.recharts-surface')).toBeNull()
    expect(screen.queryByText('0 kg')).toBeNull()
  })
})

/** Ambil `<dd>` dari ringkasan kartu (parent dt). */
function nilaiRingkasan(label: string): string | null {
  const dt = screen.getByText(label)
  return dt.parentElement?.querySelector('dd')?.textContent ?? null
}

// ============================================================
// Analytics (T4-08, TECH_SPEC §11.2): progress_viewed dicatat
// saat halaman Progress di-mount — sekali per mount, tanpa props.
// ============================================================
describe('ProgressPage — analytics (T4-08)', () => {
  it('mount → progress_viewed (sekali, tanpa props/PII)', () => {
    h.track.mockClear()
    renderProgress()

    expect(h.track).toHaveBeenCalledWith('progress_viewed')
    expect(h.track).toHaveBeenCalledTimes(1)
    expect(h.track.mock.calls[0]).toHaveLength(1)
  })
})

describe('ProgressPage — pemisahan picker (revisi T4-12 #7)', () => {
  it('dua seksi berlabel: pernah di atas, belum di bawah', async () => {
    const user = userEvent.setup()
    renderProgress()
    await user.click(screen.getByRole('button', { name: /^Exercise/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Pilih exercise' })

    const pernah = within(dialog).getByRole('list', { name: 'Pernah dilakukan' })
    const belum = within(dialog).getByRole('list', { name: 'Belum pernah dilakukan' })
    expect(within(pernah).getByRole('button', { name: /Bench Press/ })).toBeTruthy()
    expect(within(pernah).queryByRole('button', { name: /Squat/ })).toBeNull()
    expect(within(belum).getByRole('button', { name: /Squat/ })).toBeTruthy()
    expect(within(belum).getByRole('button', { name: /Dips/ })).toBeTruthy()

    // Urutan DOM: seksi "Pernah dilakukan" sebelum "Belum pernah".
    const judul = within(dialog)
      .getAllByRole('heading', { level: 3 })
      .map((el) => el.textContent)
    expect(judul).toEqual(['Pernah dilakukan', 'Belum pernah dilakukan'])
  })

  it('query pemisahan gagal → satu daftar tanpa label (graceful)', async () => {
    h.pernah.mockRejectedValue(new Error('jaringan'))
    const user = userEvent.setup()
    renderProgress()
    await user.click(screen.getByRole('button', { name: /^Exercise/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Pilih exercise' })

    expect(within(dialog).getByRole('list', { name: 'Daftar exercise' })).toBeTruthy()
    expect(within(dialog).queryByRole('heading', { level: 3 })).toBeNull()
    // Pemilihan tetap berfungsi tanpa pemisahan.
    await user.click(within(dialog).getByRole('button', { name: /Bench Press/ }))
    expect(await screen.findByRole('button', { name: 'Exercise Bench Press' })).toBeTruthy()
  })
})
