// ============================================================
// EVOLTRA — WorkoutEditorPage (UI_UX_SPEC.md §6.3 P03/P04,
// TECH_SPEC.md §8.1, §8.2)
//
// PLACEHOLDER (T1-16): route editor adalah MODE FOKUS (D3/D8) —
// dirender di luar AppLayout, jadi halaman ini membungkus dirinya
// sendiri (tanpa bottom nav/top nav).
//
// Judul mengikuti wireframe §6.3: "Workout Baru" (create) /
// "Edit Workout" (edit). Konten sungguhan (nama, tanggal, catatan,
// blok exercise, sticky save bar) diisi pada task editor.
// ============================================================

import { useParams } from 'react-router-dom'

export function WorkoutEditorPage() {
  const { id } = useParams()
  const judul = id ? 'Edit Workout' : 'Workout Baru'

  return (
    <div className="min-h-screen bg-bg pt-[calc(env(safe-area-inset-top)+1rem)]">
      <div className="mx-auto w-full max-w-3xl px-4">
        <header className="mb-4">
          <h1 className="text-xl font-bold text-ink">{judul}</h1>
        </header>

        {/* TODO: konten editor (§6.3) — header [←]/judul/aksi simpan,
            form sesi, blok exercise, dan sticky save bar mobile (§8.2). */}
      </div>
    </div>
  )
}

export default WorkoutEditorPage
