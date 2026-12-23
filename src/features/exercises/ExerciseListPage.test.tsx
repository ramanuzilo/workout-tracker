// ============================================================
// EVOLTRA — uji ExerciseListPage / P10 (UI_UX_SPEC.md §6.12,
// backlog T2-03 + T2-05 + T2-06)
//
// useExercises di-mock: halaman diuji perilaku UI (header hitungan,
// filter, empty/error/loading, tombol Tambah → form O07, menu ⋯
// baris custom, hapus O08 + konfirmasi/banner, autofocus desktop)
// — bukan jaringan. Perilaku query (debounce, ilike, ownership)
// sudah diuji di useExercises.test.tsx (T2-01); perilaku form ada
// di ExerciseFormSheet.test.tsx (T2-05); perilaku menu ada di
// ExerciseRowMenu.test.tsx (T2-05/T2-06).
//
// Dua pemanggilan per render: `useExercises()` (hitungan tanpa
// filter) dan `useExercises({search, ownership})` (daftar). Mock
// membedakan keduanya lewat argumen `undefined`.
// ============================================================

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/Toast'
import { AppError } from '@/lib/errors'
import type { AsyncState } from '@/hooks/useAsync'
import type { Exercise } from '@/types/domain'

const h = vi.hoisted(() => ({
  useExercises: vi.fn(),
  isExerciseUsed: vi.fn(),
  createExercise: vi.fn(),
  updateExercise: vi.fn(),
  deleteExercise: vi.fn(),
}))

vi.mock('@/hooks/useExercises', () => ({
  useExercises: h.useExercises,
}))

// Form O07 (T2-05) & hapus O08 (T2-06) memanggil API; jaga agar
// tidak ada jaringan nyata dari test halaman (perilaku API diuji
// di api.test.ts).
import type * as ApiOlahraga from '@/features/exercises/api'

vi.mock('@/features/exercises/api', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiOlahraga>()),
  isExerciseUsed: h.isExerciseUsed,
  createExercise: h.createExercise,
  updateExercise: h.updateExercise,
  deleteExercise: h.deleteExercise,
}))

import { ExerciseListPage } from './ExerciseListPage'

const BENCH: Exercise = {
  id: 'e1',
  name: 'Bench Press',
  category: 'weight_training',
  trackingType: 'weighted',
  isCustom: false,
}

const PUSHUP: Exercise = {
  id: 'e2',
  name: 'Push-up',
  category: 'calisthenics',
  trackingType: 'bodyweight',
  isCustom: false,
}

const CABLE: Exercise = {
  id: 'e3',
  name: 'Cable Fly',
  category: 'weight_training',
  trackingType: 'weighted',
  isCustom: true,
}

/** Seluruh data (query hitungan): 3 exercise, 1 milik saya. */
const SELURUH = [BENCH, CABLE, PUSHUP]

const st = (
  data: Exercise[] | null,
  over: Partial<AsyncState<Exercise[]>> = {},
): AsyncState<Exercise[]> => ({
  data,
  loading: false,
  error: null,
  refetch: vi.fn(),
  ...over,
})

/** Atur jawaban mock: argumen `undefined` → hitungan, selain itu → daftar. */
const atur = (
  daftar: AsyncState<Exercise[]>,
  hitung: AsyncState<Exercise[]> = st(SELURUH),
) => {
  h.useExercises.mockImplementation(
    (filters?: unknown) => (filters === undefined ? hitung : daftar),
  )
}

const buka = () =>
  render(
    <MemoryRouter initialEntries={['/exercises']}>
      <ToastProvider>
        <ExerciseListPage />
      </ToastProvider>
    </MemoryRouter>,
  )

/** Semua tombol **Tambah Exercise** (header desktop, baris mobile, empty state). */
const tombolTambah = (): HTMLButtonElement[] =>
  screen.getAllByRole('button', { name: 'Tambah Exercise' }) as HTMLButtonElement[]

/** matchMedia tiruan — jsdom tidak menyediakannya (§6.12 desktop). */
const pasangMatchMedia = (matches: boolean) => {
  const asli = window.matchMedia
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockReturnValue({ matches }),
  })
  return () => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: asli,
    })
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  atur(st(SELURUH))
  h.isExerciseUsed.mockResolvedValue(false)
  h.createExercise.mockResolvedValue(CABLE)
  h.updateExercise.mockResolvedValue(CABLE)
  h.deleteExercise.mockResolvedValue(undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('ExerciseListPage — header & hitungan (§6.12, T2-03)', () => {
  it('h1 "Exercise" + jumlah total & milik saya dari query TANPA filter', () => {
    buka()

    expect(screen.getByRole('heading', { level: 1, name: 'Exercise' })).toBeTruthy()
    expect(screen.getByText('3 exercise · 1 milik saya')).toBeTruthy()
    // Hitungan memakai query tanpa filter (dipanggil tanpa argumen).
    expect(h.useExercises).toHaveBeenCalledWith()
    expect(h.useExercises).toHaveBeenCalledWith({ search: undefined, ownership: 'all' })
  })

  it('back link menuju /profile (tujuan aman, §6.12)', () => {
    buka()

    const kembali = screen.getByRole('link', { name: 'Kembali' })
    expect(kembali.getAttribute('href')).toBe('/profile')
  })

  it('filter hanya memengaruhi daftar — angka header tidak berubah', async () => {
    const user = userEvent.setup()
    atur(st([BENCH, PUSHUP]))
    buka()

    await user.click(screen.getByRole('button', { name: 'Bawaan' }))

    expect(screen.getByText('3 exercise · 1 milik saya')).toBeTruthy()
    expect(h.useExercises).toHaveBeenLastCalledWith({
      search: undefined,
      ownership: 'builtin',
    })
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
  })
})

describe('ExerciseListPage — pencarian & filter (§6.12, T2-03)', () => {
  it('chip satu aktif (aria-pressed) dan berpindah saat diklik', async () => {
    const user = userEvent.setup()
    buka()

    expect(screen.getByRole('button', { name: 'Semua' }).getAttribute('aria-pressed')).toBe(
      'true',
    )
    expect(screen.getByRole('button', { name: 'Bawaan' }).getAttribute('aria-pressed')).toBe(
      'false',
    )

    await user.click(screen.getByRole('button', { name: 'Milik saya' }))

    expect(screen.getByRole('button', { name: 'Semua' }).getAttribute('aria-pressed')).toBe(
      'false',
    )
    expect(
      screen.getByRole('button', { name: 'Milik saya' }).getAttribute('aria-pressed'),
    ).toBe('true')
  })

  it('mengetik pencarian meneruskan kata kunci ke query daftar', async () => {
    const user = userEvent.setup()
    buka()

    await user.type(screen.getByLabelText('Cari exercise'), 'cable')

    expect(h.useExercises).toHaveBeenLastCalledWith({ search: 'cable', ownership: 'all' })
  })

  it('daftar tampil dengan badge; built-in TANPA menu aksi', () => {
    buka()

    const daftar = screen.getByRole('list', { name: 'Daftar exercise' })
    expect(within(daftar).getAllByRole('listitem')).toHaveLength(3)
    // Built-in tidak pernah punya menu; hanya baris custom (1 baris)
    // yang punya tombol ⋯ (menu Edit + Hapus, T2-05/T2-06).
    const tombolBaris = daftar.querySelectorAll('button')
    expect(tombolBaris).toHaveLength(1)
    expect(tombolBaris[0].getAttribute('aria-label')).toBe('Aksi Cable Fly')
    expect(within(daftar).getAllByText('Bawaan')).toHaveLength(2)
    expect(within(daftar).getByText('Milik saya')).toBeTruthy()
    // Helper built-in di bawah daftar (§6.12 aturan tambahan).
    expect(screen.getByText('Exercise bawaan tidak dapat diubah atau dihapus.')).toBeTruthy()
  })
})

describe('ExerciseListPage — empty state (§6.12, T2-03)', () => {
  it('filter "Milik saya" kosong → empty state + Tambah Exercise aktif (T2-05)', async () => {
    const user = userEvent.setup()
    h.useExercises.mockImplementation((filters?: { ownership?: string }) =>
      filters !== undefined && filters.ownership === 'custom' ? st([]) : st(SELURUH),
    )
    buka()

    await user.click(screen.getByRole('button', { name: 'Milik saya' }))

    expect(screen.getByText('Belum ada exercise milik Anda')).toBeTruthy()
    expect(
      screen.getByText('Tambahkan gerakan yang tidak ada di katalog bawaan.'),
    ).toBeTruthy()

    // CTA aktif dan membuka form O07 (helper "belum tersedia" sudah
    // tidak ada sejak T2-05).
    const tombol = tombolTambah()
    expect(tombol.length).toBeGreaterThanOrEqual(1)
    for (const t of tombol) {
      expect(t.disabled).toBe(false)
      expect(t.getAttribute('aria-describedby')).toBeNull()
    }
    expect(screen.queryByText('Form tambah exercise belum tersedia.')).toBeNull()

    await user.click(tombolTambah()[0])
    expect(screen.getByRole('dialog', { name: 'Tambah Exercise' })).toBeTruthy()
  })

  it('pencarian kosong → "Exercise tidak ditemukan" + Reset filter', async () => {
    const user = userEvent.setup()
    atur(st([]))
    buka()

    await user.type(screen.getByLabelText('Cari exercise'), 'zzz')

    expect(screen.getByText('Exercise tidak ditemukan')).toBeTruthy()
    expect(screen.getByText('Coba kata kunci lain atau ubah filter.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Reset filter' }))

    // Reset mengosongkan pencarian dan mengembalikan chip ke "Semua".
    expect((screen.getByLabelText('Cari exercise') as HTMLInputElement).value).toBe('')
    expect(screen.getByRole('button', { name: 'Semua' }).getAttribute('aria-pressed')).toBe(
      'true',
    )
    expect(h.useExercises).toHaveBeenLastCalledWith({
      search: undefined,
      ownership: 'all',
    })
  })

  it('filter "Bawaan" tanpa pencarian → Reset filter (bukan CTA tambah)', async () => {
    const user = userEvent.setup()
    h.useExercises.mockImplementation((filters?: { ownership?: string }) =>
      filters !== undefined && filters.ownership === 'builtin' ? st([]) : st(SELURUH),
    )
    buka()

    await user.click(screen.getByRole('button', { name: 'Bawaan' }))

    expect(screen.getByText('Exercise tidak ditemukan')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reset filter' })).toBeTruthy()
  })
})

describe('ExerciseListPage — loading & error (§6.12, T2-03)', () => {
  it('loading awal → skeleton header + 5 baris, tanpa daftar', async () => {
    atur(st(null, { loading: true }), st(null, { loading: true }))
    buka()

    expect(screen.queryByRole('list', { name: 'Daftar exercise' })).toBeNull()
    await waitFor(
      () => {
        const skel = document.querySelector('div[aria-hidden="true"].space-y-3')
        expect(skel?.children).toHaveLength(5)
      },
      { timeout: 1500 },
    )
  })

  it('error memuat → banner "Daftar exercise gagal dimuat." + Coba lagi (kedua refetch)', async () => {
    const user = userEvent.setup()
    const refetchDaftar = vi.fn()
    const refetchHitung = vi.fn()
    atur(
      st(null, {
        error: new AppError('network', 'Koneksi bermasalah. Periksa internet lalu coba lagi.'),
        refetch: refetchDaftar,
      }),
      st(SELURUH, { refetch: refetchHitung }),
    )
    buka()

    const banner = screen.getByRole('alert')
    expect(banner.textContent).toContain('Daftar exercise gagal dimuat.')
    // Tidak ada kode/detail teknis (§11.5).
    expect(banner.textContent).not.toContain('Koneksi')
    // Banner, bukan kartu ErrorState (§6.12 state).
    expect(screen.queryByText('Gagal memuat data')).toBeNull()

    await user.click(within(banner).getByRole('button', { name: 'Coba lagi' }))

    expect(refetchDaftar).toHaveBeenCalledTimes(1)
    expect(refetchHitung).toHaveBeenCalledTimes(1)
  })

  it('Coba lagi → banner TETAP selama retry + tombol loading; sukses → hilang (§11.9, T4-06)', () => {
    const refetchDaftar = vi.fn()
    // Error dibuat SEKALI di luar mock — identitas stabil agar efek
    // `[state.error]` di useBannerRetry tidak berputar (pola T3-08).
    const err = new AppError('network', 'Koneksi bermasalah.')
    atur(
      st(null, { error: err, refetch: refetchDaftar }),
      st(SELURUH, { refetch: vi.fn() }),
    )

    // Pohon baru tiap render ulang — pola HistoryPage T3-08.
    const buatPohon = () => (
      <MemoryRouter initialEntries={['/exercises']}>
        <ToastProvider>
          <ExerciseListPage />
        </ToastProvider>
      </MemoryRouter>
    )
    const { rerender } = render(buatPohon())
    expect(screen.getByRole('alert').textContent).toContain('Daftar exercise gagal dimuat.')

    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(refetchDaftar).toHaveBeenCalledTimes(1)

    // useAsync masuk loading dan menghapus error — banner wajib
    // bertahan dengan tombol loading, bukan menghilang (§11.9).
    atur(st(null, { loading: true, refetch: refetchDaftar }), st(SELURUH))
    rerender(buatPohon())
    expect(screen.getByRole('alert').textContent).toContain('Daftar exercise gagal dimuat.')
    expect(screen.getByRole('button', { name: 'Coba lagi' }).getAttribute('aria-busy')).toBe(
      'true',
    )

    // Retry sukses → banner hilang dan daftar tampil.
    atur(st([BENCH], { refetch: refetchDaftar }))
    rerender(buatPohon())
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('Bench Press')).toBeTruthy()
  })
})

describe('ExerciseListPage — tombol Tambah Exercise (O07, T2-05)', () => {
  it('header desktop + baris mobile aktif dan membuka form', async () => {
    const user = userEvent.setup()
    buka()

    const tombol = tombolTambah()
    // Tanpa empty state: tepat dua (desktop header, mobile full width).
    expect(tombol).toHaveLength(2)
    for (const t of tombol) {
      expect(t.disabled).toBe(false)
      expect(t.getAttribute('aria-describedby')).toBeNull()
    }
    expect(screen.queryByText('Form tambah exercise belum tersedia.')).toBeNull()

    await user.click(tombol[0])

    expect(screen.getByRole('dialog', { name: 'Tambah Exercise' })).toBeTruthy()
    expect(screen.getByLabelText('Nama exercise')).toBeTruthy()
  })

  it('menu ⋯ baris custom → Edit membuka form terisi nama exercise', async () => {
    const user = userEvent.setup()
    buka()

    await user.click(screen.getByRole('button', { name: 'Aksi Cable Fly' }))
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }))

    expect(screen.getByRole('dialog', { name: 'Edit Exercise' })).toBeTruthy()
    expect((screen.getByLabelText('Nama exercise') as HTMLInputElement).value).toBe('Cable Fly')
    expect(screen.getByRole('button', { name: 'Simpan Perubahan' })).toBeTruthy()
    // Pemeriksaan pemakaian untuk mengunci tipe tracking (§9.3).
    expect(h.isExerciseUsed).toHaveBeenCalledWith(CABLE.id)
  })

  it('menu ⋯ punya aria-haspopup/expanded dan menutup saat Esc', async () => {
    const user = userEvent.setup()
    buka()

    const trigger = screen.getByRole('button', { name: 'Aksi Cable Fly' })
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')

    await user.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('menu', { name: 'Aksi Cable Fly' })).toBeTruthy()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(trigger)
  })
})

describe('ExerciseListPage — fokus otomatis (§6.12, T2-03)', () => {
  it('desktop (matchMedia cocok) → pencarian langsung difokus', () => {
    const lepas = pasangMatchMedia(true)
    try {
      buka()
      expect(document.activeElement).toBe(screen.getByLabelText('Cari exercise'))
    } finally {
      lepas()
    }
  })

  it('mobile (matchMedia tidak ada/tidak cocok) → keyboard TIDAK dipaksa', () => {
    buka()

    expect(document.activeElement).not.toBe(screen.getByLabelText('Cari exercise'))
  })
})

describe('ExerciseListPage — hapus custom (O08, T2-06)', () => {
  /** Buka menu ⋯ baris custom lalu klik item Hapus. */
  const bukaDialogHapus = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: 'Aksi Cable Fly' }))
    await user.click(screen.getByRole('menuitem', { name: 'Hapus' }))
  }

  it('konfirmasi menyebut nama + konsekuensi; sukses → deleteExercise + toast', async () => {
    const user = userEvent.setup()
    buka()

    await bukaDialogHapus(user)

    // Dialog menyebut NAMA exercise dan konsekuensinya (§6.12 O08).
    expect(screen.getByText("Hapus exercise 'Cable Fly'?")).toBeTruthy()
    expect(screen.getByText(/hilang dari daftar dan tidak dapat dipulihkan/)).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Hapus exercise' }))

    await waitFor(() => expect(h.deleteExercise).toHaveBeenCalledWith(CABLE.id))
    expect(screen.getByText('Exercise dihapus.')).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    // Daftar tetap tampil (refetch datang lewat invalidasi T2-04).
    expect(screen.getByRole('list', { name: 'Daftar exercise' })).toBeTruthy()
  })

  it('Batal/Esc membatalkan tanpa memanggil API', async () => {
    const user = userEvent.setup()
    buka()

    await bukaDialogHapus(user)
    await user.click(screen.getByRole('button', { name: 'Batal' }))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(h.deleteExercise).not.toHaveBeenCalled()
    expect(screen.queryByText('Exercise dihapus.')).toBeNull()
  })

  it('backend menolak (23503) → banner ramah + Tutup; data tetap tampil', async () => {
    h.deleteExercise.mockRejectedValue(
      new AppError(
        'validation',
        'Exercise tidak dapat dihapus karena masih dipakai di workout.',
      ),
    )
    const user = userEvent.setup()
    buka()

    await bukaDialogHapus(user)
    await user.click(screen.getByRole('button', { name: 'Hapus exercise' }))

    // Banner pesan ramah (bukan kode mentah), dialog tertutup,
    // daftar tetap tampil (§6.12 state "Gagal menghapus").
    const banner = await screen.findByRole('alert')
    expect(banner.textContent).toContain(
      'Exercise tidak dapat dihapus karena masih dipakai di workout.',
    )
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('list', { name: 'Daftar exercise' })).toBeTruthy()
    expect(screen.queryByText('Exercise dihapus.')).toBeNull()

    await user.click(within(banner).getByRole('button', { name: 'Tutup' }))
    expect(screen.queryByText('Exercise tidak dapat dihapus karena masih dipakai di workout.')).toBeNull()
  })

  it('exercise terpakai → item Hapus disabled + helper; tanpa konfirmasi', async () => {
    h.isExerciseUsed.mockResolvedValue(true)
    const user = userEvent.setup()
    buka()

    await user.click(screen.getByRole('button', { name: 'Aksi Cable Fly' }))
    await waitFor(() =>
      expect(
        screen.getByText('Tidak dapat dihapus karena sudah dipakai di workout.'),
      ).toBeTruthy(),
    )

    const hapus = screen.getByRole('menuitem', { name: 'Hapus' })
    expect(hapus.getAttribute('aria-disabled')).toBe('true')

    await user.click(hapus)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(h.deleteExercise).not.toHaveBeenCalled()
  })
})
