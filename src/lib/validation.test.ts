// ============================================================
// EVOLTRA — uji validasi form workout (TECH_SPEC.md §12.1 tabel
// "src/lib/validation.test.ts", backlog T2-08)
//
// Mencakup SELURUH tabel §12.1 + acceptance backlog (koma/titik
// D19, error per field & per set). Fungsi murni → tanpa mock.
// ============================================================

import { describe, expect, it } from 'vitest'
import type { SessionDraft, WorkoutExercise, WorkoutSet } from '@/types/domain'
import {
  MAX_NAME,
  MAX_REPS,
  MAX_WEIGHT,
  normalizeDecimal,
  validateDraft,
  validateReps,
  validateSessionName,
  validateWeight,
  validateWorkoutDate,
} from './validation'

const set = (reps: number, weight: number, setNumber = 1): WorkoutSet => ({
  setNumber,
  reps,
  weight,
})

const latihan = (sets: WorkoutSet[], order = 1): WorkoutExercise => ({
  exerciseId: `ex-${order}`,
  order,
  sets,
})

const draft = (ubah: Partial<SessionDraft> = {}): SessionDraft => ({
  name: 'Hari 1 — Push',
  workoutDate: '2026-12-05',
  notes: '',
  exercises: [latihan([set(10, 20)])],
  ...ubah,
})

/** Apakah hasil draft punya error di key set `ei-si`? */
const adaErrorSet = (hasil: ReturnType<typeof validateDraft>, key: string) =>
  hasil.sets[key]

describe('validateReps — tabel §12.1', () => {
  const ditolak = ['0', '-1', '1.5', 'abc']
  for (const raw of ditolak) {
    it(`reps ${JSON.stringify(raw)} ditolak`, () => {
      expect(validateReps(raw)).not.toBeNull()
    })
  }

  it('reps "1" diterima (null)', () => {
    expect(validateReps('1')).toBeNull()
  })

  it('pesan spesifik: kosong / bukan bilangan bulat / ≤ 0 / maksimal', () => {
    expect(validateReps('')).toBe('Reps wajib diisi.')
    expect(validateReps('  ')).toBe('Reps wajib diisi.')
    expect(validateReps('1.5')).toBe('Reps harus bilangan bulat.')
    expect(validateReps('abc')).toBe('Reps harus bilangan bulat.')
    expect(validateReps('0')).toBe('Reps harus lebih dari 0.')
    // "-1" tak cocok `^\d+$` → pesan "bilangan bulat" (urutan §7.5).
    expect(validateReps('-1')).toBe('Reps harus bilangan bulat.')
    expect(validateReps(String(MAX_REPS + 1))).toBe(`Reps maksimal ${MAX_REPS}.`)
    expect(validateReps(String(MAX_REPS))).toBeNull()
  })

  it('spasi di sekeliling diizinkan (trim)', () => {
    expect(validateReps('  12  ')).toBeNull()
  })
})

describe('validateWeight — tabel §12.1 + D19', () => {
  it('weight "-1" ditolak dengan pesan "tidak boleh negatif"', () => {
    expect(validateWeight('-1')).toBe('Beban tidak boleh negatif.')
  })

  it('weight "0" diterima (bodyweight)', () => {
    expect(validateWeight('0')).toBeNull()
  })

  it('weight "20.555" ditolak (3 desimal)', () => {
    expect(validateWeight('20.555')).toBe(
      'Beban harus angka (koma atau titik), maksimal 2 desimal.',
    )
  })

  it('weight "20.5" diterima', () => {
    expect(validateWeight('20.5')).toBeNull()
  })

  it('weight "62,5" (koma) diterima — D19 terima koma & titik', () => {
    expect(validateWeight('62,5')).toBeNull()
    expect(validateWeight('62.5')).toBeNull()
  })

  it('pesannya: kosong / bukan angka / maksimal', () => {
    expect(validateWeight('')).toBe('Beban wajib diisi (isi 0 untuk bodyweight).')
    expect(validateWeight('abc')).toBe(
      'Beban harus angka (koma atau titik), maksimal 2 desimal.',
    )
    expect(validateWeight('20.555')).toBe(
      'Beban harus angka (koma atau titik), maksimal 2 desimal.',
    )
    expect(validateWeight(String(MAX_WEIGHT + 0.01))).toBe(`Beban maksimal ${MAX_WEIGHT}.`)
    expect(validateWeight(String(MAX_WEIGHT))).toBeNull()
  })

  it('normalizeDecimal: trim + koma → titik (D19, dipakai call site)', () => {
    expect(normalizeDecimal('62,5')).toBe('62.5')
    expect(normalizeDecimal('  62,5 ')).toBe('62.5')
    expect(normalizeDecimal('20.5')).toBe('20.5')
    expect(normalizeDecimal('0')).toBe('0')
    // Hanya koma PERTAMA yang diganti (`.replace(',', '.')` §7.5) —
    // "1,000" → "1.000" lalu ditolak validasi (3 desimal).
    expect(normalizeDecimal('1,000')).toBe('1.000')
  })
})

describe('validateSessionName — tabel §12.1', () => {
  it('name "   " (hanya spasi) ditolak', () => {
    expect(validateSessionName('   ')).toBe('Nama sesi wajib diisi.')
  })

  it('name kosong ditolak (acceptance)', () => {
    expect(validateSessionName('')).toBe('Nama sesi wajib diisi.')
  })

  it('name valid diterima; maksimal MAX_NAME karakter', () => {
    expect(validateSessionName('Hari 1 — Push')).toBeNull()
    expect(validateSessionName('x'.repeat(MAX_NAME))).toBeNull()
    expect(validateSessionName('x'.repeat(MAX_NAME + 1))).toBe(
      `Nama sesi maksimal ${MAX_NAME} karakter.`,
    )
  })

  it('spasi di sekeliling dirapikan (trim)', () => {
    expect(validateSessionName('  Leg Day  ')).toBeNull()
  })
})

describe('validateWorkoutDate — tabel §12.1 (round-trip check)', () => {
  it('date "2026-13-40" ditolak (bulan/hari di luar rentang)', () => {
    expect(validateWorkoutDate('2026-13-40')).toBe('Tanggal tidak valid.')
  })

  it('date "2026-02-31" ditolak (tidak ada di kalender)', () => {
    expect(validateWorkoutDate('2026-02-31')).toBe('Tanggal tidak valid.')
  })

  it('date "2026-12-05" diterima', () => {
    expect(validateWorkoutDate('2026-12-05')).toBeNull()
  })

  it('format lain ditolak (bukan YYYY-MM-DD)', () => {
    expect(validateWorkoutDate('05/12/2026')).toBe('Tanggal tidak valid.')
    expect(validateWorkoutDate('2026-12-5')).toBe('Tanggal tidak valid.')
    expect(validateWorkoutDate('')).toBe('Tanggal tidak valid.')
  })

  it('kasus kabisat: 2024-02-29 ok, 2026-02-29 ditolak', () => {
    expect(validateWorkoutDate('2024-02-29')).toBeNull()
    expect(validateWorkoutDate('2026-02-29')).toBe('Tanggal tidak valid.')
  })
})

describe('validateDraft — error per field & per set (§7.5)', () => {
  it('draft valid → tanpa error sama sekali', () => {
    expect(validateDraft(draft())).toEqual({ sets: {} })
  })

  it('minimal satu exercise → error di field exercises', () => {
    const hasil = validateDraft(draft({ exercises: [] }))
    expect(hasil.exercises).toBe('Tambahkan minimal satu exercise.')
    expect(hasil.name).toBeUndefined()
    expect(hasil.workoutDate).toBeUndefined()
  })

  it('setiap exercise minimal satu set → error di field exercises', () => {
    const hasil = validateDraft(draft({ exercises: [latihan([]), latihan([set(1, 1)], 2)] }))
    expect(hasil.exercises).toBe('Setiap exercise minimal memiliki satu set.')
  })

  it('error per SET memakai key `${indeksExercise}-${indeksSet}`', () => {
    const hasil = validateDraft(
      draft({
        exercises: [
          latihan([set(10, 20), set(0, 30)]), // set ke-2: reps 0 → error
          latihan([set(5, -1)], 2), // set ke-1: weight -1 → error
        ],
      }),
    )

    expect(Object.keys(hasil.sets)).toEqual(['0-1', '1-0'])
    expect(adaErrorSet(hasil, '0-1')?.reps).toBe('Reps harus lebih dari 0.')
    expect(adaErrorSet(hasil, '0-0')).toBeUndefined()
    expect(adaErrorSet(hasil, '1-0')?.weight).toBe('Beban tidak boleh negatif.')
    expect(hasil.exercises).toBeUndefined()
  })

  it('SEMUA error terkumpul sekaligus (bukan berhenti di pertama)', () => {
    const hasil = validateDraft(
      draft({
        name: '   ',
        workoutDate: '2026-02-31',
        exercises: [latihan([set(0, 20.555)])],
      }),
    )

    expect(hasil.name).toBe('Nama sesi wajib diisi.')
    expect(hasil.workoutDate).toBe('Tanggal tidak valid.')
    expect(hasil.sets['0-0']?.reps).toBe('Reps harus lebih dari 0.')
    expect(hasil.sets['0-0']?.weight).toBe(
      'Beban harus angka (koma atau titik), maksimal 2 desimal.',
    )
  })

  it('exercise tanpa set → error relasi, TANPA key set (set kosong tak divalidasi)', () => {
    const hasil = validateDraft(draft({ exercises: [latihan([])] }))
    expect(hasil.exercises).toBe('Setiap exercise minimal memiliki satu set.')
    expect(hasil.sets).toEqual({})
  })

  it('weight desimal lolos di draft (normalisasi koma→titik terjadi di raw input)', () => {
    // Draft menyimpan angka; `62,5` → `62.5` dinormalisasi saat parse
    // input (D19, diuji normalizeDecimal/validateWeight di atas).
    const hasil = validateDraft(draft({ exercises: [latihan([set(8, 62.5)])] }))
    expect(hasil.sets).toEqual({})
    expect(hasil.exercises).toBeUndefined()
  })
})
