// ============================================================
// EVOLTRA — uji ExerciseRowMenu (UI_UX_SPEC.md §6.12 "Menu ⋯",
// "Hapus — O08", backlog T2-05 + T2-06)
//
// Menu kecil tanpa overlay: diuji perilaku ARIA (haspopup/
// expanded), fokus (item saat buka, kembali ke trigger saat
// tutup), Esc, klik di luar, aksi Edit, dan aksi Hapus O08
// (status pemakaian: memeriksa → ya/tidak, helper saat terpakai).
// API di-mock — perilaku query ada di api.test.ts.
// ============================================================

import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Exercise } from '@/types/domain'
import type * as ApiOlahraga from '@/features/exercises/api'

const h = vi.hoisted(() => ({
  isExerciseUsed: vi.fn(),
}))

vi.mock('@/features/exercises/api', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiOlahraga>()),
  isExerciseUsed: h.isExerciseUsed,
}))

import { ExerciseRowMenu } from './ExerciseRowMenu'

const CUSTOM: Exercise = {
  id: 'c1',
  name: 'Cable Fly',
  category: 'weight_training',
  trackingType: 'weighted',
  isCustom: true,
}

const buka = () => {
  const onEdit = vi.fn()
  const onHapus = vi.fn()
  render(<ExerciseRowMenu exercise={CUSTOM} onEdit={onEdit} onHapus={onHapus} />)
  return {
    onEdit,
    onHapus,
    trigger: screen.getByRole('button', { name: 'Aksi Cable Fly' }),
  }
}

const menu = () => screen.getByRole('menu', { name: 'Aksi Cable Fly' })
const itemEdit = () => screen.getByRole('menuitem', { name: 'Edit' })
const itemHapus = () => screen.getByRole('menuitem', { name: 'Hapus' }) as HTMLButtonElement

beforeEach(() => {
  vi.clearAllMocks()
  h.isExerciseUsed.mockResolvedValue(false)
})

describe('ExerciseRowMenu — buka/tutup & fokus (§6.12)', () => {
  it('trigger punya aria-haspopup/expanded; buka → fokus ke item Edit', async () => {
    const user = userEvent.setup()
    const { trigger } = buka()

    expect(trigger.getAttribute('aria-haspopup')).toBe('menu')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')

    await user.click(trigger)

    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(menu()).toBeTruthy()
    expect(document.activeElement).toBe(itemEdit())
  })

  it('Esc menutup dan mengembalikan fokus ke trigger (bukan body)', async () => {
    const user = userEvent.setup()
    const { trigger, onEdit } = buka()

    await user.click(trigger)
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('menu')).toBeNull()
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(trigger)
    expect(onEdit).not.toHaveBeenCalled()
  })

  it('klik di luar menutup menu tanpa merusak fokus target', async () => {
    const user = userEvent.setup()
    const { trigger } = buka()
    // Tombol lain di halaman (target klik di luar menu).
    const lain = document.createElement('button')
    lain.textContent = 'Lain'
    document.body.appendChild(lain)

    await user.click(trigger)
    await user.click(lain)

    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(lain)
    lain.remove()
  })

  it('setiap buka menu → status pemakaian diperiksa ulang (segar)', async () => {
    const user = userEvent.setup()
    const { trigger } = buka()

    await user.click(trigger)
    await waitFor(() => expect(h.isExerciseUsed).toHaveBeenCalledTimes(1))

    await user.keyboard('{Escape}')
    await user.click(trigger)

    await waitFor(() => expect(h.isExerciseUsed).toHaveBeenCalledTimes(2))
    expect(h.isExerciseUsed).toHaveBeenCalledWith('c1')
  })
})

describe('ExerciseRowMenu — aksi Edit (§6.12)', () => {
  it('klik Edit → onEdit dipanggil + menu menutup + fokus kembali ke trigger', async () => {
    const user = userEvent.setup()
    const { trigger, onEdit, onHapus } = buka()

    await user.click(trigger)
    await user.click(itemEdit())

    expect(onEdit).toHaveBeenCalledTimes(1)
    expect(onHapus).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(trigger)
  })

  it('klik dua kali pada trigger membuka lalu menutup (toggle)', async () => {
    const user = userEvent.setup()
    const { trigger } = buka()

    await user.click(trigger)
    expect(menu()).toBeTruthy()

    await user.click(trigger)
    expect(screen.queryByRole('menu')).toBeNull()
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
  })
})

describe('ExerciseRowMenu — aksi Hapus (O08, T2-06)', () => {
  it('belum dipakai → item Hapus aktif; klik → onHapus + menu menutup', async () => {
    const user = userEvent.setup()
    const { trigger, onHapus, onEdit } = buka()

    await user.click(trigger)
    await waitFor(() => expect(itemHapus().getAttribute('aria-disabled')).toBeNull())
    expect(screen.queryByText('Tidak dapat dihapus karena sudah dipakai di workout.')).toBeNull()

    await user.click(itemHapus())

    expect(onHapus).toHaveBeenCalledTimes(1)
    expect(onEdit).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    expect(document.activeElement).toBe(trigger)
  })

  it('masih memeriksa → Hapus aria-disabled (belum tahu, jangan tawarkan)', async () => {
    const user = userEvent.setup()
    let selesaikan!: (v: boolean) => void
    h.isExerciseUsed.mockReturnValue(new Promise<boolean>((res) => (selesaikan = res)))
    const { trigger, onHapus } = buka()

    await user.click(trigger)

    expect(itemHapus().getAttribute('aria-disabled')).toBe('true')

    await act(async () => {
      selesaikan(false)
      await Promise.resolve()
    })
    await waitFor(() => expect(itemHapus().getAttribute('aria-disabled')).toBeNull())
    expect(onHapus).not.toHaveBeenCalled()
  })

  it('sudah dipakai → Hapus aria-disabled + helper alasan (§6.12 O08)', async () => {
    h.isExerciseUsed.mockResolvedValue(true)
    const user = userEvent.setup()
    const { trigger, onHapus } = buka()

    await user.click(trigger)
    await waitFor(() =>
      expect(
        screen.getByText('Tidak dapat dihapus karena sudah dipakai di workout.'),
      ).toBeTruthy(),
    )

    const hapus = itemHapus()
    expect(hapus.getAttribute('aria-disabled')).toBe('true')
    expect(hapus.getAttribute('aria-describedby')).toBeTruthy()
    // Klik tidak memicu apa-apa — menawarkan hapus yang pasti gagal
    // dilarang (§6.12).
    await user.click(hapus)
    expect(onHapus).not.toHaveBeenCalled()
  })

  it('pemeriksaan gagal → Hapus dibiarkan aktif (API tetap penjaga 23503)', async () => {
    h.isExerciseUsed.mockRejectedValue(new Error('jaringan'))
    const user = userEvent.setup()
    const { trigger, onHapus } = buka()

    await user.click(trigger)
    await waitFor(() => expect(itemHapus().getAttribute('aria-disabled')).toBeNull())
    expect(screen.queryByText('Tidak dapat dihapus karena sudah dipakai di workout.')).toBeNull()

    await user.click(itemHapus())
    expect(onHapus).toHaveBeenCalledTimes(1)
  })
})
