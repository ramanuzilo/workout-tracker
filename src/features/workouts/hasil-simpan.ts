// ============================================================
// EVOLTRA — diff hasil simpan mode edit (T4-12 #5,
// UI_UX_SPEC.md §6.6 "Setelah simpan")
//
// Kontrak: setelah Simpan sukses di MODE EDIT, editor mengirim
// `HasilSimpanEdit` lewat `location.state` ke Session Detail:
// - `exerciseBaru` → scroll ke card exercise baru (append-only:
//   exercise baru selalu di akhir daftar §6.4).
// - `nilaiBerubah`  → scroll ke card + highlight cell Reps/Beban
//   set yang berubah.
// - `null`          → tanpa scroll/highlight (perilaku lama).
//
// Keputusan user (opsi C, cakupan mode edit saja):
// - create TIDAK dikirim (sesi baru → mendarat di atas wajar);
// - exercise DIHAPUS / susunan exerciseId tidak cocok → `null`
//   (urutan bergeser → perbandingan posisi tidak dapat dipercaya;
//   lebih baik tanpa sorot daripada sorot yang salah);
// - perubahan nama/tanggal/catatan saja → `null` (bukan sasaran).
// ============================================================

import type { SessionDraft } from '@/types/domain'

/** Informasi yang diteruskan editor → Session Detail via router state. */
export type HasilSimpanEdit =
  | { jenis: 'exerciseBaru'; index: number }
  | { jenis: 'nilaiBerubah'; index: number; sets: number[] }

/**
 * Bandingkan draft tersimpan vs baseline (data server saat halaman
 * edit dibuka) → titik scroll/highlight untuk Session Detail.
 *
 * Murni & tanpa efek samping — diuji langsung di
 * `hasil-simpan.test.ts` dan lewat navigasi di test editor.
 */
export function hitungHasilSimpan(
  draft: SessionDraft,
  baseline: SessionDraft,
): HasilSimpanEdit | null {
  // Exercise baru = append → yang baru selalu di akhir daftar.
  if (draft.exercises.length > baseline.exercises.length) {
    return { jenis: 'exerciseBaru', index: draft.exercises.length - 1 }
  }
  // Jumlah berkurang (penghapusan) atau tak cocok → tanpa sorot.
  if (draft.exercises.length !== baseline.exercises.length) return null

  for (let i = 0; i < draft.exercises.length; i++) {
    const d = draft.exercises[i]
    const b = baseline.exercises[i]
    // Susunan berbeda (removal+add dsb.) → posisi tak terpercaya.
    if (d.exerciseId !== b.exerciseId) return null

    const sets: number[] = []
    const n = Math.max(d.sets.length, b.sets.length)
    for (let s = 0; s < n; s++) {
      const ds = d.sets[s]
      const bs = b.sets[s]
      // Set ditambah/dihapus juga dianggap berubah (reps/beban
      // pada posisi itu tidak lagi sama).
      if (!ds || !bs || ds.reps !== bs.reps || ds.weight !== bs.weight) sets.push(s)
    }
    if (sets.length > 0) return { jenis: 'nilaiBerubah', index: i, sets }
  }
  return null
}
