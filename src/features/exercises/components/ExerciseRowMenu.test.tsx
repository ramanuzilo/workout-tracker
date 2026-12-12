// ============================================================
// EVOLTRA — uji ExerciseRowMenu (UI_UX_SPEC.md §6.12 "Menu ⋯",
// backlog T2-05)
//
// Menu kecil tanpa overlay: diuji perilaku ARIA (haspopup/
// expanded), fokus (item saat buka, kembali ke trigger saat
// tutup), Esc, klik di luar, dan aksi Edit. Item **Hapus**
// menyusul di T2-06 (O08).
// ============================================================

import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Exercise } from '@/types/domain'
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
  render(<ExerciseRowMenu exercise={CUSTOM} onEdit={onEdit} />)
  return { onEdit, trigger: screen.getByRole('button', { name: 'Aksi Cable Fly' }) }
}

const menu = () => screen.getByRole('menu', { name: 'Aksi Cable Fly' })
const itemEdit = () => screen.getByRole('menuitem', { name: 'Edit' })

beforeEach(() => {
  vi.clearAllMocks()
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
})

describe('ExerciseRowMenu — aksi Edit (§6.12)', () => {
  it('klik Edit → onEdit dipanggil + menu menutup + fokus kembali ke trigger', async () => {
    const user = userEvent.setup()
    const { trigger, onEdit } = buka()

    await user.click(trigger)
    await user.click(itemEdit())

    expect(onEdit).toHaveBeenCalledTimes(1)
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
