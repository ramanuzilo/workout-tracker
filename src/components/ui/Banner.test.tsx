// ============================================================
// EVOLTRA — uji Banner (UI_UX_SPEC.md §7.1, §7.7, TECH_SPEC §3.1)
//
// Pesan persisten + aksi (mis. Coba lagi): selalu role="alert"
// agar screen reader mengumumkan, dan aksi tidak pernah dead end.
// ============================================================

import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Banner } from './Banner'

describe('Banner — pesan & aksi (§7.7)', () => {
  it('pesan tampil dan diumumkan sebagai role="alert"', () => {
    render(<Banner>Daftar exercise gagal dimuat.</Banner>)

    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain('Daftar exercise gagal dimuat.')
  })

  it('aksi "Coba lagi" memanggil onClick', () => {
    const onClick = vi.fn()
    render(
      <Banner action={{ label: 'Coba lagi', onClick }}>Daftar exercise gagal dimuat.</Banner>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }))

    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('aksi loading tetap terlihat dan menandai aria-busy (§11.9)', () => {
    render(
      <Banner action={{ label: 'Coba lagi', onClick: () => undefined, loading: true }}>
        Daftar exercise gagal dimuat.
      </Banner>,
    )

    const tombol = screen.getByRole('button', { name: 'Coba lagi' })
    expect(tombol.getAttribute('aria-busy')).toBe('true')
  })

  it('tanpa aksi → hanya pesan (tanpa tombol)', () => {
    render(<Banner variant="info">Semua perubahan sudah tersimpan.</Banner>)

    expect(screen.getByRole('alert').textContent).toBe('Semua perubahan sudah tersimpan.')
    expect(screen.queryByRole('button')).toBeNull()
  })
})
