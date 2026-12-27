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

  it('urutan & aria-label sesuai §3.2: Dashboard, History, Workout, Progress, Profile', () => {
    renderNav('/')
    const nav = screen.getByRole('navigation', { name: 'Navigasi utama' })
    const labels = within(nav)
      .getAllByRole('link')
      .map((a) => a.getAttribute('aria-label'))
    expect(labels).toEqual(['Dashboard', 'History', 'Workout', 'Progress', 'Profile'])
  })

  it('ikon saja tanpa label teks — nama item tetap terbaca via aria-label (revisi)', () => {
    renderNav('/')
    const nav = screen.getByRole('navigation', { name: 'Navigasi utama' })
    for (const link of within(nav).getAllByRole('link')) {
      expect(link.textContent).toBe('') // tidak ada teks label
      expect(link.getAttribute('aria-label')).toBeTruthy() // tetap terbaca SR
    }
  })

  it('setiap item memakai ikon aria-hidden (ikon dekoratif §12.5)', () => {
    const { container } = renderNav('/')
    const ikon = container.querySelector('nav svg[aria-hidden="true"]')
    expect(ikon).toBeTruthy()
  })

  it('ikon History = jam — lingkaran + jarum (revisi T4-12 #1)', () => {
    renderNav('/')
    const history = screen.getByRole('link', { name: 'History' })
    // Jam: satu circle + satu path jarum. Ikon "daftar" lama = 6 path tanpa circle.
    expect(history.querySelector('circle')).toBeTruthy()
    expect(history.querySelectorAll('path').length).toBeLessThanOrEqual(2)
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
  it('mempunyai kelas aksi tengah: primary + sejajar + rounded rectangle 56×48', () => {
    renderNav('/')
    const tombol = screen.getByRole('link', { name: 'Workout' })
    const kelas = tombol.className
    expect(kelas).toContain('bg-primary') // latar --color-primary
    expect(kelas).toContain('text-on-primary') // teks --color-on-primary
    expect(kelas).not.toContain('-translate-y-2') // sejajar, bukan terangkat
    expect(kelas).toContain('rounded-2xl') // bentuk rounded rectangle
    expect(kelas).toContain('h-12') // 48 px tinggi
    expect(kelas).toContain('w-14') // 56 px lebar — sedikit lebih besar
    expect(kelas).not.toContain('rounded-full') // bukan lingkaran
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

describe('BottomNav — highlight seragam (revisi: ikon saja)', () => {
  it('semua item non-tengah memakai pill berukuran tetap 44×44', () => {
    renderNav('/')
    for (const nama of ['Dashboard', 'History', 'Progress', 'Profile']) {
      const kelas = screen.getByRole('link', { name: nama }).className
      expect(kelas).toContain('h-11')
      expect(kelas).toContain('w-11')
      expect(kelas).toContain('rounded-full')
    }
  })

  it('ukuran pill aktif == pill pasif (highlight tidak loncat saat ganti tab)', () => {
    renderNav('/') // Dashboard aktif, History pasif
    const ukuran = (nama: string) => {
      const kelas = screen.getByRole('link', { name: nama }).className
      return ['h-11', 'w-11', 'rounded-full'].map((k) => kelas.includes(k))
    }
    expect(ukuran('Dashboard')).toEqual(ukuran('History'))
    expect(screen.getByRole('link', { name: 'Dashboard' }).className).toContain('bg-primary-soft')
    expect(screen.getByRole('link', { name: 'History' }).className).not.toContain('bg-primary-soft')
  })
})
