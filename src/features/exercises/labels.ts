// ============================================================
// EVOLTRA — label domain exercise (UI_UX_SPEC.md §6.4, §6.12)
//
// Satu sumber label kategori & tipe tracking untuk seluruh UI
// (Exercise Library, Exercise Picker, form O07). Istilah teknis
// (`weight_training`, `weighted_bodyweight`, ...) tidak pernah
// tampil ke pengguna (§6.12, D19).
// ============================================================

import type { ExerciseCategory, TrackingType } from '@/types/domain'

/** Label kategori untuk chip, baris daftar, dan meta. */
export const LABEL_KATEGORI: Record<ExerciseCategory, string> = {
  weight_training: 'Weight training',
  calisthenics: 'Calisthenics',
}

/** Label tipe tracking dalam bahasa manusia. */
export const LABEL_TRACKING: Record<TrackingType, string> = {
  weighted: 'Berbeban',
  bodyweight: 'Bodyweight',
  weighted_bodyweight: 'Bodyweight + beban',
}
