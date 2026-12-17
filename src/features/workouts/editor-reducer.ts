// ============================================================
// EVOLTRA — state editor workout (TECH_SPEC.md §8.5, backlog
// T2-10)
//
// `useReducer` murni (bukan langsung ke DB) agar save bersifat
// eksplisit (§8.5) dan draft bisa dipulihkan (§8.6, T2-14).
//
// Kontrak action §8.5: init, setName, setDate, setNotes,
// addExercise, removeExercise, addSet, updateSet, removeSet,
// copySets, reset.
//
// Aturan yang dipegang:
// - `addExercise` menambah di urutan akhir dengan 1 set kosong
//   (§8.5; "Set awal" UI_UX §6.3).
// - **`exercise_order` & `set_number` BUKAN sumber kebenaran di
//   state** — selalu diturunkan dari posisi array oleh
//   `turunkanUrut()` setiap aksi struktural; save (T2-16)
//   menghitung ulang lagi (§8.5).
// - `copySets` (Salin dari sesi sebelumnya, D9) **mengganti**
//   seluruh set aktif exercise; bodyweight dipaksa `weight = 0`
//   (§8.5).
// - Mode edit tidak memuat data di sini — server dimuat pada
//   T2-17 lalu dispatch `init`.
// ============================================================

import { sessionVolume } from '@/lib/calculations'
import { defaultSessionName, todayISO } from '@/lib/date'
import type { Exercise, PreviousSet, SessionDraft, WorkoutExercise, WorkoutSet } from '@/types/domain'

export type EditorAction =
  | { type: 'init'; draft: SessionDraft }
  | { type: 'setName'; value: string }
  | { type: 'setDate'; value: string }
  | { type: 'setNotes'; value: string }
  | { type: 'addExercise'; exercise: Exercise }
  | { type: 'removeExercise'; index: number }
  | { type: 'addSet'; exerciseIndex: number }
  | { type: 'updateSet'; exerciseIndex: number; setIndex: number; patch: Partial<WorkoutSet> }
  | { type: 'removeSet'; exerciseIndex: number; setIndex: number }
  | { type: 'copySets'; exerciseIndex: number; sets: PreviousSet[] }
  | { type: 'reset'; draft: SessionDraft }

/** Set baru = rep 0, beban 0 (input kosong; validasi menagih isi). */
const SET_KOSONG: WorkoutSet = { setNumber: 1, reps: 0, weight: 0 }

/**
 * Turunkan `order`/`setNumber` dari posisi array — angka ini
 * SELALU hasil turunan, bukan input pengguna (§8.5: "bukan
 * sumber kebenaran di state"). Dipanggil setiap aksi struktural.
 *
 * Diekspor untuk T2-17: data muat edit dinormalisasi SEBELUM jadi
 * `baseline`, karena DB menyimpan `exercise_order` 1-based (constraint
 * `> 0`, §5.3) sedangkan state editor 0-based — tanpa ini draft hasil
 * `init` dianggap "berbeda" dari baseline padahal pengguna belum
 * mengubah apa pun.
 */
export function turunkanUrut(draft: SessionDraft): SessionDraft {
  return {
    ...draft,
    exercises: draft.exercises.map((entry, indeks) => ({
      ...entry,
      order: indeks,
      sets: entry.sets.map((set, i) => ({ ...set, setNumber: i + 1 })),
    })),
  }
}

/** Apakah index valid untuk array berpanjang `panjang`? */
const ada = (panjang: number, index: number) =>
  Number.isInteger(index) && index >= 0 && index < panjang

export function editorReducer(state: SessionDraft, action: EditorAction): SessionDraft {
  switch (action.type) {
    case 'init':
    case 'reset':
      // Keduanya mengganti seluruh state dengan draft yang diberikan
      // (pemulihan draft T2-14 / muat data edit T2-17 / Buang draft
      // O04 T2-15).
      return turunkanUrut(action.draft)

    case 'setName':
      return { ...state, name: action.value }

    case 'setDate':
      return { ...state, workoutDate: action.value }

    case 'setNotes':
      return { ...state, notes: action.value }

    case 'addExercise':
      // Di urutan akhir, selalu 1 set kosong (§8.5). Duplikat
      // dibolehkan (§6.4 Q6) — tidak ada dedupe di reducer.
      return turunkanUrut({
        ...state,
        exercises: [
          ...state.exercises,
          {
            exerciseId: action.exercise.id,
            order: 0, // diturunkan ulang
            exercise: action.exercise,
            sets: [{ ...SET_KOSONG }],
          },
        ],
      })

    case 'removeExercise': {
      if (!ada(state.exercises.length, action.index)) return state
      return turunkanUrut({
        ...state,
        exercises: state.exercises.filter((_, i) => i !== action.index),
      })
    }

    case 'addSet': {
      const entry = state.exercises[action.exerciseIndex]
      if (!entry) return state
      const exercises = [...state.exercises]
      exercises[action.exerciseIndex] = {
        ...entry,
        sets: [...entry.sets, { ...SET_KOSONG }],
      }
      return turunkanUrut({ ...state, exercises })
    }

    case 'updateSet': {
      const entry = state.exercises[action.exerciseIndex]
      if (!entry || !ada(entry.sets.length, action.setIndex)) return state
      const sets = [...entry.sets]
      // `setNumber` dalam patch diabaikan oleh turunkanUrut — angka
      // urut selalu diturunkan dari posisi.
      sets[action.setIndex] = { ...sets[action.setIndex], ...action.patch }
      const exercises = [...state.exercises]
      exercises[action.exerciseIndex] = { ...entry, sets }
      return turunkanUrut({ ...state, exercises })
    }

    case 'removeSet': {
      const entry = state.exercises[action.exerciseIndex]
      if (!entry || !ada(entry.sets.length, action.setIndex)) return state
      const exercises = [...state.exercises]
      exercises[action.exerciseIndex] = {
        ...entry,
        sets: entry.sets.filter((_, i) => i !== action.setIndex),
      }
      return turunkanUrut({ ...state, exercises })
    }

    case 'copySets': {
      const entry = state.exercises[action.exerciseIndex]
      if (!entry) return state
      // D9: mengganti seluruh set aktif exercise. Bodyweight
      // dipaksa 0; weighted & weighted_bodyweight dipertahankan
      // (§8.5).
      const bodyweight = entry.exercise?.trackingType === 'bodyweight'
      const sets: WorkoutSet[] = action.sets.map((prev) => ({
        setNumber: 1, // diturunkan ulang
        reps: prev.reps,
        weight: bodyweight ? 0 : prev.weight,
      }))
      const exercises = [...state.exercises]
      exercises[action.exerciseIndex] = { ...entry, sets }
      return turunkanUrut({ ...state, exercises })
    }

    default:
      return state
  }
}

// ------------------------------------------------------------
// Helper aksi editor (T2-13) — tanpa menambah action type di
// kontrak §8.5
// ------------------------------------------------------------

/**
 * Nilai untuk tombol **Salin set terakhir** (UI_UX §6.3): set
 * terakhir **yang terisi** (reps atau weight > 0) pada exercise
 * yang sama, menjadi set BARU (append — dapat diedit).
 *
 * - `bodyweight` → `weight` dipaksa `0` (§7.7/§8.5).
 * - `null` bila belum ada set berisi → tombol tidak dirender
 *   ("hanya muncul bila ada minimal satu set berisi nilai").
 */
export function setSalinanTerakhir(entry: WorkoutExercise): { reps: number; weight: number } | null {
  const bodyweight = entry.exercise?.trackingType === 'bodyweight'
  for (let i = entry.sets.length - 1; i >= 0; i--) {
    const set = entry.sets[i]
    if (set.reps > 0 || set.weight > 0) {
      return { reps: set.reps, weight: bodyweight ? 0 : set.weight }
    }
  }
  return null
}

/**
 * Kembalikan set yang baru dihapus ke posisi semula — dipakai
 * **Undo** toast "Set dihapus." (§6.3, §11: 5 detik).
 *
 * Basisnya draft **terkini** (`draftRef` di halaman), bukan
 * snapshot lama, sehingga perubahan lain di jendela 5 detik tidak
 * ikut hilang. Dilakukan lewat aksi `reset` yang sudah ada di
 * kontrak §8.5 (ganti seluruh state dengan draft yang diberikan).
 * `turunkanUrut()` menghitung ulang nomor set (1..n).
 */
export function sisipkanSet(
  draft: SessionDraft,
  exerciseIndex: number,
  setIndex: number,
  set: WorkoutSet,
): SessionDraft {
  if (!ada(draft.exercises.length, exerciseIndex)) return draft
  const entry = draft.exercises[exerciseIndex]
  const posisi = Math.min(Math.max(setIndex, 0), entry.sets.length)
  const exercises = [...draft.exercises]
  exercises[exerciseIndex] = {
    ...entry,
    sets: [...entry.sets.slice(0, posisi), { ...set }, ...entry.sets.slice(posisi)],
  }
  return turunkanUrut({ ...draft, exercises })
}

// ------------------------------------------------------------
// State awal & ringkasan (derivatif) — dipakai WorkoutEditorPage
// ------------------------------------------------------------

export type EditorMode = 'create' | 'edit'

/**
 * State awal editor:
 * - **create**: nama default mengikuti tanggal (§7.4/keputusan
 *   D7 dengan tahun: "Workout 5 Des 2026") + tanggal hari ini
 *   versi lokal.
 * - **edit**: draft KOSONG — data server baru dimuat pada T2-17
 *   (dispatch `init`), sesuai acceptance T2-10.
 */
export function draftAwal(mode: EditorMode): SessionDraft {
  if (mode === 'edit') {
    return { name: '', workoutDate: '', notes: '', exercises: [] }
  }
  const hari = todayISO()
  return {
    name: defaultSessionName(hari),
    workoutDate: hari,
    notes: '',
    exercises: [],
  }
}

export interface RingkasanDraft {
  exerciseCount: number
  setCount: number
  /** `null` = tanpa external load → UI menampilkan `N/A` (§7.1/§7.6). */
  volume: number | null
}

/**
 * Ringkasan turunan dari state (bukan field yang disimpan):
 * dihitung ulang setiap render agar selalu mengikuti kalkulasi
 * §7 (volume `null` ≠ 0). Dipakai ringkasan editor kini dan
 * sticky save bar (T2-16, UI_UX D8).
 */
export function ringkasanDraft(draft: SessionDraft): RingkasanDraft {
  return {
    exerciseCount: draft.exercises.length,
    setCount: draft.exercises.reduce((n, entry) => n + entry.sets.length, 0),
    volume: sessionVolume(draft.exercises),
  }
}
