// ============================================================
// EVOLTRA — uji ExerciseListItem / baris daftar (UI_UX_SPEC.md
// §6.12, backlog T2-03)
//
// Baris menampilkan nama + badge kepemilikan + meta kategori ·
// tipe tracking. Built-in TIDAK PERNAH menampilkan menu aksi
// (dijelaskan lewat badge/helper, bukan tombol yang gagal).
// ============================================================

import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Exercise } from '@/types/domain'
import { ExerciseListItem } from './ExerciseListItem'

const BENCH: Exercise = {
  id: 'e1',
  name: 'Bench Press',
  category: 'weight_training',
  trackingType: 'weighted',
  isCustom: false,
}

const CABLE: Exercise = {
  id: 'e2',
  name: 'Cable Fly',
  category: 'weight_training',
  trackingType: 'weighted',
  isCustom: true,
}

describe('ExerciseListItem — badge & meta (§6.12, T2-03)', () => {
  it('built-in → badge "Bawaan" + meta "Kategori · Tipe tracking"', () => {
    render(<ExerciseListItem exercise={BENCH} />)

    expect(screen.getByText('Bench Press')).toBeTruthy()
    expect(screen.getByText('Bawaan')).toBeTruthy()
    // Label manusia, bukan istilah teknis (§6.12, D19).
    expect(screen.getByText('Weight training · Berbeban')).toBeTruthy()
    expect(screen.queryByText('weighted')).toBeNull()
    expect(screen.queryByText('weight_training')).toBeNull()
  })

  it('custom → badge "Milik saya" (teks, bukan hanya warna)', () => {
    render(<ExerciseListItem exercise={CABLE} />)

    expect(screen.getByText('Cable Fly')).toBeTruthy()
    expect(screen.getByText('Milik saya')).toBeTruthy()
    expect(screen.queryByText('Bawaan')).toBeNull()
  })

  it('badge membedakan kepemilikan di dalam baris yang sama', () => {
    render(
      <ul>
        <ExerciseListItem exercise={BENCH} />
        <ExerciseListItem exercise={CABLE} />
      </ul>,
    )

    const baris = screen.getAllByRole('listitem')
    expect(within(baris[0]).getByText('Bawaan')).toBeTruthy()
    expect(within(baris[1]).getByText('Milik saya')).toBeTruthy()
  })

  it('catatan tambahan (opsional) tampil di bawah meta', () => {
    render(<ExerciseListItem exercise={CABLE} note="Sudah ada di sesi ini" />)

    expect(screen.getByText('Sudah ada di sesi ini')).toBeTruthy()
  })
})

describe('ExerciseListItem — aksi (§6.12, T2-03)', () => {
  const aksi = (
    <>
      <button type="button">Edit</button>
      <button type="button">Hapus</button>
    </>
  )

  it('built-in TIDAK menampilkan slot aksi walau disediakan', () => {
    render(<ExerciseListItem exercise={BENCH} actions={aksi} />)

    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Hapus' })).toBeNull()
  })

  it('custom menampilkan slot aksi bila disediakan', () => {
    render(<ExerciseListItem exercise={CABLE} actions={aksi} />)

    expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Hapus' })).toBeTruthy()
  })

  it('custom tanpa slot aksi → tanpa tombol (T2-03 belum punya menu)', () => {
    render(<ExerciseListItem exercise={CABLE} />)

    expect(screen.queryByRole('button')).toBeNull()
  })
})
