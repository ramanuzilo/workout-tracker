// ============================================================
// EVOLTRA — penyimpanan draft (TECH_SPEC.md §8.6, backlog
// T1-14 + T2-14)
//
// Aturan §8.6 yang dipegang:
// - Key: `workout-draft:v1:{userId}:new` (create) atau
//   `workout-draft:v1:{userId}:{sessionId}` (edit).
// - Autosave debounce 500 ms setiap perubahan reducer
//   (`DRAFT_DEBOUNCE_MS`; pemicunya di WorkoutEditorPage).
// - Draft hanya dipulihkan untuk user yang sama; draft milik
//   user lain **dihapus** (perangkat bersama, §8.6 + acceptance
//   T2-14: "Draft user A tidak dipulihkan untuk user B dan
//   dihapus").
// - Setelah save sukses / delete / logout / error parsing:
//   draft dihapus. Logout sudah lewat `clearDraftsForUser`
//   (T1-14); save/delete menyusul T2-16/T2-18.
// - Draft tidak berisi data user lain dan tidak disinkronkan
//   ke server (hanya localStorage).
// - SEMUA akses `localStorage` dibungkus try/catch — bila tidak
//   tersedia, editor tetap berfungsi tanpa draft.
// ============================================================

import type { SessionDraft } from '@/types/domain'

/** Prefix key localStorage untuk draft sesi (§8.6). */
export const DRAFT_KEY_PREFIX = 'workout-draft:v1:'

/** Debounce autosave (§8.6: 500 ms setiap perubahan reducer). */
export const DRAFT_DEBOUNCE_MS = 500

/** `new` untuk mode create; `{sessionId}` untuk mode edit (§8.6). */
export type DraftSesiId = string

/** Key lengkap `workout-draft:v1:{userId}:{sesiId}` (§8.6). */
export function draftKey(userId: string, sesiId: DraftSesiId): string {
  return `${DRAFT_KEY_PREFIX}${userId}:${sesiId}`
}

/**
 * Validasi shape ringan hasil `JSON.parse`. JSON yang valid tetapi
 * bukan `SessionDraft` (corrupt/partial) dianggap **error parsing**
 * → key dihapus (§8.6), supaya banner tidak menawarkan draft rusak.
 */
function draftValid(hasil: unknown): hasil is SessionDraft {
  if (typeof hasil !== 'object' || hasil === null) return false
  const d = hasil as Partial<SessionDraft>
  if (typeof d.name !== 'string') return false
  if (typeof d.workoutDate !== 'string') return false
  if (typeof d.notes !== 'string') return false
  if (!Array.isArray(d.exercises)) return false
  if (d.id !== undefined && typeof d.id !== 'string') return false
  return true
}

/** Hapus satu key tanpa melempar (localStorage bisa diblokir). */
function hapusKey(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    // storage diblokir: lanjut tanpa draft (§8.6).
  }
}

/**
 * Simpan draft (autosave §8.6). Kegagalan storage ditelan — autosave
 * tidak boleh memutus alur mengetik.
 */
export function simpanDraft(userId: string, sesiId: DraftSesiId, draft: SessionDraft): void {
  if (!userId) return
  try {
    localStorage.setItem(draftKey(userId, sesiId), JSON.stringify(draft))
  } catch {
    // localStorage penuh/diblokir: editor tetap berfungsi tanpa draft.
  }
}

/**
 * Muat draft untuk user + sesi aktif (§8.6).
 *
 * - Tidak ada key → `null`.
 * - JSON rusak / shape bukan `SessionDraft` → **key dihapus**
 *   (error parsing) lalu `null`.
 * - localStorage diblokir → `null` (tanpa throw).
 *
 * Key sudah menyertakan `userId`, sehingga draft milik user lain
 * tidak pernah dipulihkan di sini — pembersihannya lewat
 * `hapusDraftUserLain()`.
 */
export function muatDraft(userId: string, sesiId: DraftSesiId): SessionDraft | null {
  if (!userId) return null
  const key = draftKey(userId, sesiId)
  try {
    const teks = localStorage.getItem(key)
    if (teks === null) return null

    let hasil: unknown
    try {
      hasil = JSON.parse(teks)
    } catch {
      // Error parsing → draft dihapus (§8.6).
      hapusKey(key)
      return null
    }

    if (!draftValid(hasil)) {
      hapusKey(key)
      return null
    }
    return hasil
  } catch {
    // localStorage diblokir saat membaca: tanpa draft, tanpa throw.
    return null
  }
}

/** Hapus draft satu sesi (setelah Buang draft / save sukses / delete). */
export function hapusDraft(userId: string, sesiId: DraftSesiId): void {
  if (!userId) return
  hapusKey(draftKey(userId, sesiId))
}

/**
 * Hapus semua draft yang BUKAN milik `userId` (§8.6: "draft milik
 * user lain diabaikan dan dihapus"). Dipanggil saat mount editor —
 * mis. user B membuka editor di perangkat yang tadi dipakai user A
 * (draft A tidak boleh ditawarkan ke B dan tidak boleh tertinggal).
 */
export function hapusDraftUserLain(userId: string): void {
  if (!userId) return

  try {
    const prefixMilik = `${DRAFT_KEY_PREFIX}${userId}:`
    const kunciDihapus: string[] = []

    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (
        key !== null &&
        key.startsWith(DRAFT_KEY_PREFIX) &&
        !key.startsWith(prefixMilik)
      ) {
        kunciDihapus.push(key)
      }
    }

    for (const key of kunciDihapus) localStorage.removeItem(key)
  } catch {
    // storage diblokir: lewati pembersihan, editor tetap jalan.
  }
}

/**
 * Menghapus semua draft milik `userId` dari localStorage (§8.6).
 *
 * Key berformat `workout-draft:v1:{userId}:{sessionId}` sehingga cukup
 * mencocokkan prefix. Dipanggil `signOut` (§8.3) — logout tidak boleh
 * gagal hanya karena draft tidak bisa dihapus.
 */
export function clearDraftsForUser(userId: string): void {
  if (!userId) return

  try {
    const prefix = `${DRAFT_KEY_PREFIX}${userId}:`
    const kunciDihapus: string[] = []

    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (key !== null && key.startsWith(prefix)) kunciDihapus.push(key)
    }

    for (const key of kunciDihapus) localStorage.removeItem(key)
  } catch {
    // localStorage diblokir (private mode/kebijakan browser): editor
    // tetap berfungsi tanpa draft (§8.6 paragraf terakhir).
  }
}
