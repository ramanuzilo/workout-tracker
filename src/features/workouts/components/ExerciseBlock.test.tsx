// ============================================================
// EVOLTRA — uji ExerciseBlock + SetRow (UI_UX_SPEC.md §6.3,
// TECH_SPEC.md §7.6/§7.7, backlog T2-12)
//
// Cakupan acceptance T2-12:
// - `weighted` → field beban tampil & divalidasi; `bodyweight`
//   → TIDAK merender field beban (tidak mungkin menyimpan ≠ 0);
//   `weighted_bodyweight` → beban opsional (kosong → 0).
// - Label baris (Set/Reps/Beban) terbaca screen reader.
// - Mobile kartu + desktop tabel = DUA render, data sama (D4).
// - Volume per exercise: `null` → `N/A`, bukan `0 kg`.
// - Fokus otomatis ke input reps set pertama (§6.3).
// ============================================================

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { Exercise, TrackingType, WorkoutExercise, WorkoutSet } from '@/types/domain'
import { ExerciseBlock } from './ExerciseBlock'

const buatExercise = (trackingType: TrackingType): Exercise => ({
  id: 'e-bench',
  name: 'Bench Press',
  category: 'weight_training',
  trackingType,
  isCustom: false,
})

const buatSet = (setNumber: number, reps: number, weight: number): WorkoutSet => ({
  setNumber,
  reps,
  weight,
})

const buatEntry = (trackingType: TrackingType, sets: WorkoutSet[]): WorkoutExercise => ({
  exerciseId: 'e-bench',
  order: 1,
  exercise: buatExercise(trackingType),
  sets,
})

/**
 * Harness: `onChangeSet` meng-update state sets seperti reducer
 * `updateSet` di halaman — tanpa ini, teks lokal SetRow akan
 * "kembali" ke prop lama (sinkron eksternal §8.5).
 */
function Harness({
  entry,
  fokusSet,
  onChangeSet,
  onTambahSet,
  onHapusSet,
  onSalinSetTerakhir,
  onSalinSebelumnya = vi.fn(),
}: {
  entry: WorkoutExercise
  fokusSet?: boolean
  onChangeSet: (i: number, patch: Partial<WorkoutSet>) => void
  onTambahSet: () => void
  onHapusSet: (i: number) => void
  onSalinSetTerakhir: () => void
  onSalinSebelumnya?: () => void
}) {
  const [sets, setSets] = useState(entry.sets)
  return (
    <ExerciseBlock
      nomor={1}
      entry={{ ...entry, sets }}
      fokusSet={fokusSet}
      onChangeSet={(i, patch) => {
        onChangeSet(i, patch)
        setSets((prev) => prev.map((s, k) => (k === i ? { ...s, ...patch } : s)))
      }}
      onTambahSet={onTambahSet}
      onHapusSet={onHapusSet}
      onSalinSetTerakhir={onSalinSetTerakhir}
      onSalinSebelumnya={onSalinSebelumnya}
    />
  )
}

/** Render block; kembalikan spy aksi (§6.3) + `onChangeSet`. */
function renderBlok(entry: WorkoutExercise, props: { fokusSet?: boolean } = {}) {
  const onChangeSet = vi.fn()
  const onTambahSet = vi.fn()
  const onHapusSet = vi.fn()
  const onSalinSetTerakhir = vi.fn()
  const onSalinSebelumnya = vi.fn()
  render(
    <Harness
      entry={entry}
      onChangeSet={onChangeSet}
      onTambahSet={onTambahSet}
      onHapusSet={onHapusSet}
      onSalinSetTerakhir={onSalinSetTerakhir}
      onSalinSebelumnya={onSalinSebelumnya}
      {...props}
    />,
  )
  return { onChangeSet, onTambahSet, onHapusSet, onSalinSetTerakhir, onSalinSebelumnya }
}

const semuaReps = () => screen.getAllByLabelText('Reps set 1')
const semuaBeban = () => screen.getAllByLabelText('Beban (kg) set 1')
const tanpaBeban = () => screen.queryAllByLabelText('Beban (kg) set 1')

describe('ExerciseBlock — tampilan & D4 (dua render)', () => {
  it('menampilkan nomor, nama, kategori · tipe tracking, dan volume', () => {
    renderBlok(buatEntry('weighted', [buatSet(1, 10, 40)]))

    expect(screen.getByRole('heading', { level: 2, name: '1. Bench Press' })).toBeTruthy()
    expect(screen.getByText('Weight training · Berbeban')).toBeTruthy()
    expect(screen.getByTestId('volume-exercise').textContent).toBe('400 kg')
  })

  it('D4: kartu mobile (md:hidden) + tabel desktop (hidden md:block) — data sama', () => {
    renderBlok(buatEntry('weighted', [buatSet(1, 10, 40)]))

    // Kartu mobile: header Set/Reps/Beban (kg) di dalam kontainer md:hidden.
    const kartu = document.querySelector('.md\\:hidden')
    expect(kartu).toBeTruthy()
    expect(kartu?.textContent).toContain('Set')
    expect(kartu?.textContent).toContain('Reps')
    expect(kartu?.textContent).toContain('Beban (kg)')

    // Desktop: pembungkus tabel tersembunyi di mobile (hidden md:block),
    // tabelnya sendiri berisi caption sr-only + th scope.
    const tabel = document.querySelector('table')
    expect(tabel).toBeTruthy()
    expect(tabel?.parentElement?.className).toContain('hidden md:block')
    expect(tabel?.querySelector('caption')?.className).toContain('sr-only')
    expect(tabel?.querySelectorAll('th[scope="col"]').length).toBe(4) // Set/Reps/Beban/Aksi
    expect(tabel?.querySelector('tbody th[scope="row"]')?.textContent).toBe('1')

    // Dua render, data sama: input reps & beban masing-masing 2x.
    expect(semuaReps()).toHaveLength(2)
    expect(semuaReps().map((el) => (el as HTMLInputElement).value)).toEqual(['10', '10'])
    expect(semuaBeban()).toHaveLength(2)
    expect(semuaBeban().map((el) => (el as HTMLInputElement).value)).toEqual(['40', '40'])
  })

  it('set tanpa data (0 set) menampilkan "Tidak ada set" tanpa crash', () => {
    renderBlok(buatEntry('weighted', []))

    expect(screen.getByText('Tidak ada set')).toBeTruthy()
    expect(screen.queryAllByLabelText('Reps set 1')).toHaveLength(0)
  })

  it('nilai 0 tampil kosong (bukan "0") — set segar = kosong', () => {
    renderBlok(buatEntry('weighted', [buatSet(1, 0, 0)]))

    expect(semuaReps().map((el) => (el as HTMLInputElement).value)).toEqual(['', ''])
    expect(semuaBeban().map((el) => (el as HTMLInputElement).value)).toEqual(['', ''])
  })
})

describe('ExerciseBlock — volume (§7.6)', () => {
  it('tanpa external load → "N/A", bukan "0 kg"', () => {
    renderBlok(buatEntry('bodyweight', [buatSet(1, 12, 0), buatSet(2, 10, 0)]))

    expect(screen.getByTestId('volume-exercise').textContent).toBe('N/A')
  })

  it('weighted dengan beban 0 juga N/A (bukan 0 kg)', () => {
    renderBlok(buatEntry('weighted', [buatSet(1, 10, 0)]))

    expect(screen.getByTestId('volume-exercise').textContent).toBe('N/A')
  })

  it('weighted dengan beban > 0 → Σ weight × reps', () => {
    renderBlok(
      buatEntry('weighted', [buatSet(1, 10, 40), buatSet(2, 8, 40), buatSet(3, 6, 0)]),
    )

    expect(screen.getByTestId('volume-exercise').textContent).toBe('720 kg')
  })
})

describe('SetRow — perilaku per tracking_type (§7.7)', () => {
  it('weighted: field beban tampil; ketik beban → updateSet { weight }', () => {
    const { onChangeSet } = renderBlok(buatEntry('weighted', [buatSet(1, 10, 0)]))

    const beban = semuaBeban()
    expect(beban).toHaveLength(2)
    fireEvent.change(beban[0], { target: { value: '42,5' } })

    // Koma diterima (D19) dan dinormalisasi ke number.
    expect(onChangeSet).toHaveBeenCalledWith(0, { weight: 42.5 })
  })

  it('weighted: ketik reps → updateSet { reps }; teks setengah jadi TIDAK dispatch', () => {
    const { onChangeSet } = renderBlok(buatEntry('weighted', [buatSet(1, 0, 0)]))

    const reps = semuaReps()
    fireEvent.change(reps[0], { target: { value: '12' } })
    expect(onChangeSet).toHaveBeenCalledWith(0, { reps: 12 })

    // "1.2.3" tak terbaca sebagai bilangan → teks dipertahankan,
    // tidak ada dispatch (input tidak hilang / tidak di-reset).
    onChangeSet.mockClear()
    fireEvent.change(reps[0], { target: { value: '1.2.3' } })
    expect(onChangeSet).not.toHaveBeenCalled()
    expect((reps[0] as HTMLInputElement).value).toBe('1.2.3')
  })

  it('bodyweight: TIDAK ada kolom/field beban (wireframe §6.3 "Set Reps [🗑]")', () => {
    const { onChangeSet } = renderBlok(buatEntry('bodyweight', [buatSet(1, 12, 0)]))

    // Tanpa input beban sama sekali di kedua varian render →
    // tidak mungkin menyimpan nilai selain 0.
    expect(tanpaBeban()).toHaveLength(0)
    // Header kolom beban juga tidak dirender (kartu & tabel).
    expect(screen.queryByText('Beban (kg)')).toBeNull()
    // Baris hanya berisi nomor + reps + aksi hapus.
    expect(screen.getAllByLabelText('Reps set 1')).toHaveLength(2)
    expect(screen.getAllByRole('button', { name: 'Hapus set 1' })).toHaveLength(2)

    // Reps tetap bisa diubah.
    fireEvent.change(semuaReps()[0], { target: { value: '15' } })
    expect(onChangeSet).toHaveBeenCalledWith(0, { reps: 15 })
    expect(onChangeSet).toHaveBeenCalledTimes(1)
  })

  it('weighted_bodyweight: beban opsional — kosong dinormalisasi menjadi 0', () => {
    const { onChangeSet } = renderBlok(buatEntry('weighted_bodyweight', [buatSet(1, 10, 60)]))

    // Kosongkan beban → dispatch 0 (§7.7), bukan NaN/undefined.
    fireEvent.change(semuaBeban()[0], { target: { value: '' } })
    expect(onChangeSet).toHaveBeenCalledWith(0, { weight: 0 })
  })

  it('blur memvalidasi FORMAT nilai non-kosong (§7.3); error tidak menghapus input', () => {
    const { onChangeSet } = renderBlok(buatEntry('weighted', [buatSet(1, 10, 0)]))

    const reps = semuaReps()[0]
    fireEvent.change(reps, { target: { value: '1.5' } }) // tak terbaca → tak dispatch
    fireEvent.blur(reps)

    const alert = screen.getByRole('alert')
    expect(alert.textContent).toBe('Reps harus bilangan bulat.')
    expect(reps.getAttribute('aria-invalid')).toBe('true')
    expect(reps.getAttribute('aria-describedby')).toBe(alert.id)
    // Error tidak menghapus input (§8.8).
    expect((reps as HTMLInputElement).value).toBe('1.5')
    expect(onChangeSet).not.toHaveBeenCalled()

    // Diperbaiki → error hilang.
    fireEvent.change(reps, { target: { value: '15' } })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(onChangeSet).toHaveBeenCalledWith(0, { reps: 15 })
  })

  it('blur beban non-kosong yang salah format menampilkan error beban', () => {
    renderBlok(buatEntry('weighted', [buatSet(1, 10, 0)]))

    const beban = semuaBeban()[0]
    fireEvent.change(beban, { target: { value: '12,555' } }) // 3 desimal
    fireEvent.blur(beban)

    expect(screen.getByRole('alert').textContent).toContain('maksimal 2 desimal')
    expect((beban as HTMLInputElement).value).toBe('12,555')
  })

  it('blur kosong TIDAK menampilkan error (kelengkapan = validasi save, T2-16)', () => {
    renderBlok(buatEntry('weighted', [buatSet(1, 0, 0)]))

    fireEvent.blur(semuaReps()[0])
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('ExerciseBlock — fokus otomatis (§6.3 "Default & asumsi")', () => {
  it('fokusSet → input reps set pertama menerima fokus saat mount', async () => {
    renderBlok(buatEntry('weighted', [buatSet(1, 0, 0)]), { fokusSet: true })

    await waitFor(() => {
      const aktif = document.activeElement
      expect(aktif?.getAttribute('aria-label')).toBe('Reps set 1')
    })
  })

  it('tanpa fokusSet → tidak ada input reps yang mencuri fokus', async () => {
    renderBlok(buatEntry('weighted', [buatSet(1, 0, 0)]))

    // Beri waktu efek setTimeout(0) berjalan.
    await new Promise((r) => setTimeout(r, 10))
    expect(document.activeElement?.tagName).not.toBe('INPUT')
  })
})

describe('ExerciseBlock — aksi set (T2-13, §6.3 "Set row — aturan interaksi")', () => {
  it('Tambah Set tampil walau exercise masih 0 set → onTambahSet', () => {
    const { onTambahSet } = renderBlok(buatEntry('weighted', []))

    const tombol = screen.getByRole('button', { name: 'Tambah Set' })
    expect(tombol).toBeTruthy()
    fireEvent.click(tombol)
    expect(onTambahSet).toHaveBeenCalledTimes(1)
  })

  it('baris aksi TIDAK terduplikasi D4: tepat satu "Tambah Set" & satu "Salin set terakhir"', () => {
    const { onTambahSet, onSalinSetTerakhir } = renderBlok(
      buatEntry('weighted', [buatSet(1, 10, 40)]),
    )

    const tambah = screen.getAllByRole('button', { name: 'Tambah Set' })
    expect(tambah).toHaveLength(1) // di luar kedua varian render
    fireEvent.click(tambah[0])
    expect(onTambahSet).toHaveBeenCalledTimes(1)

    const salin = screen.getAllByRole('button', { name: 'Salin set terakhir' })
    expect(salin).toHaveLength(1)
    fireEvent.click(salin[0])
    expect(onSalinSetTerakhir).toHaveBeenCalledTimes(1)
  })

  it('Hapus set: ikon per baris (44×44, aria-label) → onHapusSet(index)', () => {
    const { onHapusSet } = renderBlok(
      buatEntry('weighted', [buatSet(1, 10, 40), buatSet(2, 8, 30)]),
    )

    // Dua varian render → 2 tombol per nomor set; yang terlihat
    // hanya satu (elemen display:none tidak interaktif).
    expect(screen.getAllByRole('button', { name: 'Hapus set 1' })).toHaveLength(2)
    expect(screen.getAllByRole('button', { name: 'Hapus set 2' })).toHaveLength(2)

    fireEvent.click(screen.getAllByRole('button', { name: 'Hapus set 2' })[0])
    expect(onHapusSet).toHaveBeenCalledWith(1)
    fireEvent.click(screen.getAllByRole('button', { name: 'Hapus set 1' })[1])
    expect(onHapusSet).toHaveBeenCalledWith(0)
  })

  it('tabel desktop punya kolom aksi (th sr-only "Aksi")', () => {
    renderBlok(buatEntry('weighted', [buatSet(1, 10, 40)]))

    const tabel = document.querySelector('table')
    const thAksi = tabel?.querySelectorAll('th[scope="col"]')[3]
    expect(thAksi?.querySelector('.sr-only')?.textContent).toBe('Aksi')
    expect(tabel?.querySelectorAll('tbody button').length).toBe(1)
  })

  it('"Salin set terakhir" TIDAK tampil bila semua set masih kosong', () => {
    renderBlok(buatEntry('weighted', [buatSet(1, 0, 0), buatSet(2, 0, 0)]))

    expect(screen.queryByRole('button', { name: 'Salin set terakhir' })).toBeNull()
  })

  it('"Salin set terakhir" tampil setelah ada set berisi → onSalinSetTerakhir', () => {
    const { onChangeSet, onSalinSetTerakhir } = renderBlok(
      buatEntry('weighted', [buatSet(1, 0, 0)]),
    )
    expect(screen.queryByRole('button', { name: 'Salin set terakhir' })).toBeNull()

    fireEvent.change(semuaReps()[0], { target: { value: '10' } })
    expect(onChangeSet).toHaveBeenCalledWith(0, { reps: 10 })

    const tombol = screen.getAllByRole('button', { name: 'Salin set terakhir' })
    expect(tombol).toHaveLength(1) // baris aksi di luar kedua varian render
    fireEvent.click(tombol[0])
    expect(onSalinSetTerakhir).toHaveBeenCalledTimes(1)
  })

  it('"Salin dari sesi sebelumnya" selalu tampil → onSalinSebelumnya (O02, T2-20)', () => {
    // Berbeda dengan "Salin set terakhir": tombol O02 ADA walau semua
    // set kosong — modal yang menjelaskan bila tak ada riwayat (§6.5).
    const { onSalinSebelumnya } = renderBlok(buatEntry('weighted', [buatSet(1, 0, 0)]))

    const tombol = screen.getAllByRole('button', { name: 'Salin dari sesi sebelumnya' })
    expect(tombol).toHaveLength(1) // baris aksi di luar kedua varian render (D4)
    fireEvent.click(tombol[0])
    expect(onSalinSebelumnya).toHaveBeenCalledTimes(1)
  })
})

describe('ExerciseBlock — aksesibilitas (§9.3)', () => {
  it('input reps/beban punya aria-label "Reps set N" / "Beban (kg) set N"', () => {
    render(
      <ul>
        <ExerciseBlock
          nomor={1}
          entry={buatEntry('weighted', [buatSet(1, 10, 40), buatSet(2, 8, 30)])}
          onChangeSet={vi.fn()}
          onTambahSet={vi.fn()}
          onHapusSet={vi.fn()}
          onSalinSetTerakhir={vi.fn()}
          onSalinSebelumnya={vi.fn()}
        />
      </ul>,
    )

    const daftar = within(screen.getByRole('list'))
    expect(daftar.getAllByLabelText('Reps set 1')).toHaveLength(2)
    expect(daftar.getAllByLabelText('Reps set 2')).toHaveLength(2)
    expect(daftar.getAllByLabelText('Beban (kg) set 1')).toHaveLength(2)
    expect(daftar.getAllByLabelText('Beban (kg) set 2')).toHaveLength(2)
  })
})
