// ============================================================
// EVOLTRA — Baris daftar exercise (UI_UX_SPEC.md §6.12)
//
// Anatomi baris §6.12: nama (font-medium) + badge kepemilikan
// ("Bawaan" | "Milik saya") + meta "Kategori · Tipe tracking".
// Baris TIDAK klikable — aksi edit/hapus hanya untuk custom
// (iconButton ⋯) dan disediakan slot `actions`; built-in tidak
// pernah mendapat menu aksi (§6.12: jelaskan via badge/helper,
// bukan tombol yang gagal).
// ============================================================

import type { ReactNode } from 'react'
import type { Exercise } from '@/types/domain'
import { LABEL_KATEGORI, LABEL_TRACKING } from '../labels'

export interface ExerciseListItemProps {
  exercise: Exercise
  /** Catatan tambahan di bawah meta (mis. "Sudah ada di sesi ini"). */
  note?: ReactNode
  /**
   * Slot aksi (tombol edit/hapus ⋯). Hanya dirender untuk exercise
   * milik pengguna; untuk built-in diabaikan agar katalog bawaan
   * tidak pernah menampilkan menu yang tidak berfungsi.
   */
  actions?: ReactNode
}

export function ExerciseListItem({ exercise, note, actions }: ExerciseListItemProps) {
  const milikSaya = exercise.isCustom

  return (
    <li className="flex items-center gap-3 border-b border-line px-3 py-3 last:border-b-0">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-medium text-ink">{exercise.name}</p>
          <span
            className={[
              'shrink-0 rounded-full px-2 py-0.5 text-xs font-medium',
              milikSaya ? 'bg-primary-soft text-primary' : 'bg-bg text-ink-muted',
            ].join(' ')}
          >
            {milikSaya ? 'Milik saya' : 'Bawaan'}
          </span>
        </div>

        <p className="mt-0.5 truncate text-xs text-ink-muted">
          {LABEL_KATEGORI[exercise.category]} · {LABEL_TRACKING[exercise.trackingType]}
        </p>

        {note && <p className="mt-1 text-xs text-ink-muted">{note}</p>}
      </div>

      {milikSaya && actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
    </li>
  )
}

export default ExerciseListItem
