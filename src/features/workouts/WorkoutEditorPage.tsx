// ============================================================
// EVOLTRA — WorkoutEditorPage (UI_UX_SPEC.md §6.3 P03/P04,
// TECH_SPEC.md §8.1, §8.5, backlog T2-10)
//
// Route editor adalah MODE FOKUS (D3/D8) — dirender di luar
// AppLayout, jadi halaman ini membungkus dirinya sendiri (tanpa
// bottom nav/top nav). Navigasi keluar hanya lewat header editor
// (kembali) + konfirmasi buang draft (T2-15).
//
// Cakupan T2-10/T2-11/T2-12/T2-13:
// - `useReducer` editor dengan action §8.5 (editor-reducer.ts).
// - Mode create: nama default + tanggal hari ini (§7.4/D7);
//   mode edit: state kosong sampai T2-17 memuat data (`init`).
// - Tombol **Tambah Exercise** membuka `ExercisePicker` (O01,
//   T2-02); pilih → `addExercise` (1 set kosong) + toast
//   **"X ditambahkan."** (§6.4 "Interaksi tambah") + **fokus ke
//   input reps set pertama** (§6.3 "Default & asumsi").
// - **`SessionForm`** (T2-11): info sesi (nama/tanggal/catatan)
//   terhubung ke reducer; validasi inline + fokus field pertama
//   yang salah saat submit (§8.8).
// - **`ExerciseBlock` + `SetRow`** (T2-12): render set per
//   `tracking_type` (§7.7), volume per exercise (`null` → N/A),
//   dua render kartu/tabel (D4).
// - **Aksi set** (T2-13): Tambah Set (`addSet`), Salin set
//   terakhir (set terakhir yang terisi → set baru; bodyweight
//   dipaksa 0), Hapus set (`removeSet`) + toast **"Set dihapus."**
//   ber-**Urungkan** 5 detik (§6.3/§11).
// - Ringkasan **derivatif** (`ringkasanDraft`): hitungan + volume
//   mengikuti kalkulasi §7 — `null` tampil **N/A**, bukan 0 kg
//   (§7.1/§7.6, acceptance T2-10).
//
// TODO(T2-16): `SessionForm.onValidSubmit` → simpan workout;
// ringkasan pindah ke sticky save bar mobile (D8) + tombol simpan
// di header desktop.
// ============================================================

import { useEffect, useReducer, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useToast } from '@/components/ui/Toast'
import { formatNumberID } from '@/lib/calculations'
import type { Exercise, SessionDraft } from '@/types/domain'
import { ExercisePicker } from './components/ExercisePicker'
import { ExerciseBlock } from './components/ExerciseBlock'
import { SessionForm, type SessionFormPatch } from './components/SessionForm'
import {
  draftAwal,
  editorReducer,
  ringkasanDraft,
  setSalinanTerakhir,
  sisipkanSet,
  type EditorMode,
} from './editor-reducer'

const IKON_TAMBAH = (
  <svg
    aria-hidden="true"
    className="h-5 w-5"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
  >
    <path d="M12 5v14M5 12h14" />
  </svg>
)

export function WorkoutEditorPage() {
  const { id } = useParams()
  const mode: EditorMode = id ? 'edit' : 'create'
  const judul = mode === 'edit' ? 'Edit Workout' : 'Workout Baru'

  const [draft, dispatch] = useReducer(editorReducer, mode, draftAwal)
  const [pickerTerbuka, setPickerTerbuka] = useState(false)
  // Index exercise yang baru ditambahkan → SetRow pertamanya
  // mendapat `autoFokus` (§6.3 "Default & asumsi").
  const [fokusSet, setFokusSet] = useState<number | null>(null)
  const toast = useToast()

  // Bersihkan penanda setelah kesempatan pertama agar remount yang
  // tidak terkait (mis. reorder) tidak ikut mencuri fokus.
  useEffect(() => {
    if (fokusSet === null) return undefined
    const t = window.setTimeout(() => setFokusSet(null), 1000)
    return () => window.clearTimeout(t)
  }, [fokusSet])

  const ringkasan = ringkasanDraft(draft)
  const teksVolume =
    ringkasan.volume === null ? 'N/A' : `${formatNumberID(ringkasan.volume)} kg`

  // §6.4 "Interaksi tambah": exercise masuk di akhir daftar (1 set
  // kosong) + toast singkat. Duplikat dibolehkan (Q6).
  const tambahExercise = (exercise: Exercise) => {
    const indeksBaru = draft.exercises.length
    dispatch({ type: 'addExercise', exercise })
    toast.success(`${exercise.name} ditambahkan.`)
    setFokusSet(indeksBaru)
  }

  // Draft terkini untuk Undo hapus set (§6.3: 5 detik) — agar
  // perubahan lain di jendela tersebut tidak ikut hilang.
  const draftRef = useRef<SessionDraft>(draft)
  useEffect(() => {
    draftRef.current = draft
  }, [draft])

  // --- Aksi set (T2-13, §6.3 "Set row — aturan interaksi") ---

  /** Tambah Set: satu baris KOSONG di bawah, tanpa menyalin nilai. */
  const tambahSet = (exerciseIndex: number) => {
    dispatch({ type: 'addSet', exerciseIndex })
  }

  /** Hapus set: langsung hapus (tanpa dialog) + toast Urungkan. */
  const hapusSet = (exerciseIndex: number, setIndex: number) => {
    const set = draft.exercises[exerciseIndex]?.sets[setIndex]
    if (!set) return
    dispatch({ type: 'removeSet', exerciseIndex, setIndex })
    toast.undo('Set dihapus.', () => {
      // Kembalikan ke posisi semula di atas draft TERKINI.
      dispatch({ type: 'reset', draft: sisipkanSet(draftRef.current, exerciseIndex, setIndex, set) })
    })
  }

  /**
   * Salin set terakhir: set baru berisi reps/weight dari set
   * terakhir yang terisi (§6.3); bodyweight dipaksa `weight = 0`
   * (§7.7/§8.5). Komposisi `addSet` + `updateSet` — kontrak action
   * §8.5 tidak ditambah.
   */
  const salinSetTerakhir = (exerciseIndex: number) => {
    const entry = draft.exercises[exerciseIndex]
    if (!entry) return
    const salinan = setSalinanTerakhir(entry)
    if (!salinan) return
    const setIndex = entry.sets.length
    dispatch({ type: 'addSet', exerciseIndex })
    dispatch({ type: 'updateSet', exerciseIndex, setIndex, patch: salinan })
  }

  // Patch SessionForm → action reducer §8.5 (hanya field yang
  // berubah dikirim).
  const ubahForm = (patch: SessionFormPatch) => {
    if (patch.name !== undefined) dispatch({ type: 'setName', value: patch.name })
    if (patch.workoutDate !== undefined) dispatch({ type: 'setDate', value: patch.workoutDate })
    if (patch.notes !== undefined) dispatch({ type: 'setNotes', value: patch.notes })
  }

  return (
    <div className="min-h-screen bg-bg pb-[calc(env(safe-area-inset-bottom)+5rem)] pt-[calc(env(safe-area-inset-top)+1rem)]">
      <div className="mx-auto w-full max-w-5xl px-4">
        <header className="mb-4">
          <h1 className="text-xl font-bold text-ink">{judul}</h1>
        </header>

        {/* Info sesi (§6.3 "Anatomi"): nama default terisi di mode
            create (draftAwal), tanggal hari ini; catatan di balik
            disclosure. Validasi inline + fokus field pertama salah
            (T2-11). TODO(T2-16): `onValidSubmit` → simpan workout. */}
        <SessionForm
          name={draft.name}
          workoutDate={draft.workoutDate}
          notes={draft.notes}
          onChange={ubahForm}
        />

        {/* Ringkasan derivatif (§8.5 "secara derivatif"): hitungan
            langsung mengikuti state; `null` → N/A, bukan 0 (§7.1).
            TODO(T2-16): pindah ke sticky save bar (D8). */}
        <div
          aria-label="Ringkasan sesi"
          className="mb-4 rounded-card border border-line bg-surface px-3 py-2 text-sm text-ink-muted"
        >
          {ringkasan.exerciseCount} exercise · {ringkasan.setCount} set · Volume:{' '}
          <span className="font-semibold text-ink">{teksVolume}</span>
        </div>

        {/* Daftar exercise (§6.3 wireframe): kartu ExerciseBlock —
            urutan = posisi state; `exercise` terisi oleh picker
            (create) atau T2-17 (edit). */}
        {draft.exercises.length > 0 && (
          <ul aria-label="Exercise dalam sesi" className="mb-4 space-y-4">
            {draft.exercises.map((entry, indeks) =>
              entry.exercise ? (
                <ExerciseBlock
                  key={`${entry.exerciseId}-${indeks}`}
                  nomor={indeks + 1}
                  entry={entry}
                  fokusSet={fokusSet === indeks}
                  onChangeSet={(setIndex, patch) =>
                    dispatch({ type: 'updateSet', exerciseIndex: indeks, setIndex, patch })
                  }
                  onTambahSet={() => tambahSet(indeks)}
                  onHapusSet={(setIndex) => hapusSet(indeks, setIndex)}
                  onSalinSetTerakhir={() => salinSetTerakhir(indeks)}
                />
              ) : null, // T2-17 mengisi `exercise` saat memuat data edit
            )}
          </ul>
        )}

        {/* Pemicu picker (§6.3 wireframe: dashed, full width). */}
        <button
          type="button"
          onClick={() => setPickerTerbuka(true)}
          className={[
            'flex w-full items-center justify-center gap-2 rounded-card border-2 border-dashed border-line',
            'px-4 py-4 text-sm font-semibold text-ink transition-colors hover:border-primary hover:text-primary',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
          ].join(' ')}
        >
          {IKON_TAMBAH}
          Tambah Exercise
        </button>

        <ExercisePicker
          open={pickerTerbuka}
          onClose={() => setPickerTerbuka(false)}
          onSelect={tambahExercise}
          usedExerciseIds={draft.exercises.map((entry) => entry.exerciseId)}
        />
      </div>
    </div>
  )
}

export default WorkoutEditorPage
