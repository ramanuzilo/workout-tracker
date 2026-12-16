// ============================================================
// EVOLTRA — uji useUnsavedGuard (TECH_SPEC.md §8.7#8, §8.9,
// backlog T2-15)
//
// Guard murni UI + listener window → tanpa mock router; aksi
// keluar dipantau lewat spy. `beforeunload` diuji dengan event
// sintetis cancelable (dialog bawaan browser tidak bisa
// dipaksa di jsdom).
// ============================================================

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { useUnsavedGuard } from './useUnsavedGuard'

function Harness({
  adaPerubahan,
  onBuang,
  onLaku,
}: {
  adaPerubahan: boolean
  onBuang: () => void
  onLaku: () => void
}) {
  const guard = useUnsavedGuard({ adaPerubahan, onBuang })
  return (
    <div>
      <button type="button" onClick={() => guard.minta(onLaku)}>
        Keluar
      </button>
      {guard.dialog}
    </div>
  )
}

const buka = (adaPerubahan: boolean, onBuang = vi.fn(), onLaku = vi.fn()) => {
  render(<Harness adaPerubahan={adaPerubahan} onBuang={onBuang} onLaku={onLaku} />)
  return { onBuang, onLaku }
}

const dialogO05 = () => screen.queryByText('Meninggalkan halaman?')

describe('useUnsavedGuard — navigasi keluar (§8.9)', () => {
  it('tanpa perubahan → aksi langsung jalan, tanpa dialog', async () => {
    const user = userEvent.setup()
    const { onBuang, onLaku } = buka(false)

    await user.click(screen.getByRole('button', { name: 'Keluar' }))

    expect(onLaku).toHaveBeenCalledTimes(1)
    expect(onBuang).not.toHaveBeenCalled()
    expect(dialogO05()).toBeNull()
  })

  it('ada perubahan → O05 tampil, aksi tertunda sampai konfirmasi', async () => {
    const user = userEvent.setup()
    const { onBuang, onLaku } = buka(true)

    await user.click(screen.getByRole('button', { name: 'Keluar' }))

    expect(dialogO05()).toBeTruthy()
    expect(screen.getByText('Anda memiliki perubahan yang belum disimpan.')).toBeTruthy()
    expect(onLaku).not.toHaveBeenCalled()
    expect(onBuang).not.toHaveBeenCalled()
  })

  it('Tetap di sini (default aman) → dialog tutup, aksi & draft tak tersentuh', async () => {
    const user = userEvent.setup()
    const { onBuang, onLaku } = buka(true)

    await user.click(screen.getByRole('button', { name: 'Keluar' }))
    await user.click(screen.getByRole('button', { name: 'Tetap di sini' }))

    expect(dialogO05()).toBeNull()
    expect(onLaku).not.toHaveBeenCalled()
    expect(onBuang).not.toHaveBeenCalled()
  })

  it('Esc menutup O05 tanpa menjalankan aksi (keyboard, §6.11)', async () => {
    const user = userEvent.setup()
    const { onBuang, onLaku } = buka(true)

    await user.click(screen.getByRole('button', { name: 'Keluar' }))
    await user.keyboard('{Escape}')

    expect(dialogO05()).toBeNull()
    expect(onLaku).not.toHaveBeenCalled()
    expect(onBuang).not.toHaveBeenCalled()
  })

  it('Buang perubahan → onBuang (hapus draft) lalu aksi keluar dilanjutkan', async () => {
    const user = userEvent.setup()
    const { onBuang, onLaku } = buka(true)

    await user.click(screen.getByRole('button', { name: 'Keluar' }))
    await user.click(screen.getByRole('button', { name: 'Buang perubahan' }))

    expect(dialogO05()).toBeNull()
    expect(onBuang).toHaveBeenCalledTimes(1)
    expect(onLaku).toHaveBeenCalledTimes(1)
  })

  it('batal dua kali berturut-turut tetap aman (dialog bisa dibuka lagi)', async () => {
    const user = userEvent.setup()
    const { onBuang, onLaku } = buka(true)

    await user.click(screen.getByRole('button', { name: 'Keluar' }))
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: 'Keluar' }))
    await user.click(screen.getByRole('button', { name: 'Tetap di sini' }))

    expect(dialogO05()).toBeNull()
    expect(onLaku).not.toHaveBeenCalled()
    expect(onBuang).not.toHaveBeenCalled()
  })
})

describe('useUnsavedGuard — beforeunload (§8.7#8)', () => {
  const tembak = () => {
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    return event.defaultPrevented
  }

  it('ada perubahan → refresh/close tab diblokir dialog browser', () => {
    const { onLaku: _laku, onBuang: _buang } = buka(true)

    expect(tembak()).toBe(true)
  })

  it('tanpa perubahan → refresh/close tab lewat tanpa dialog', () => {
    buka(false)

    expect(tembak()).toBe(false)
  })

  it('setelah unmount listener dilepas (tidak bocor)', () => {
    const { unmount } = render(<Harness adaPerubahan onBuang={vi.fn()} onLaku={vi.fn()} />)
    expect(tembak()).toBe(true)

    unmount()
    expect(tembak()).toBe(false)
  })
})
