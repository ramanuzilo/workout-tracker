// ============================================================
// EVOLTRA — validasi form workout (TECH_SPEC.md §7.5, backlog T2-08)
//
// Fungsi murni: terima raw string → pesan error ramah atau null.
// Pesan mengikuti §7.5 (kontrak kode di spec); pesan relasi
// mengikuti tabel "Pola validasi yang konsisten" (UI_UX §11.5).
//
// D19: input beban menerima koma ATAU titik sebagai pemisah
// desimal; `normalizeDecimal` menyeragamkan ke titik SEBELUM
// `Number()` dan sebelum dikirim ke RPC — `62,5` dan `62.5`
// menyimpan nilai yang sama (§7.5 aturan tambahan).
// ============================================================

import type { SessionDraft } from '@/types/domain'

export const MAX_REPS = 9999
export const MAX_WEIGHT = 99999.99
export const MAX_NAME = 100

/**
 * Seragamkan pemisah desimal: trim + koma → titik (D19).
 * Dipakai `validateWeight` dan call site sebelum `Number()`/RPC.
 */
export function normalizeDecimal(raw: string): string {
  return raw.trim().replace(',', '.')
}

/** Reps: bilangan bulat > 0, maks `MAX_REPS`. */
export function validateReps(raw: string): string | null {
  const v = raw.trim()
  if (v === '') return 'Reps wajib diisi.'
  if (!/^\d+$/.test(v)) return 'Reps harus bilangan bulat.'
  const n = Number(v)
  if (n <= 0) return 'Reps harus lebih dari 0.'
  if (n > MAX_REPS) return `Reps maksimal ${MAX_REPS}.`
  return null
}

/** Beban: ≥ 0, maks 2 desimal; koma/titik diterima (D19). */
export function validateWeight(raw: string): string | null {
  const v = normalizeDecimal(raw)
  if (v === '') return 'Beban wajib diisi (isi 0 untuk bodyweight).'
  if (v.startsWith('-')) return 'Beban tidak boleh negatif.'
  if (!/^\d+(\.\d{1,2})?$/.test(v)) {
    return 'Beban harus angka (koma atau titik), maksimal 2 desimal.'
  }
  const n = Number(v)
  if (n > MAX_WEIGHT) return `Beban maksimal ${MAX_WEIGHT}.`
  return null
}

/** Nama sesi: wajib terisi, maks `MAX_NAME` karakter. */
export function validateSessionName(raw: string): string | null {
  const v = raw.trim()
  if (v === '') return 'Nama sesi wajib diisi.'
  if (v.length > MAX_NAME) return `Nama sesi maksimal ${MAX_NAME} karakter.`
  return null
}

/**
 * Tanggal `YYYY-MM-DD` valid kalender — round-trip check menolak
 * tanggal mustahil seperti `2026-02-31` (dikonstruksi `new Date`
 * lalu dibandingkan komponennya).
 */
export function validateWorkoutDate(raw: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw)
  if (!match) return 'Tanggal tidak valid.'

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return 'Tanggal tidak valid.'
  }
  return null
}

// ------------------------------------------------------------
// Validasi draft lengkap (§7.5)
//
// - minimal 1 exercise → `exercises`
// - setiap exercise minimal 1 set → `exercises`
// - reps/weight per set → `sets` dengan key `${indeksExercise}-${indeksSet}`
//   (indeks array, selalu ada — exercise draft baru belum punya id)
//
// SEMUA error dikumpulkan sekaligus (bukan berhenti di yang
// pertama) agar ringkasan error di atas aksi utama bisa tampil
// (UI_UX §11.5).
// ------------------------------------------------------------

export interface DraftErrors {
  name?: string
  workoutDate?: string
  exercises?: string
  /** Key: `${indeksExercise}-${indeksSet}`. */
  sets: Record<string, { reps?: string; weight?: string }>
}

export function validateDraft(draft: SessionDraft): DraftErrors {
  const errors: DraftErrors = { sets: {} }

  const name = validateSessionName(draft.name)
  if (name) errors.name = name

  const tanggal = validateWorkoutDate(draft.workoutDate)
  if (tanggal) errors.workoutDate = tanggal

  if (draft.exercises.length === 0) {
    errors.exercises = 'Tambahkan minimal satu exercise.'
  } else if (draft.exercises.some((entry) => entry.sets.length === 0)) {
    errors.exercises = 'Setiap exercise minimal memiliki satu set.'
  }

  draft.exercises.forEach((entry, indeksExercise) => {
    entry.sets.forEach((set, indeksSet) => {
      const reps = validateReps(String(set.reps))
      const weight = validateWeight(String(set.weight))
      if (reps || weight) {
        errors.sets[`${indeksExercise}-${indeksSet}`] = {
          ...(reps ? { reps } : {}),
          ...(weight ? { weight } : {}),
        }
      }
    })
  })

  return errors
}
