// ============================================================
// EVOLTRA — uji diff hasil simpan (T4-12 #5, UI_UX_SPEC §6.6)
//
// Murni tanpa render: kasus exercise baru, nilai set berubah,
// tanpa perubahan, penghapusan, dan susunan tak cocok → null.
// ============================================================

import { describe, expect, it } from 'vitest'
import type { SessionDraft, WorkoutExercise } from '@/types/domain'
import { hitungHasilSimpan } from './hasil-simpan'

const ex = (exerciseId: string, sets: Array<[number, number]>): WorkoutExercise => ({
  exerciseId,
  order: 1,
  sets: sets.map(([reps, weight], i) => ({ setNumber: i + 1, reps, weight })),
})

const draft = (exercises: WorkoutExercise[]): SessionDraft => ({
  name: 'Push Day',
  workoutDate: '2026-12-10',
  notes: '',
  exercises,
})

const DASAR = draft([ex('e-bench', [[10, 60]]), ex('e-pushup', [[15, 0]])])

describe('hitungHasilSimpan (revisi T4-12 #5)', () => {
  it('tanpa perubahan → null', () => {
    expect(hitungHasilSimpan(DASAR, DASAR)).toBeNull()
  })

  it('exercise baru (append) → exerciseBaru di index terakhir', () => {
    const baru = draft([...DASAR.exercises, ex('e-squat', [[8, 80]])])
    expect(hitungHasilSimpan(baru, DASAR)).toEqual({
      jenis: 'exerciseBaru',
      index: 2,
    })
  })

  it('reps/beban berubah → nilaiBerubah + index set yang berubah', () => {
    const ubah = draft([ex('e-bench', [[12, 60]]), ex('e-pushup', [[15, 0]])])
    expect(hitungHasilSimpan(ubah, DASAR)).toEqual({
      jenis: 'nilaiBerubah',
      index: 0,
      sets: [0],
    })
  })

  it('set ditambahkan → set baru ikut terhitung berubah', () => {
    const tambah = draft([ex('e-bench', [[10, 60], [8, 62.5]]), ex('e-pushup', [[15, 0]])])
    expect(hitungHasilSimpan(tambah, DASAR)).toEqual({
      jenis: 'nilaiBerubah',
      index: 0,
      sets: [1],
    })
  })

  it('exercise dihapus (jumlah berkurang) → null (posisi bergeser)', () => {
    const kurang = draft([ex('e-bench', [[10, 60]])])
    expect(hitungHasilSimpan(kurang, DASAR)).toBeNull()
  })

  it('susunan exerciseId tidak cocok → null (aman: tanpa sorot)', () => {
    const balik = draft([ex('e-pushup', [[15, 0]]), ex('e-bench', [[10, 60]])])
    expect(hitungHasilSimpan(balik, DASAR)).toBeNull()
  })

  it('hanya nama/tanggal berubah → null (bukan sasaran sorot)', () => {
    const namaBaru: SessionDraft = { ...DASAR, name: 'Leg Day' }
    expect(hitungHasilSimpan(namaBaru, DASAR)).toBeNull()
  })
})
