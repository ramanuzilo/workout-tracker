// ============================================================
// EVOLTRA — invalidasi daftar exercise (TECH_SPEC.md §8.4,
// backlog T2-04)
//
// `useExercises` (T2-01) sengaja tanpa cache lintas komponen:
// setiap instance menjalankan query sendiri. Agar "daftar
// di-refetch setelah mutasi sukses" tetap terpenuhi tanpa
// menghubungkan hook mutasi ke setiap halaman, ada sinyal
// invalidasi kecil ini:
//
//   - mutasi sukses (create/update/delete) → `invalidateExerciseList()`
//   - SEMUA `useExercises` yang sedang hidup → `refetch()`
//
// Modul ini murni tanpa dependensi (bukan hook) agar aman dipakai
// dari mana pun dan mudah diuji.
// ============================================================

type Pendengar = () => void

/** Listener aktif — Set menjamin langganan unik & aman dihapus. */
const pendengar = new Set<Pendengar>()

/**
 * Berlangganan perubahan daftar exercise.
 *
 * @returns fungsi untuk berhenti berlangganan (dipakai cleanup efek).
 */
export function subscribeExerciseList(pendengarBaru: Pendengar): () => void {
  pendengar.add(pendengarBaru)
  return () => {
    pendengar.delete(pendengarBaru)
  }
}

/**
 * Beritahu semua pengamat bahwa daftar exercise sudah berubah.
 *
 * Dipanggil oleh hook mutasi SETELAH operasi sukses; kegagalan tidak
 * boleh memicu refetch (data tidak berubah).
 */
export function invalidateExerciseList(): void {
  // Salin dulu: listener boleh berhenti langganan saat dispatch berjalan.
  for (const fn of [...pendengar]) fn()
}

/** Jumlah langganan aktif — untuk diagnostik/test. */
export function jumlahPendengarExerciseList(): number {
  return pendengar.size
}
