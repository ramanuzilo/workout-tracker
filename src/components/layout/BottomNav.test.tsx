// ============================================================
// EVOLTRA — uji BottomNav (UI_UX_SPEC.md §3.2, §5.1)
// ============================================================

import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { BottomNav } from './BottomNav'

function renderNav(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <BottomNav />
    </MemoryRouter>,
  )
}

describe('BottomNav — struktur (§3.2)', () => {
  it('merender landmark nav berlabel "Navigasi utama"', () => {
    renderNav('/')
    expect(screen.getByRole('navigation', { name: 'Navigasi utama' })).toBeTruthy()
  })

  it('urutan & label sesuai §3.2: Dashboard, History, Workout, Progress, Profile', () => {
    renderNav('/')
    const nav = screen.getByRole('navigation', { name: 'Navigasi utama' })
    const labels = within(nav)
      .getAllByRole('link')
      .map((a) => a.textContent)
    expect(labels).toEqual(['Dashboard', 'History', 'Workout', 'Progress', 'Profile'])
  })

  it('setiap item memakai ikon aria-hidden (ikon dekoratif §12.5)', () => {
    const { container } = renderNav('/')
    const ikon = container.querySelector('nav svg[aria-hidden="true"]')
    expect(ikon).toBeTruthy()
  })

  it('item Workout menuju /workout/new (bukan /workout)', () => {
    renderNav('/')
    expect(screen.getByRole('link', { name: 'Workout' }).getAttribute('href')).toBe('/workout/new')
  })
})

describe('BottomNav — active state §3.2 (path, bukan tujuan)', () => {
  it('path persis / → hanya Dashboard aktif', () => {
    renderNav('/')
    expect(screen.getByRole('link', { name: 'Dashboard' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'History' }).getAttribute('aria-current')).toBeNull()
  })

  it('/history → History aktif; Dashboard tidak (harus persis /)', () => {
    renderNav('/history')
    expect(screen.getByRole('link', { name: 'History' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'Dashboard' }).getAttribute('aria-current')).toBeNull()
  })

  it('path diawali /workout (detail/edit) → item Workout aktif', () => {
    renderNav('/workout/sesi-1/edit')
    expect(screen.getByRole('link', { name: 'Workout' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'History' }).getAttribute('aria-current')).toBeNull()
  })

  it('/progress → Progress aktif', () => {
    renderNav('/progress')
    expect(screen.getByRole('link', { name: 'Progress' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'Profile' }).getAttribute('aria-current')).toBeNull()
  })

  it('/profile → Profile aktif', () => {
    renderNav('/profile')
    expect(screen.getByRole('link', { name: 'Profile' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'History' }).getAttribute('aria-current')).toBeNull()
  })
})

describe('BottomNav — aksi tengah Workout (§3.2)', () => {
  it('mempunyai kelas aksi tengah: primary + terangkat 8 px + area sentuh ≥ 48 px', () => {
    renderNav('/')
    const tombol = screen.getByRole('link', { name: 'Workout' })
    const kelas = tombol.className
    expect(kelas).toContain('bg-primary') // latar --color-primary
    expect(kelas).toContain('text-on-primary') // teks --color-on-primary
    expect(kelas).toContain('-translate-y-2') // terangkat 8 px (§3.2: 8–12 px)
    expect(kelas).toContain('min-h-[48px]') // area sentuh ≥ 48×48
    expect(kelas).toContain('min-w-[48px]')
  })

  it('ikon aksi tengah = plus garis, bukan barbel (revisi T1-17)', () => {
    renderNav('/')
    const svg = screen.getByRole('link', { name: 'Workout' }).querySelector('svg')
    expect(svg).toBeTruthy()
    // Barbel memakai <rect>; plus hanya dua garis (path).
    expect(svg?.querySelectorAll('rect').length).toBe(0)
    expect(svg?.querySelectorAll('path').length).toBe(2)
  })
})
