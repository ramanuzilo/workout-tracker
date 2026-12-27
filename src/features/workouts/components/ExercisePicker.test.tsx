// ============================================================
// EVOLTRA — uji ExercisePicker / O01 (UI_UX_SPEC.md §6.4,
// backlog T2-02)
//
// useExercises di-mock: picker diuji perilaku UI (buka/tutup via
// tombol, Esc, swipe-down; pilih → draft; empty/error/loading;
// tautan tab baru; keyboard-only) — bukan jaringan. Perilaku data
// (debounce, filter) sudah diuji di useExercises.test.tsx (T2-01).
// ============================================================

import { useState } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import type { AsyncState } from '@/hooks/useAsync'
import type { Exercise } from '@/types/domain'

const h = vi.hoisted(() => ({
  useExercises: vi.fn(),
}))

vi.mock('@/hooks/useExercises', () => ({
  useExercises: h.useExercises,
}))

import { ExercisePicker } from './ExercisePicker'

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

const state = (override: Partial<AsyncState<Exercise[]>> = {}): AsyncState<Exercise[]> => ({
  data: [BENCH, DIPS],
  loading: false,
  error: null,
  refetch: vi.fn(),
  ...override,
})

interface HostProps {
  initiallyOpen?: boolean
  usedExerciseIds?: string[]
  kelompokPernah?: ReadonlySet<string> | null
}

/** Host tiruan editor: draft = daftar exercise yang dipilih. */
function Host({ initiallyOpen = false, usedExerciseIds, kelompokPernah }: HostProps) {
  const [draft, setDraft] = useState<Exercise[]>([])
  const [open, setOpen] = useState(initiallyOpen)

  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Tambah Exercise
      </button>
      <ul aria-label="Draft">
        {draft.map((exercise) => (
          <li key={exercise.id}>{exercise.name}</li>
        ))}
      </ul>
      <ExercisePicker
        open={open}
        onClose={() => setOpen(false)}
        onSelect={(exercise) => setDraft((prev) => [...prev, exercise])}
        usedExerciseIds={usedExerciseIds}
        kelompokPernah={kelompokPernah}
      />
      <Routes>
        <Route path="/exercises" element={<div>HALAMAN EXERCISE</div>} />
      </Routes>
    </div>
  )
}

const renderHost = (props: HostProps = {}) =>
  render(
    <MemoryRouter initialEntries={['/workout/new']}>
      <Host {...props} />
    </MemoryRouter>,
  )

const draft = (): HTMLElement => screen.getByLabelText('Draft')

/** Area pegangan sheet = induk dari header (induk h2 di dalam panel). */
const areaSwipe = (): HTMLElement => {
  const dialog = screen.getByRole('dialog')
  return dialog.querySelector('h2')?.parentElement?.parentElement as HTMLElement
}

beforeEach(() => {
  vi.clearAllMocks()
  h.useExercises.mockReturnValue(state())
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('ExercisePicker — buka/tutup (§6.4, T2-02)', () => {
  it('dibuka lewat tombol; pencarian langsung difokus (autofocus)', async () => {
    const user = userEvent.setup()
    renderHost()

    await user.click(screen.getByRole('button', { name: 'Tambah Exercise' }))

    expect(screen.getByRole('dialog', { name: 'Tambah Exercise' })).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByLabelText('Cari exercise'))
  })

  it('tutup via tombol ✕ — fokus kembali ke pemicu', async () => {
    const user = userEvent.setup()
    renderHost()
    const trigger = screen.getByRole('button', { name: 'Tambah Exercise' })

    await user.click(trigger)
    await user.click(screen.getByRole('button', { name: 'Tutup' }))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('tutup via Esc — draft tidak berubah & fokus kembali ke pemicu', async () => {
    const user = userEvent.setup()
    renderHost()
    const trigger = screen.getByRole('button', { name: 'Tambah Exercise' })

    await user.click(trigger)
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(draft().children).toHaveLength(0)
    expect(document.activeElement).toBe(trigger)
  })

  it('tutup via swipe down (mobile §6.4) — draft tidak berubah', () => {
    renderHost({ initiallyOpen: true })
    const area = areaSwipe()

    fireEvent.pointerDown(area, { clientY: 0 })
    fireEvent.pointerMove(area, { clientY: 120 })
    fireEvent.pointerUp(area, { clientY: 120 })

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(draft().children).toHaveLength(0)
  })
})

describe('ExercisePicker — memilih exercise (§6.4, T2-02)', () => {
  it('memilih menutup picker dan menambahkan exercise ke draft', async () => {
    const user = userEvent.setup()
    renderHost()

    await user.click(screen.getByRole('button', { name: 'Tambah Exercise' }))
    await user.click(screen.getByRole('button', { name: /Bench Press/ }))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(draft().textContent).toContain('Bench Press')
    expect(draft().children).toHaveLength(1)
  })

  it('badge "Milik saya" pada custom & catatan "Sudah ada di sesi ini"', () => {
    renderHost({ initiallyOpen: true, usedExerciseIds: ['e1'] })

    expect(screen.getAllByText('Milik saya')).toHaveLength(1)
    expect(screen.getByText('Sudah ada di sesi ini')).toBeTruthy()
    expect(screen.getByText('Weight training · Berbeban')).toBeTruthy()
  })

  it('chip kategori memfilter (Semua / Weight training / Calisthenics)', async () => {
    const user = userEvent.setup()
    renderHost({ initiallyOpen: true })

    expect(h.useExercises).toHaveBeenLastCalledWith({
      search: undefined,
      category: undefined,
    })

    await user.click(screen.getByRole('button', { name: 'Calisthenics' }))

    expect(h.useExercises).toHaveBeenLastCalledWith({
      search: undefined,
      category: 'calisthenics',
    })
    expect(screen.getByRole('button', { name: 'Calisthenics' }).getAttribute('aria-pressed')).toBe(
      'true',
    )
  })
})

describe('ExercisePicker — state loading/empty/error (§6.4, T2-02)', () => {
  it('loading awal → 5 skeleton baris, tanpa daftar', async () => {
    h.useExercises.mockReturnValue(state({ data: null, loading: true }))
    renderHost({ initiallyOpen: true })

    expect(screen.queryByRole('button', { name: /Bench Press/ })).toBeNull()
    await waitFor(
      () => {
        const skel = document.querySelector('div[aria-hidden="true"].space-y-3')
        expect(skel?.children).toHaveLength(5)
      },
      { timeout: 1000 },
    )
  })

  it('pencarian kosong → "Exercise tidak ditemukan" + tautan tambah', () => {
    h.useExercises.mockReturnValue(state({ data: [] }))
    renderHost({ initiallyOpen: true })

    expect(screen.getByText('Exercise tidak ditemukan')).toBeTruthy()
    expect(screen.getByText('Coba kata kunci lain atau ubah filter.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Tambah exercise baru' })).toBeTruthy()
  })

  it('error memuat → pesan + tombol "Coba lagi" memanggil refetch', async () => {
    const user = userEvent.setup()
    const refetch = vi.fn()
    h.useExercises.mockReturnValue(
      state({
        data: null,
        error: new AppError('network', 'Koneksi bermasalah. Periksa internet lalu coba lagi.'),
        refetch,
      }),
    )
    renderHost({ initiallyOpen: true })

    expect(screen.getByText('Daftar exercise gagal dimuat.')).toBeTruthy()
    // Pesan ramah AppError; tidak ada detail teknis (§6.7).
    expect(screen.getByText('Koneksi bermasalah. Periksa internet lalu coba lagi.')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Coba lagi' }))

    expect(refetch).toHaveBeenCalledTimes(1)
  })
})

describe('ExercisePicker — tautan Exercise Library (§6.4, T2-02)', () => {
  it('"Kelola exercise" membuka /exercises di tab baru dengan rel noopener', () => {
    renderHost({ initiallyOpen: true })

    const link = screen.getByRole('link', { name: 'Kelola exercise →' })
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toContain('noopener')
    expect(link.getAttribute('href')).toBe('/exercises')
  })

  it('bila tab baru berhasil dibuka → tab lama tidak dinavigasi', async () => {
    const user = userEvent.setup()
    const tab = { opener: window } as unknown as Window
    const open = vi.spyOn(window, 'open').mockReturnValue(tab)
    renderHost({ initiallyOpen: true })

    await user.click(screen.getByRole('link', { name: 'Kelola exercise →' }))

    expect(open).toHaveBeenCalledWith('/exercises', '_blank')
    expect(tab.opener).toBeNull()
    expect(screen.queryByText('HALAMAN EXERCISE')).toBeNull()
  })

  it('bila tab baru diblokir → navigasi tab yang sama (draft tetap)', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'open').mockReturnValue(null)
    renderHost({ initiallyOpen: true })

    await user.click(screen.getByRole('link', { name: 'Kelola exercise →' }))

    // SPA di tab yang sama — draft host tetap utuh.
    expect(await screen.findByText('HALAMAN EXERCISE')).toBeTruthy()
    expect(draft().children).toHaveLength(0)
  })
})

describe('ExercisePicker — keyboard-only (T2-02 verifikasi)', () => {
  it('Tab dari pencarian mencapai item; Enter memilih', async () => {
    const user = userEvent.setup()
    renderHost()
    const trigger = screen.getByRole('button', { name: 'Tambah Exercise' })

    await user.click(trigger)
    expect(document.activeElement).toBe(screen.getByLabelText('Cari exercise'))

    // Urutan fokus: Semua → Weight training → Calisthenics → baris pertama.
    await user.tab()
    await user.tab()
    await user.tab()
    await user.tab()
    expect((document.activeElement as HTMLElement).textContent).toContain('Bench Press')

    await user.keyboard('{Enter}')

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(draft().textContent).toContain('Bench Press')
  })
})

describe('ExercisePicker — pemisahan kelompok (revisi T4-12 #7)', () => {
  it('prop terbagi → dua seksi berlabel, "Pernah dilakukan" di atas', () => {
    // DIPS (e2) pernah, BENCH (e1) belum.
    renderHost({ initiallyOpen: true, kelompokPernah: new Set(['e2']) })

    const pernah = screen.getByRole('list', { name: 'Pernah dilakukan' })
    const belum = screen.getByRole('list', { name: 'Belum pernah dilakukan' })
    expect(within(pernah).getByRole('button', { name: /Dips/ })).toBeTruthy()
    expect(within(pernah).queryByRole('button', { name: /Bench Press/ })).toBeNull()
    expect(within(belum).getByRole('button', { name: /Bench Press/ })).toBeTruthy()
    expect(within(belum).queryByRole('button', { name: /Dips/ })).toBeNull()

    // Urutan DOM: seksi pernah sebelum belum.
    const judul = screen.getAllByRole('heading', { level: 3 }).map((el) => el.textContent)
    expect(judul).toEqual(['Pernah dilakukan', 'Belum pernah dilakukan'])
  })

  it('semua satu kelompok → daftar tunggal tanpa label (noise dihindari)', () => {
    renderHost({ initiallyOpen: true, kelompokPernah: new Set(['e1', 'e2']) })

    expect(screen.getByRole('list', { name: 'Daftar exercise' })).toBeTruthy()
    expect(screen.queryByRole('list', { name: 'Pernah dilakukan' })).toBeNull()
    expect(screen.queryByRole('heading', { level: 3 })).toBeNull()
  })

  it('tanpa prop → daftar tunggal (O01 editor, perilaku lama)', () => {
    renderHost({ initiallyOpen: true })

    expect(screen.getByRole('list', { name: 'Daftar exercise' })).toBeTruthy()
    expect(screen.queryByRole('heading', { level: 3 })).toBeNull()
  })
})
