// ============================================================
// EVOLTRA — penyimpanan draft (TECH_SPEC.md §8.6)
//
// Cakupan T1-14: hanya `clearDraftsForUser`, dipanggil oleh
// `signOut` (§8.3) agar tidak ada draft pengguna tersisa di
// perangkat bersama setelah logout.
//
// TODO(T2-14): autosave debounce 500 ms, pemulihan draft saat
// mount, banner "Lanjutkan draft?", penghapusan setelah save/delete,
// dan penghapusan draft milik user lain yang terdeteksi (§8.6).
// ============================================================

/** Prefix key localStorage untuk draft sesi (§8.6). */
export const DRAFT_KEY_PREFIX = 'workout-draft:v1:'

/**
 * Menghapus semua draft milik `userId` dari localStorage (§8.6).
 *
 * Key berformat `workout-draft:v1:{userId}:{sessionId}` sehingga cukup
 * mencocokkan prefix. Semua akses localStorage dibungkus try/catch —
 * bila storage tidak tersedia, fungsi ini tetap aman dipanggil dan
 * logout tidak gagal hanya karena draft tidak bisa dihapus.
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
