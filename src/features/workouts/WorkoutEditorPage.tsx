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
// - **Draft recovery** (T2-14, §8.6): autosave debounce 500 ms
//   per perubahan reducer (localStorage, tanpa sinkron ke server);
//   saat mount → pembersihan draft user lain + muat draft sendiri.
//   Draft valid & berbeda dari baseline → **banner "Draft
//   ditemukan. Lanjutkan catatan yang belum disimpan?"** (§6.5)
//   dengan **Lanjutkan** (init draft) / **Buang** → **O04**
//   konfirmasi → draft dihapus, form tetap (wireframe §6.5).
// - **Unsaved guard** (T2-15, §8.9): tombol kembali `[←]` header
//   dan fallback tautan keluar di ExercisePicker melewati
//   `useUnsavedGuard` → **O05** "Meninggalkan halaman?" bila ada
//   perubahan (Tetap di sini / Buang perubahan); `beforeunload`
//   untuk tutup/segarkan tab (§8.7#8). Tanpa perubahan → navigasi
//   langsung tanpa dialog.
// - Ringkasan **derivatif** (`ringkasanDraft`): hitungan + volume
//   mengikuti kalkulasi §7 — `null` tampil **N/A**, bukan 0 kg
//   (§7.1/§7.6, acceptance T2-10).
//
// TODO(T2-16): `SessionForm.onValidSubmit` → simpan workout,
// hapus draft setelah save sukses (§8.6); ringkasan pindah ke
// sticky save bar mobile (D8) + tombol simpan di header desktop.
// ============================================================

import { useEffect, useReducer, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useToast } from '@/components/ui/Toast'
import { Banner } from '@/components/ui/Banner'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Button, IconButton } from '@/components/ui/Button'
import { useAuth } from '@/hooks/useAuth'
import { useUnsavedGuard } from '@/hooks/useUnsavedGuard'
import { formatNumberID } from '@/lib/calculations'
import {
  DRAFT_DEBOUNCE_MS,
  hapusDraft,
  hapusDraftUserLain,
  muatDraft,
  simpanDraft,
} from '@/lib/draft-storage'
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

/** Tombol kembali header editor (wireframe §6.3 `[←]`, pemicu O05 §8.9). */
const IKON_KEMBALI = (
  <svg
    aria-hidden="true"
    className="h-5 w-5"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M19 12H5M12 19l-7-7 7-7" />
  </svg>
)

export function WorkoutEditorPage() {
  const { id } = useParams()
  const mode: EditorMode = id ? 'edit' : 'create'
  const judul = mode === 'edit' ? 'Edit Workout' : 'Workout Baru'

  const [draft, dispatch] = useReducer(editorReducer, mode, draftAwal)
  const navigate = useNavigate()
  const [pickerTerbuka, setPickerTerbuka] = useState(false)
  // Index exercise yang baru ditambahkan → SetRow pertamanya
  // mendapat `autoFokus` (§6.3 "Default & asumsi").
  const [fokusSet, setFokusSet] = useState<number | null>(null)
  const toast = useToast()

  // --- Draft recovery (T2-14, §8.6) ---
  const { session } = useAuth()
  const userId = session?.user.id ?? null
  // Key `workout-draft:v1:{userId}:new` (create) atau `:{sessionId}`
  // (edit) — §8.6. Route editor di-key per mode, jadi `id` stabil
  // selama mount.
  const sesiId: string = mode === 'create' ? 'new' : (id ?? 'new')
  // Baseline = state awal reducer ("data server" untuk mode create;
  // mode edit diisi T2-17) → draft yang identik baseline bukan
  // perubahan nyata (§8.6: pulihkan hanya bila berbeda).
  const baseline = useRef(draftAwal(mode)).current
  /** Draft valid yang sedang ditawarkan lewat banner (§6.5). */
  const [draftDitemukan, setDraftDitemukan] = useState<SessionDraft | null>(null)
  /** Dialog **O04 — Buang draft** (§6.5: Buang → O04 → hapus). */
  const [buangDraftTerbuka, setBuangDraftTerbuka] = useState(false)

  // Mount: bersihkan draft user lain (perangkat bersama — §8.6:
  // "draft milik user lain diabaikan dan dihapus", acceptance
  // T2-14), lalu muat draft sendiri. Key sudah menyertakan userId,
  // jadi draft user lain tidak pernah dipulihkan.
  useEffect(() => {
    if (!userId) return
    hapusDraftUserLain(userId)

    const tersimpan = muatDraft(userId, sesiId)
    if (!tersimpan) return
    if (JSON.stringify(tersimpan) === JSON.stringify(baseline)) {
      // Identik baseline → bukan perubahan; buang agar tidak
      // menawarkan banner yang tidak berguna.
      hapusDraft(userId, sesiId)
      return
    }
    setDraftDitemukan(tersimpan)
    // `baseline` di-ref (dihitung sekali per mount) → tidak ikut deps.
  }, [userId, sesiId])

  // Autosave debounce 500 ms per perubahan reducer (§8.6). Skip
  // selama banner draft ditawarkan: jangan menimpa/menghapus draft
  // yang sedang menunggu keputusan Lanjutkan/Buang.
  useEffect(() => {
    if (!userId || draftDitemukan) return undefined
    const timer = window.setTimeout(() => {
      if (JSON.stringify(draft) === JSON.stringify(baseline)) {
        hapusDraft(userId, sesiId) // kembali persis ke baseline → tak ada perubahan
      } else {
        simpanDraft(userId, sesiId, draft)
      }
    }, DRAFT_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [draft, userId, sesiId, draftDitemukan, baseline])

  // --- Unsaved guard (T2-15, §8.9) ---
  // "Ada perubahan" = draft ≠ baseline, sama seperti autosave
  // (§8.9: bandingkan state form dengan baseline).
  const adaPerubahan = JSON.stringify(draft) !== JSON.stringify(baseline)
  const guard = useUnsavedGuard({
    adaPerubahan,
    onBuang: () => {
      if (userId) hapusDraft(userId, sesiId)
    },
  })

  // Tombol `[←]` header (wireframe §6.3): `history.back` bila ada
  // entry sebelumnya; entry pertama (mis. tab baru langsung ke
  // editor) → ke dashboard agar tidak macet.
  const keBelakang = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx
    guard.minta(() => {
      if (typeof idx === 'number' && idx > 0) navigate(-1)
      else navigate('/')
    })
  }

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

  // --- Banner draft (T2-14, §6.5 "Banner draft") ---

  /** **Lanjutkan**: muat draft tersimpan ke form (action `init` §8.5). */
  const lanjutkanDraft = () => {
    if (!draftDitemukan) return
    dispatch({ type: 'init', draft: draftDitemukan })
    setDraftDitemukan(null)
  }

  /** **Buang**: buka O04 dulu (wireframe §6.5, tanpa dialog tidak ada yang hilang). */
  const mintaBuangDraft = () => setBuangDraftTerbuka(true)

  /** Konfirmasi O04: hapus draft; form tetap (tidak di-reset). */
  const buangDraft = () => {
    if (userId) hapusDraft(userId, sesiId)
    setDraftDitemukan(null)
    setBuangDraftTerbuka(false)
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
        <header className="mb-4 flex items-center gap-1">
          <IconButton
            label="Kembali"
            icon={IKON_KEMBALI}
            onClick={keBelakang}
            className="-ml-2 text-ink"
          />
          <h1 className="text-xl font-bold text-ink">{judul}</h1>
        </header>

        {/* Banner draft (§6.5): muncul di atas info sesi; jangan
            menutupi tombol simpan (T2-16). "Buang" → O04 (§6.5). */}
        {draftDitemukan && (
          <div className="mb-4">
            <Banner variant="warning">
              <p>
                <strong>Draft ditemukan.</strong> Lanjutkan catatan yang belum disimpan?
              </p>
              <div className="mt-2 flex gap-2">
                <Button size="sm" variant="primary" onClick={lanjutkanDraft}>
                  Lanjutkan
                </Button>
                <Button size="sm" variant="ghost" onClick={mintaBuangDraft}>
                  Buang
                </Button>
              </div>
            </Banner>
          </div>
        )}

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
          onMintaNavigasi={guard.minta}
        />

        {/* O05 — Meninggalkan halaman (§8.9): tombol kembali /
            tautan keluar melewati guard; "Buang perubahan" menghapus
            draft lalu melanjutkan navigasi. Aksi "Simpan" menyusul
            T2-16. */}
        {guard.dialog}

        {/* O04 — Buang draft (§6.5: "Buang" membuka O04, lalu
            setelah dikonfirmasi draft dihapus dan form tetap"). */}
        <ConfirmDialog
          open={buangDraftTerbuka}
          title="Buang draft?"
          message="Catatan yang belum disimpan akan hilang."
          confirmLabel="Buang draft"
          cancelLabel="Batal"
          tone="danger"
          onCancel={() => setBuangDraftTerbuka(false)}
          onConfirm={buangDraft}
        />
      </div>
    </div>
  )
}

export default WorkoutEditorPage
