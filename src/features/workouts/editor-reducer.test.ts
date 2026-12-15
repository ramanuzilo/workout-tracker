// ============================================================
// EVOLTRA — uji reducer editor workout (TECH_SPEC.md §8.5,
// backlog T2-10)
//
// Satu test untuk setiap action §8.5 + aturan turunan
// (`exercise_order`/`set_number` bukan sumber kebenaran), state
// awal per mode, dan ringkasan derivatif. Fungsi murni → tanpa
// mock (tanggal dikunci dengan fake timers).
// ============================================================

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Exercise, PreviousSet, SessionDraft } from '@/types/domain'
import {
  draftAwal,
  editorReducer,
  ringkasanDraft,
  setSalinanTerakhir,
  sisipkanSet,
  type EditorAction,
} from './editor-reducer'

const BENCH: Exercise = {
  id: 'e-bench',
  name: 'Bench Press',
  category: 'weight_training',
  trackingType: 'weighted',
  isCustom: false,
}

const PUSHUP: Exercise = {
  id: 'e-pushup',
  name: 'Push-up',
  category: 'calisthenics',
  trackingType: 'bodyweight',
  isCustom: false,
}

const DIPS: Exercise = {
  id: 'e-dips',
  name: 'Dips',
  category: 'calisthenics',
  trackingType: 'weighted_bodyweight',
  isCustom: true,
}

const DRAFT: SessionDraft = {
  name: 'Hari 1',
  workoutDate: '2026-12-05',
  notes: '',
  exercises: [],
}

/** Jalankan urutan action dari draft awal. */
function jalankan(awal: SessionDraft, ...actions: EditorAction[]): SessionDraft {
  return actions.reduce(editorReducer, awal)
}

afterEach(() => {
  vi.useRealTimers()
})

describe('draftAwal — state awal per mode (acceptance T2-10)', () => {
  it('create: nama default mengikuti tanggal + tanggal hari ini (lokal)', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 5, 10, 0, 0)) // 5 Des 2026

    expect(draftAwal('create')).toEqual({
      name: 'Workout 5 Des 2026', // §7.4 + D7 (dengan tahun)
      workoutDate: '2026-12-05',
      notes: '',
      exercises: [],
    })
  })

  it('create: tanggal ikut pergantian tahun lokal', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2027, 0, 1, 0, 30, 0))

    const d = draftAwal('create')
    expect(d.workoutDate).toBe('2027-01-01')
    expect(d.name).toBe('Workout 1 Jan 2027')
  })

  it('edit: draft kosong — data server dimuat T2-17 (bukan di sini)', () => {
    expect(draftAwal('edit')).toEqual({
      name: '',
      workoutDate: '',
      notes: '',
      exercises: [],
    })
  })
})

describe('action init & reset (§8.5)', () => {
  it('init mengganti seluruh state & menormalkan urutan', () => {
    const draft: SessionDraft = {
      ...DRAFT,
      exercises: [
        { exerciseId: 'x', order: 7, sets: [{ setNumber: 9, reps: 5, weight: 50 }] },
      ],
    }

    const hasil = editorReducer({ ...DRAFT, name: 'Lama' }, { type: 'init', draft })

    expect(hasil.name).toBe('Hari 1')
    expect(hasil.exercises[0].order).toBe(0)
    expect(hasil.exercises[0].sets[0].setNumber).toBe(1)
  })

  it('reset mengganti state dengan draft yang diberikan (dinormalkan)', () => {
    const hasil = jalankan(DRAFT, { type: 'addExercise', exercise: BENCH }, {
      type: 'reset',
      draft: DRAFT,
    })

    expect(hasil).toEqual(DRAFT)
  })
})

describe('action setName / setDate / setNotes (§8.5)', () => {
  it('setName hanya mengubah nama', () => {
    const hasil = editorReducer(DRAFT, { type: 'setName', value: 'Leg Day' })
    expect(hasil.name).toBe('Leg Day')
    expect(hasil.workoutDate).toBe('2026-12-05')
    expect(hasil.notes).toBe('')
  })

  it('setDate hanya mengubah tanggal', () => {
    const hasil = editorReducer(DRAFT, { type: 'setDate', value: '2026-12-31' })
    expect(hasil.workoutDate).toBe('2026-12-31')
    expect(hasil.name).toBe('Hari 1')
  })

  it('setNotes hanya mengubah catatan', () => {
    const hasil = editorReducer(DRAFT, { type: 'setNotes', value: 'Panas' })
    expect(hasil.notes).toBe('Panas')
    expect(hasil.name).toBe('Hari 1')
  })
})

describe('action addExercise (§8.5: urutan akhir + 1 set kosong)', () => {
  it('exercise baru selalu punya tepat satu set kosong (reps 0, beban 0)', () => {
    const hasil = editorReducer(DRAFT, { type: 'addExercise', exercise: BENCH })

    expect(hasil.exercises).toHaveLength(1)
    const entry = hasil.exercises[0]
    expect(entry.exerciseId).toBe(BENCH.id)
    expect(entry.exercise).toBe(BENCH) // referensi penuh utk UI/copySets
    expect(entry.order).toBe(0)
    expect(entry.sets).toEqual([{ setNumber: 1, reps: 0, weight: 0 }])
  })

  it('penambahan berikutnya diletakkan di akhir (order 0, 1, 2)', () => {
    const hasil = jalankan(
      DRAFT,
      { type: 'addExercise', exercise: BENCH },
      { type: 'addExercise', exercise: PUSHUP },
      { type: 'addExercise', exercise: DIPS },
    )

    expect(hasil.exercises.map((e) => e.exerciseId)).toEqual(['e-bench', 'e-pushup', 'e-dips'])
    expect(hasil.exercises.map((e) => e.order)).toEqual([0, 1, 2])
  })

  it('exercise yang sama boleh ditambah dua kali (Q6, §6.4)', () => {
    const hasil = jalankan(
      DRAFT,
      { type: 'addExercise', exercise: BENCH },
      { type: 'addExercise', exercise: BENCH },
    )
    expect(hasil.exercises).toHaveLength(2)
  })
})

describe('action removeExercise', () => {
  it('menghapus exercise yang tepat & menurunkan ulang urutan', () => {
    const hasil = jalankan(
      DRAFT,
      { type: 'addExercise', exercise: BENCH },
      { type: 'addExercise', exercise: PUSHUP },
      { type: 'addExercise', exercise: DIPS },
      { type: 'removeExercise', index: 1 },
    )

    expect(hasil.exercises.map((e) => e.exerciseId)).toEqual(['e-bench', 'e-dips'])
    expect(hasil.exercises.map((e) => e.order)).toEqual([0, 1])
  })

  it('index di luar rentang → state tidak berubah', () => {
    const sebelum = jalankan(DRAFT, { type: 'addExercise', exercise: BENCH })
    expect(editorReducer(sebelum, { type: 'removeExercise', index: 5 })).toBe(sebelum)
    expect(editorReducer(sebelum, { type: 'removeExercise', index: -1 })).toBe(sebelum)
  })
})

describe('action addSet (§8.5: set baru kosong, tanpa salin nilai)', () => {
  it('menambah satu set kosong di akhir dengan nomor berurutan', () => {
    const hasil = jalankan(
      DRAFT,
      { type: 'addExercise', exercise: BENCH },
      { type: 'updateSet', exerciseIndex: 0, setIndex: 0, patch: { reps: 10, weight: 60 } },
      { type: 'addSet', exerciseIndex: 0 },
    )

    const sets = hasil.exercises[0].sets
    expect(sets).toHaveLength(2)
    expect(sets[1]).toEqual({ setNumber: 2, reps: 0, weight: 0 })
    expect(sets[0]).toEqual({ setNumber: 1, reps: 10, weight: 60 }) // nilai lama utuh
  })

  it('exerciseIndex tidak valid → state tidak berubah', () => {
    const sebelum = jalankan(DRAFT, { type: 'addExercise', exercise: BENCH })
    expect(editorReducer(sebelum, { type: 'addSet', exerciseIndex: 3 })).toBe(sebelum)
  })
})

describe('action updateSet (patch parsial)', () => {
  it('mengganti hanya field yang dipatch', () => {
    const hasil = jalankan(
      DRAFT,
      { type: 'addExercise', exercise: BENCH },
      { type: 'updateSet', exerciseIndex: 0, setIndex: 0, patch: { reps: 8 } },
    )
    expect(hasil.exercises[0].sets[0]).toEqual({ setNumber: 1, reps: 8, weight: 0 })
  })

  it('setNumber dalam patch diabaikan — tetap diturunkan dari posisi', () => {
    const hasil = jalankan(
      DRAFT,
      { type: 'addExercise', exercise: BENCH },
      { type: 'addSet', exerciseIndex: 0 },
      { type: 'updateSet', exerciseIndex: 0, setIndex: 1, patch: { setNumber: 99, reps: 5 } },
    )
    expect(hasil.exercises[0].sets.map((s) => s.setNumber)).toEqual([1, 2])
    expect(hasil.exercises[0].sets[1].reps).toBe(5)
  })

  it('index tidak valid → state tidak berubah', () => {
    const sebelum = jalankan(DRAFT, { type: 'addExercise', exercise: BENCH })
    expect(
      editorReducer(sebelum, { type: 'updateSet', exerciseIndex: 0, setIndex: 4, patch: { reps: 1 } }),
    ).toBe(sebelum)
    expect(
      editorReducer(sebelum, { type: 'updateSet', exerciseIndex: 9, setIndex: 0, patch: { reps: 1 } }),
    ).toBe(sebelum)
  })
})

describe('action removeSet', () => {
  it('menghapus set yang tepat & menomori ulang berurutan (1..n)', () => {
    const hasil = jalankan(
      DRAFT,
      { type: 'addExercise', exercise: BENCH },
      { type: 'addSet', exerciseIndex: 0 },
      { type: 'addSet', exerciseIndex: 0 },
      { type: 'removeSet', exerciseIndex: 0, setIndex: 0 },
    )

    const sets = hasil.exercises[0].sets
    expect(sets).toHaveLength(2)
    expect(sets.map((s) => s.setNumber)).toEqual([1, 2])
    // Set pertama (reps 0) terhapus; dua set sisa tetap 0 juga
    // (memang belum diisi) — yang penting urutan renumber.
  })

  it('membuang set tengah tanpa mengubah set lain', () => {
    const hasil = jalankan(
      DRAFT,
      { type: 'addExercise', exercise: BENCH },
      { type: 'updateSet', exerciseIndex: 0, setIndex: 0, patch: { reps: 10, weight: 60 } },
      { type: 'addSet', exerciseIndex: 0 },
      { type: 'updateSet', exerciseIndex: 0, setIndex: 1, patch: { reps: 8, weight: 65 } },
      { type: 'addSet', exerciseIndex: 0 },
      { type: 'removeSet', exerciseIndex: 0, setIndex: 1 },
    )

    const sets = hasil.exercises[0].sets
    expect(sets.map((s) => [s.setNumber, s.reps, s.weight])).toEqual([
      [1, 10, 60],
      [2, 0, 0],
    ])
  })

  it('index tidak valid → state tidak berubah', () => {
    const sebelum = jalankan(DRAFT, { type: 'addExercise', exercise: BENCH })
    expect(
      editorReducer(sebelum, { type: 'removeSet', exerciseIndex: 0, setIndex: 2 }),
    ).toBe(sebelum)
  })
})

describe('action copySets (D9: mengganti seluruh set aktif, §8.5)', () => {
  const previous: PreviousSet[] = [
    { sessionId: 's1', workoutDate: '2026-11-28', setNumber: 1, reps: 10, weight: 60 },
    { sessionId: 's1', workoutDate: '2026-11-28', setNumber: 2, reps: 8, weight: 65 },
  ]

  it('mengganti seluruh set aktif (bukan menambah) & menormalkan nomor', () => {
    const hasil = jalankan(
      DRAFT,
      { type: 'addExercise', exercise: BENCH },
      { type: 'updateSet', exerciseIndex: 0, setIndex: 0, patch: { reps: 3, weight: 30 } },
      { type: 'addSet', exerciseIndex: 0 },
      { type: 'copySets', exerciseIndex: 0, sets: previous },
    )

    const sets = hasil.exercises[0].sets
    expect(sets).toEqual([
      { setNumber: 1, reps: 10, weight: 60 },
      { setNumber: 2, reps: 8, weight: 65 },
    ])
  })

  it('exercise bodyweight → weight dipaksa 0 (§8.5)', () => {
    const hasil = jalankan(
      DRAFT,
      { type: 'addExercise', exercise: PUSHUP },
      { type: 'copySets', exerciseIndex: 0, sets: previous },
    )

    expect(hasil.exercises[0].sets.map((s) => s.weight)).toEqual([0, 0])
    expect(hasil.exercises[0].sets.map((s) => s.reps)).toEqual([10, 8])
  })

  it('weighted & weighted_bodyweight → beban tambahan dipertahankan', () => {
    const hasil = jalankan(
      DRAFT,
      { type: 'addExercise', exercise: BENCH },
      { type: 'addExercise', exercise: DIPS },
      { type: 'copySets', exerciseIndex: 0, sets: previous },
      { type: 'copySets', exerciseIndex: 1, sets: previous },
    )

    expect(hasil.exercises[0].sets[1].weight).toBe(65)
    expect(hasil.exercises[1].sets[1].weight).toBe(65)
  })

  it('exerciseIndex tidak valid → state tidak berubah', () => {
    const sebelum = jalankan(DRAFT, { type: 'addExercise', exercise: BENCH })
    expect(editorReducer(sebelum, { type: 'copySets', exerciseIndex: 7, sets: previous })).toBe(
      sebelum,
    )
  })
})

describe('exercise_order & set_number selalu turunan (acceptance T2-10)', () => {
  it('setelah urutan aksi campuran: order = indeks, setNumber = indeks + 1', () => {
    const hasil = jalankan(
      DRAFT,
      { type: 'addExercise', exercise: BENCH },
      { type: 'addExercise', exercise: PUSHUP },
      { type: 'addSet', exerciseIndex: 0 },
      { type: 'updateSet', exerciseIndex: 0, setIndex: 1, patch: { reps: 5, setNumber: 42 } },
      { type: 'removeExercise', index: 0 }, // buang exercise pertama
      { type: 'addExercise', exercise: DIPS },
      { type: 'removeSet', exerciseIndex: 0, setIndex: 0 },
    )

    expect(hasil.exercises.map((e) => e.order)).toEqual([0, 1])
    for (const entry of hasil.exercises) {
      expect(entry.sets.map((s) => s.setNumber)).toEqual(entry.sets.map((_, i) => i + 1))
    }
  })
})

describe('ringkasanDraft — derivatif, mengikuti kalkulasi §7', () => {
  it('draft kosong → 0/0 dan volume null (UI: N/A, bukan 0)', () => {
    expect(ringkasanDraft(DRAFT)).toEqual({ exerciseCount: 0, setCount: 0, volume: null })
  })

  it('exercise ber-beban → volume = Σ weight × reps, hitungan benar', () => {
    const hasil = jalankan(
      DRAFT,
      { type: 'addExercise', exercise: BENCH },
      { type: 'updateSet', exerciseIndex: 0, setIndex: 0, patch: { reps: 10, weight: 20 } },
      { type: 'addSet', exerciseIndex: 0 },
      { type: 'updateSet', exerciseIndex: 0, setIndex: 1, patch: { reps: 10, weight: 20 } },
      { type: 'addSet', exerciseIndex: 0 },
      { type: 'updateSet', exerciseIndex: 0, setIndex: 2, patch: { reps: 8, weight: 25 } },
      { type: 'addExercise', exercise: PUSHUP },
    )

    // 20×10 + 20×10 + 25×8 = 600 (tabel §12.1) + 1 exercise bodyweight.
    expect(ringkasanDraft(hasil)).toEqual({
      exerciseCount: 2,
      setCount: 4,
      volume: 600,
    })
  })

  it('hanya bodyweight / set belum terisi → volume null (N/A)', () => {
    const hasil = jalankan(DRAFT, { type: 'addExercise', exercise: PUSHUP })
    expect(ringkasanDraft(hasil)).toEqual({ exerciseCount: 1, setCount: 1, volume: null })
  })
})

describe('setSalinanTerakhir (T2-13: "Salin set terakhir", §6.3)', () => {
  const entry = (exercise: Exercise | undefined, sets: [number, number][]) => ({
    exerciseId: exercise?.id ?? 'e-x',
    order: 0,
    exercise,
    sets: sets.map(([reps, weight], i) => ({ setNumber: i + 1, reps, weight })),
  })

  it('menyalin set TERAKHIR yang terisi (lewati set kosong di belakangnya)', () => {
    expect(setSalinanTerakhir(entry(BENCH, [[10, 40], [0, 0]]))).toEqual({ reps: 10, weight: 40 })
    expect(setSalinanTerakhir(entry(BENCH, [[10, 40], [8, 50]]))).toEqual({ reps: 8, weight: 50 })
  })

  it('semua set kosong → null (tombol tidak dirender)', () => {
    expect(setSalinanTerakhir(entry(BENCH, [[0, 0], [0, 0]]))).toBeNull()
    expect(setSalinanTerakhir(entry(BENCH, []))).toBeNull()
  })

  it('bodyweight → weight dipaksa 0 walau data lama punya beban (§7.7)', () => {
    expect(setSalinanTerakhir(entry(PUSHUP, [[12, 0]]))).toEqual({ reps: 12, weight: 0 })
    expect(setSalinanTerakhir(entry(PUSHUP, [[12, 20]]))).toEqual({ reps: 12, weight: 0 })
  })

  it('weighted_bodyweight → beban tambahan dipertahankan', () => {
    expect(setSalinanTerakhir(entry(DIPS, [[10, 5]]))).toEqual({ reps: 10, weight: 5 })
  })
})

describe('sisipkanSet (T2-13: Undo hapus set, §6.3/§11)', () => {
  const isi = (sets: [number, number][]): SessionDraft => ({
    ...DRAFT,
    exercises: [
      {
        exerciseId: 'e-bench',
        order: 0,
        exercise: BENCH,
        sets: sets.map(([reps, weight], i) => ({ setNumber: i + 1, reps, weight })),
      },
      {
        exerciseId: 'e-pushup',
        order: 1,
        exercise: PUSHUP,
        sets: [{ setNumber: 1, reps: 15, weight: 0 }],
      },
    ],
  })

  it('mengembalikan set ke posisi semula & menomori ulang 1..n', () => {
    const draft = isi([[10, 40]]) // set ke-2 dihapus → tinggal 1 set
    const hasil = sisipkanSet(draft, 0, 1, { setNumber: 2, reps: 8, weight: 30 })

    expect(hasil.exercises[0].sets).toEqual([
      { setNumber: 1, reps: 10, weight: 40 },
      { setNumber: 2, reps: 8, weight: 30 },
    ])
    // Exercise lain tidak tersentuh.
    expect(hasil.exercises[1].sets).toEqual([{ setNumber: 1, reps: 15, weight: 0 }])
  })

  it('set terakhir yang dihapus bisa dikembalikan (exercise 0 set → 1 set)', () => {
    const draft = isi([]) // set terakhir dihapus → 0 set (§6.3)
    const hasil = sisipkanSet(draft, 0, 0, { setNumber: 1, reps: 10, weight: 40 })

    expect(hasil.exercises[0].sets).toEqual([{ setNumber: 1, reps: 10, weight: 40 }])
  })

  it('nomor set hasil turunkanUrut mengabaikan setNumber lama (bukan sumber kebenaran)', () => {
    const draft = isi([[10, 40]])
    const hasil = sisipkanSet(draft, 0, 0, { setNumber: 99, reps: 5, weight: 20 })

    expect(hasil.exercises[0].sets.map((s) => s.setNumber)).toEqual([1, 2])
    expect(hasil.exercises[0].sets[0]).toEqual({ setNumber: 1, reps: 5, weight: 20 })
  })

  it('exerciseIndex tidak valid → state tidak berubah', () => {
    const draft = isi([[10, 40]])
    expect(sisipkanSet(draft, 7, 0, { setNumber: 1, reps: 1, weight: 1 })).toBe(draft)
  })
})
