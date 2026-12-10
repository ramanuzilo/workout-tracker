// ============================================================
// EVOLTRA — smoke test (backlog T1-18)
//
// Membuktikan harness jalan ujung-ke-ujung: Vitest + jsdom +
// @testing-library/react + plugin React + alias `@` + react-router.
// Bila smoke ini gagal, seluruh suite patut dicurigai, bukan test
// spesifik.
// ============================================================

import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { BottomNav } from '@/components/layout/BottomNav'

describe('smoke test (T1-18)', () => {
  it('harness berfungsi: render komponen nyata lewat alias `@`', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <BottomNav />
      </MemoryRouter>,
    )

    expect(screen.getByRole('navigation', { name: 'Navigasi utama' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Workout' }).getAttribute('href')).toBe('/workout/new')
  })
})
