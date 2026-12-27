// ============================================================
// EVOLTRA — uji TopNav (UI_UX_SPEC.md §3.2, §5.2)
// ============================================================

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { TopNav } from './TopNav'

function renderNav(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <TopNav />
      <Routes>
        <Route path="/workout/new" element={<div>editor-baru</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('TopNav — struktur (§5.2)', () => {
  it('wordmark teks EVOLTRA (tanpa aset logo final)', () => {
    renderNav('/')
    expect(screen.getByRole('link', { name: 'EVOLTRA' })).toBeTruthy()
  })

  it('urutan & label sesuai §3.2 (revisi user: Workout disembunyikan — dedup dgn CTA)', () => {
    renderNav('/')
    const nav = screen.getByRole('navigation', { name: 'Navigasi utama' })
    const labels = within(nav)
      .getAllByRole('link')
      .map((a) => a.textContent)
    expect(labels).toEqual(['Dashboard', 'History', 'Progress', 'Profile'])
  })

  it('item Workout TIDAK tampil di top nav (tujuannya sama dgn CTA Mulai Workout)', () => {
    renderNav('/')
    expect(screen.queryByRole('link', { name: 'Workout' })).toBeNull()
    expect(screen.getByRole('button', { name: /Mulai Workout/ })).toBeTruthy()
  })

  it('tombol primary "Mulai Workout" di kanan membuka editor baru', async () => {
    const user = userEvent.setup()
    renderNav('/')

    await user.click(screen.getByRole('button', { name: /Mulai Workout/ }))

    expect(await screen.findByText('editor-baru')).toBeTruthy()
  })
})

describe('TopNav — active state §3.2/§7.4', () => {
  it('path persis / → hanya Dashboard aktif', () => {
    renderNav('/')
    expect(screen.getByRole('link', { name: 'Dashboard' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'History' }).getAttribute('aria-current')).toBeNull()
  })

  it('/history → History aktif (aria-current="page")', () => {
    renderNav('/history')
    expect(screen.getByRole('link', { name: 'History' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'Dashboard' }).getAttribute('aria-current')).toBeNull()
  })

  it('path diawali /workout → TIDAK ada item aktif di top nav (Workout disembunyikan)', () => {
    renderNav('/workout/sesi-1')
    const nav = screen.getByRole('navigation', { name: 'Navigasi utama' })
    const aktif = within(nav)
      .getAllByRole('link')
      .filter((a) => a.getAttribute('aria-current') === 'page')
    expect(aktif).toHaveLength(0)
  })

  it('item aktif memakai kelas garis bawah + tebal (bukan warna saja, §12.6)', () => {
    renderNav('/progress')
    const aktif = screen.getByRole('link', { name: 'Progress' })
    expect(aktif.className).toContain('border-primary')
    expect(aktif.className).toContain('font-semibold')
    const pasif = screen.getByRole('link', { name: 'Profile' })
    expect(pasif.className).toContain('border-transparent')
    expect(pasif.className).not.toContain('font-semibold')
  })
})

describe('TopNav — fokus keyboard membulat (revisi T4-12)', () => {
  it('ring fokus item nav = ukuran ring logo/CTA: 44 px pada span label (bukan 64 px tinggi header)', () => {
    renderNav('/')
    const nav = screen.getByRole('navigation', { name: 'Navigasi utama' })
    for (const link of within(nav).getAllByRole('link')) {
      // Ring pada span INNER (bukan link penuh) — persis gaya
      // Button: rounded-control + ring-2 + ring-offset-2, warna
      // DEFAULT --color-focus. Tinggi span = min-h-touch (44 px),
      // sama dgn ring logo EVOLTRA — bukan 64 px tinggi header.
      expect(link.className).not.toContain('focus-visible:ring-2')
      expect(link.className).toContain('focus-visible:outline-none')
      const span = link.querySelector('span')
      expect(span).toBeTruthy()
      expect(span?.className).toContain('group-focus-visible:ring-2')
      expect(span?.className).toContain('group-focus-visible:ring-offset-2')
      expect(span?.className).toContain('rounded-control')
      expect(span?.className).toContain('min-h-touch')
      expect(span?.className).not.toContain('ring-inset')
      expect(span?.textContent).toBe(link.textContent)
    }
  })
})
