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
//   mode edit (T2-17): data dimuat `getWorkoutSession(id)` (§6.6,
//   sort client) → `dispatch('init')` + baseline = data server;
//   selama memuat → skeleton (§11.3), sesi hilang/bukan milik
//   akun → layar **Workout tidak ditemukan** + CTA History (§6.11),
//   error lain → banner **Coba lagi** (retry muat).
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
// - **Save flow** (T2-16, §8.7): semua jalur simpan melewati
//   `SessionForm.requestSubmit` → validasi nama/tanggal (inline +
//   fokus, T2-11) → `onValidSubmit` → `validateDraft` (kelengkapan
//   exercises/set, fokus field pertama + ringkasan "Periksa N field
//   yang ditandai.") → `saveWorkoutSession` (RPC §6.4). Sukses:
//   hapus draft (§8.6) + toast **"Workout tersimpan."** + navigasi
//   `/workout/:id`. Gagal: state & draft dipertahankan + banner
//   **"Coba lagi"** (§8.7#6). Double-submit dicegah ref + `loading`.
//   O05 kini punya aksi **Simpan** (§6.11).
// - **Sticky save bar** (D8): mobile — ringkasan + **Simpan
//   Workout** fixed di bawah (safe-area, tidak menutupi field
//   terakhir via padding root); desktop — tombol simpan di header.
// - Ringkasan **derivatif** (`ringkasanDraft`): hitungan + volume
//   mengikuti kalkulasi §7 — `null` tampil **N/A**, bukan 0 kg
//   (§7.1/§7.6, acceptance T2-10); pindah ke sticky bar (D8).
// ============================================================

import { useEffect, useReducer, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useToast } from '@/components/ui/Toast'
import { Banner } from '@/components/ui/Banner'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Button, IconButton } from '@/components/ui/Button'
import { SkeletonList, SkeletonText } from '@/components/ui/Skeleton'
import { useAuth } from '@/hooks/useAuth'
import { useUnsavedGuard } from '@/hooks/useUnsavedGuard'
import { formatNumberID } from '@/lib/calculations'
import { formatDateID } from '@/lib/date'
import { AppError, mapSupabaseError } from '@/lib/errors'
import { track } from '@/lib/analytics'
import { validateDraft, type DraftErrors } from '@/lib/validation'
import {
  DRAFT_DEBOUNCE_MS,
  hapusDraft,
  hapusDraftUserLain,
  muatDraft,
  simpanDraft,
} from '@/lib/draft-storage'
import { getWorkoutSession, saveWorkoutSession } from './api'
import { hitungHasilSimpan } from './hasil-simpan'
import type { Exercise, PreviousSet, SessionDraft } from '@/types/domain'
import { ExercisePicker } from './components/ExercisePicker'
import { ExerciseBlock } from './components/ExerciseBlock'
import { CopyPreviousModal } from './components/CopyPreviousModal'
import { LayarTidakDitemukan } from './components/LayarTidakDitemukan'
import { SessionForm, type SessionFormPatch } from './components/SessionForm'
import {
  draftAwal,
  editorReducer,
  ringkasanDraft,
  setSalinanTerakhir,
  sisipkanSet,
  turunkanUrut,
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

// Layar **Tidak ditemukan** (§6.11) kini berbagi komponen dengan
// SessionDetailPage (T2-18) — lihat components/LayarTidakDitemukan.

// ------------------------------------------------------------
// Status muat data edit (T2-17, §6.6):
// - `memuat`         → skeleton (§11.3)
// - `siap`           → form editor normal
// - `tidakDitemukan` → layar §6.11 (CTA History)
// - `gagal`          → banner error + **Coba lagi** (muat ulang)
// ------------------------------------------------------------
type StatusMuat = 'memuat' | 'siap' | 'tidakDitemukan' | 'gagal'

// ------------------------------------------------------------
// Target fokus saat submit gagal validasi (T2-16, §8.7#2 —
// "fokus ke field pertama yang error"). `epoch` naik tiap kali
// submit gagal supaya efek fokus berjalan ulang walau targetnya
// tidak berubah (boolean identik tidak memicu efek).
// ------------------------------------------------------------
type TargetFokus =
  | { epoch: number; jenis: 'tambahExercise' }
  | { epoch: number; jenis: 'tambahSet'; exercise: number }
  | { epoch: number; jenis: 'set'; exercise: number; set: number; field: 'reps' | 'weight' }
  | null

/**
 * Menentukan field pertama yang salah untuk difokus (§7.3 "Fokus
 * error" + scroll into view). Urut: exercises (0 exercise → tombol
 * Tambah Exercise; tanpa set → tombol Tambah Set blok pertama) →
 * set pertama terurut (reps dulu, baru beban).
 *
 * Error nama/tanggal ditangani `SessionForm` sendiri saat form
 * disubmit — `onValidSubmit` hanya dipanggil bila keduanya valid.
 */
function tentukanTargetFokus(errors: DraftErrors, draft: SessionDraft, epoch: number): TargetFokus {
  if (errors.exercises) {
    if (draft.exercises.length === 0) return { epoch, jenis: 'tambahExercise' }
    const tanpaSet = draft.exercises.findIndex((entry) => entry.sets.length === 0)
    return tanpaSet >= 0
      ? { epoch, jenis: 'tambahSet', exercise: tanpaSet }
      : { epoch, jenis: 'tambahExercise' }
  }
  for (let ei = 0; ei < draft.exercises.length; ei += 1) {
    for (let si = 0; si < draft.exercises[ei].sets.length; si += 1) {
      const err = errors.sets[`${ei}-${si}`]
      if (err) {
        return {
          epoch,
          jenis: 'set',
          exercise: ei,
          set: si,
          field: err.reps ? 'reps' : 'weight',
        }
      }
    }
  }
  return null
}

export function WorkoutEditorPage() {
  const { id } = useParams()
  const mode: EditorMode = id ? 'edit' : 'create'
  const judul = mode === 'edit' ? 'Edit Workout' : 'Workout Baru'

  const [draft, dispatch] = useReducer(editorReducer, mode, draftAwal)
  const navigate = useNavigate()
  const [pickerTerbuka, setPickerTerbuka] = useState(false)
  // Index exercise yang memicu **O02 Copy Previous** (T2-20) —
  // null = modal tertutup.
  const [salinSasaran, setSalinSasaran] = useState<number | null>(null)
  // Index exercise yang baru ditambahkan → SetRow pertamanya
  // mendapat `autoFokus` (§6.3 "Default & asumsi").
  const [fokusSet, setFokusSet] = useState<number | null>(null)
  const toast = useToast()

  // --- Status muat data edit (T2-17, §6.6) ---
  // Mode create langsung `siap` (tanpa query); mode edit melewati
  // `memuat` → `siap` / `tidakDitemukan` (§6.11) / `gagal` (retry).
  const [statusMuat, setStatusMuat] = useState<StatusMuat>(
    mode === 'create' ? 'siap' : 'memuat',
  )
  /** Error muat selain tidak-ditampilkan (banner + **Coba lagi**). */
  const [errorMuat, setErrorMuat] = useState<AppError | null>(null)
  /** Recovery draft (§8.6) hanya jalan setelah baseline terisi. */
  const [recoverySelesai, setRecoverySelesai] = useState(mode === 'create')

  // Analytics (T4-08): workout_started — mount editor mode create.
  // Guard ref: hanya sekali per mount (StrictMode/dev effect dobel).
  const sudahTrackMulai = useRef(false)
  useEffect(() => {
    if (mode !== 'create' || sudahTrackMulai.current) return
    sudahTrackMulai.current = true
    void track('workout_started')
  }, [mode])

  // --- Draft recovery (T2-14, §8.6) ---
  const { session } = useAuth()
  const userId = session?.user.id ?? null
  // Key `workout-draft:v1:{userId}:new` (create) atau `:{sessionId}`
  // (edit) — §8.6. Route editor di-key per mode, jadi `id` stabil
  // selama mount.
  const sesiId: string = mode === 'create' ? 'new' : (id ?? 'new')
  // Baseline = "data server": mode create = state awal reducer; mode
  // edit = hasil `getWorkoutSession` (T2-17, §6.6). Draft yang
  // identik baseline bukan perubahan nyata (§8.6: pulihkan hanya
  // bila berbeda; O05 juga memakai pembanding ini, §8.9).
  const [baseline, setBaseline] = useState<SessionDraft>(() => draftAwal(mode))
  /** Draft valid yang sedang ditawarkan lewat banner (§6.5). */
  const [draftDitemukan, setDraftDitemukan] = useState<SessionDraft | null>(null)
  /** Dialog **O04 — Buang draft** (§6.5: Buang → O04 → hapus). */
  const [buangDraftTerbuka, setBuangDraftTerbuka] = useState(false)

  // --- Muat data edit (T2-17, §6.6) ---
  // `epochMuat` naik untuk memuat ulang setelah gagal (**Coba lagi**).
  const [epochMuat, setEpochMuat] = useState(0)

  // T4-06 (§11.8): pindah ke sesi lain → pesan error muat lama gugur.
  // `epochMuat` tidak menyentuh pesan agar banner bertahan selama
  // retry (§11.9).
  const idSebelumnya = useRef<string | null>(null)
  useEffect(() => {
    const idKini = id ?? null
    if (idSebelumnya.current !== idKini) {
      idSebelumnya.current = idKini
      setErrorMuat(null)
    }
  }, [id])

  useEffect(() => {
    if (mode === 'create' || !id) return undefined
    let batal = false
    // T4-06 (§11.9): retry setelah gagal wajib kembali ke `memuat`
    // → banner bertahan dengan tombol loading + skeleton muncul.
    setStatusMuat('memuat')
    getWorkoutSession(id)
      .then((sesi) => {
        if (batal) return
        setErrorMuat(null)
        // Normalisasi (§8.5 `turunkanUrut`) SEBELUM jadi baseline:
        // DB menyimpan `exercise_order` 1-based (constraint > 0,
        // §5.3) sedangkan state editor 0-based. Tanpa ini, draft
        // hasil `init` dianggap berbeda dari baseline walau pengguna
        // belum mengubah apa pun (O05 + draft palsu).
        const draftMuat = turunkanUrut({
          id: sesi.id,
          name: sesi.name,
          workoutDate: sesi.workoutDate,
          notes: sesi.notes ?? '',
          exercises: sesi.exercises,
        })
        // Baseline dulu, baru `init` — render berikutnya sudah
        // membandingkan draft dengan data server (bukan state kosong).
        setBaseline(draftMuat)
        dispatch({ type: 'init', draft: draftMuat })
        setStatusMuat('siap')
      })
      .catch((err: unknown) => {
        if (batal) return
        const e = err instanceof AppError ? err : mapSupabaseError(err)
        if (e.code === 'not_found') {
          // Tidak ada / RLS menyembunyikan sesi orang lain (§6.11).
          setErrorMuat(null)
          setStatusMuat('tidakDitemukan')
        } else {
          setErrorMuat(e)
          setStatusMuat('gagal')
        }
      })
    return () => {
      batal = true
    }
  }, [id, mode, epochMuat])

  // Mount: bersihkan draft user lain (perangkat bersama — §8.6:
  // "draft milik user lain diabaikan dan dihapus", acceptance
  // T2-14), lalu muat draft sendiri. Key sudah menyertakan userId,
  // jadi draft user lain tidak pernah dipulihkan.
  // Mode edit menunggu `statusMuat === 'siap'` (T2-17): draft lama
  // baru bisa dinilai setelah baseline = data server terisi, dan
  // `recoverySelesai` menahan autosave agar draft tersimpan tidak
  // terhapus sebelum banner §6.5 sempat ditawarkan.
  useEffect(() => {
    if (!userId) return
    hapusDraftUserLain(userId)
    if (statusMuat !== 'siap') return

    const tersimpan = muatDraft(userId, sesiId)
    if (tersimpan && JSON.stringify(tersimpan) !== JSON.stringify(baseline)) {
      setDraftDitemukan(tersimpan)
    } else if (tersimpan) {
      // Identik baseline → bukan perubahan; buang agar tidak
      // menawarkan banner yang tidak berguna.
      hapusDraft(userId, sesiId)
    }
    setRecoverySelesai(true)
    // `baseline` & `statusMuat` berubah saat data edit selesai dimuat.
  }, [userId, sesiId, statusMuat, baseline])

  // Autosave debounce 500 ms per perubahan reducer (§8.6). Skip
  // selama banner draft ditawarkan: jangan menimpa/menghapus draft
  // yang sedang menunggu keputusan Lanjutkan/Buang — dan selama
  // recovery belum selesai (data edit belum jadi baseline).
  useEffect(() => {
    if (!userId || draftDitemukan || !recoverySelesai) return undefined
    const timer = window.setTimeout(() => {
      if (JSON.stringify(draft) === JSON.stringify(baseline)) {
        hapusDraft(userId, sesiId) // kembali persis ke baseline → tak ada perubahan
      } else {
        simpanDraft(userId, sesiId, draft)
      }
    }, DRAFT_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [draft, userId, sesiId, draftDitemukan, recoverySelesai, baseline])

  // --- Save flow (T2-16, §8.7) ---
  /** Menyimpan → tombol `loading` + cegah double-submit (§8.7#7). */
  const [menyimpan, setMenyimpan] = useState(false)
  /** Guard sinkron (ref) — state React bisa telat commit antar klik. */
  const menyimpanRef = useRef(false)
  /** Banner error save + tombol **Coba lagi** (§8.7#6). */
  const [errorSimpan, setErrorSimpan] = useState<AppError | null>(null)
  /** True setelah submit pertama gagal validasi → error kelengkapan
   *  ditandai turunan dari draft (§7.3: hilang saat diperbaiki). */
  const [tandaiSubmit, setTandaiSubmit] = useState(false)
  /** Target fokus field pertama yang salah (§7.3). */
  const [targetFokus, setTargetFokus] = useState<TargetFokus>(null)
  const epochFokus = useRef(0)

  // Fokus ke tombol **Tambah Exercise** saat submit gagal karena
  // belum ada exercise (T2-16, §7.3 "Fokus error" + scroll into
  // view). Epoch naik tiap submit gagal → efek berjalan ulang.
  const tambahExerciseRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!targetFokus || targetFokus.jenis !== 'tambahExercise') return undefined
    const t = window.setTimeout(() => {
      tambahExerciseRef.current?.focus()
      tambahExerciseRef.current?.scrollIntoView?.({ block: 'center' })
    }, 0)
    return () => window.clearTimeout(t)
  }, [targetFokus])

  /**
   * Semua jalur simpan (tombol header/sticky bar, aksi **Simpan**
   * O05, **Coba lagi**) melewati submit form: `SessionForm`
   * memvalidasi nama/tanggal lebih dulu (inline + fokus, T2-11),
   * lalu `onValidSubmit` menjalankan validasi penuh + RPC.
   */
  const mintaSimpan = () => {
    const form = document.getElementById('session-form') as HTMLFormElement | null
    if (!form) return
    if (typeof form.requestSubmit === 'function') form.requestSubmit()
    else form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  }

  // --- Unsaved guard (T2-15, §8.9) ---
  // "Ada perubahan" = draft ≠ baseline, sama seperti autosave
  // (§8.9: bandingkan state form dengan baseline).
  const adaPerubahan = JSON.stringify(draft) !== JSON.stringify(baseline)
  const guard = useUnsavedGuard({
    adaPerubahan,
    onBuang: () => {
      if (userId) hapusDraft(userId, sesiId)
    },
    // O05 aksi **Simpan** (§6.11): dialog menutup, lalu alur simpan;
    // bila validasi gagal, error tampil di form (bukan di dialog).
    onSimpan: mintaSimpan,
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
  const labelSimpan = mode === 'edit' ? 'Simpan Perubahan' : 'Simpan Workout'

  // Error validasi SETELAH submit pertama gagal — dihitung ulang dari
  // draft tiap render sehingga otomatis hilang saat diperbaiki (§7.3)
  // dan tidak pernah basi. Nama/tanggal difilter: ditandai SessionForm
  // sendiri, jadi "field yang ditandai" = exercises + set saja.
  const errorsDraft = tandaiSubmit ? validateDraft(draft) : null
  const jumlahFieldError = errorsDraft
    ? (errorsDraft.exercises ? 1 : 0) +
      Object.values(errorsDraft.sets).reduce(
        (n, e) => n + (e.reps ? 1 : 0) + (e.weight ? 1 : 0),
        0,
      )
    : 0
  const teksRingkasanError =
    errorsDraft && jumlahFieldError > 0
      ? `Periksa ${jumlahFieldError} field yang ditandai.`
      : null

  /**
   * Error set untuk satu exercise — disaring dari `DraftErrors.sets`
   * (key `${ei}-${si}`) menjadi key **index set** (`si`) agar bisa
   * dipakai `ExerciseBlock` blok ini saja.
   */
  const errSetExercise = (
    ei: number,
  ): Record<string, { reps?: string; weight?: string }> | undefined => {
    if (!errorsDraft) return undefined
    const hasil: Record<string, { reps?: string; weight?: string }> = {}
    Object.entries(errorsDraft.sets).forEach(([k, v]) => {
      if (k.startsWith(`${ei}-`)) hasil[k.slice(`${ei}-`.length)] = v
    })
    return hasil
  }

  // §6.4 "Interaksi tambah": exercise masuk di akhir daftar (1 set
  // kosong) + toast singkat. Duplikat dibolehkan (Q6).
  const tambahExercise = (exercise: Exercise) => {
    const indeksBaru = draft.exercises.length
    dispatch({ type: 'addExercise', exercise })
    toast.success(`${exercise.name} ditambahkan.`)
    setFokusSet(indeksBaru)
    // Analytics (T4-08): props minimal — hanya kategori, tanpa nama.
    void track('exercise_added', { category: exercise.category })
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
    // Analytics (T4-08): set_logged — hanya trackingType (tanpa
    // nilai beban/reps individual, aturan privasi §11.2).
    const entry = draft.exercises[exerciseIndex]
    if (entry?.exercise) {
      void track('set_logged', { trackingType: entry.exercise.trackingType })
    }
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

  // --- Salin dari sesi sebelumnya / O02 (T2-20, §6.3 + §8.5) ---

  /** Buka **Copy Previous** untuk exercise di `indeks`. */
  const salinDariSebelumnya = (indeks: number) => setSalinSasaran(indeks)

  /** Entry yang sedang disalin — `null` bila index sudah tidak ada. */
  const entrySalin =
    salinSasaran !== null ? (draft.exercises[salinSasaran] ?? null) : null

  /**
   * Terapkan preview → action `copySets` (§8.5: **mengganti seluruh
   * set** aktif, D9; bodyweight dipaksa `0` di reducer), tutup
   * modal, toast **"{n} set disalin dari {tanggal}."** (§6.5).
   * Hasil salinan biasa — pengguna bisa langsung mengeditnya.
   */
  const terapkanSalinan = (sets: PreviousSet[]) => {
    if (salinSasaran === null || sets.length === 0) return
    if (!draft.exercises[salinSasaran]) return
    const tanggal = sets[0].workoutDate
    dispatch({ type: 'copySets', exerciseIndex: salinSasaran, sets })
    setSalinSasaran(null)
    toast.success(`${sets.length} set disalin dari ${formatDateID(tanggal)}.`)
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

  // --- Simpan workout (T2-16, §8.7) ---

  /** Dipanggil `SessionForm.onValidSubmit` — nama & tanggal sudah valid. */
  const simpanWorkout = async () => {
    // Cegah double-submit (§8.7#7): guard sinkron + tombol loading.
    if (menyimpanRef.current) return
    if (menyimpan) return

    // 1–2. Validasi penuh (§8.7#1): kelengkapan exercises/set.
    // Error nama/tanggal sudah ditangani SessionForm (inline + fokus).
    const errors = validateDraft(draft)
    if (errors.exercises || Object.keys(errors.sets).length > 0) {
      epochFokus.current += 1
      setTandaiSubmit(true)
      setTargetFokus(tentukanTargetFokus(errors, draft, epochFokus.current))
      return
    }

    // 3. Disable tombol + spinner (state `menyimpan` → `loading`).
    menyimpanRef.current = true
    setErrorSimpan(null)
    setMenyimpan(true)
    try {
      // 4. RPC §6.4.
      const sessionId = await saveWorkoutSession(draft)
      // 5. Sukses: hapus draft (§8.6), toast, navigasi ke detail.
      if (userId) hapusDraft(userId, sesiId)
      // Analytics (T4-08): fire-and-forget — TANPA await sehingga
      // insert tidak menunda navigasi; kegagalan tidak memblokir.
      void track('workout_saved', {
        exerciseCount: draft.exercises.length,
        setCount: draft.exercises.reduce((n, e) => n + e.sets.length, 0),
        isEdit: mode === 'edit',
      })
      toast.success('Workout tersimpan.')
      // Revisi T4-12 #5 (keputusan user: opsi C, mode edit saja):
      // teruskan diff draft vs baseline → Session Detail scroll/
      // highlight ke titik perubahan (lihat hasil-simpan.ts).
      const hasil = mode === 'edit' ? hitungHasilSimpan(draft, baseline) : null
      navigate(`/workout/${sessionId}`, { state: hasil ? { hasilSimpanEdit: hasil } : null })
    } catch (err) {
      // 6. Gagal: pertahankan SELURUH state + draft (tidak ada
      // reset apa pun di sini); banner error + **Coba lagi**.
      setErrorSimpan(err instanceof AppError ? err : mapSupabaseError(err))
    } finally {
      menyimpanRef.current = false
      setMenyimpan(false)
    }
  }

  // --- Layar di luar form (T2-17) ---
  // Diletakkan SETELAH seluruh hook dipanggil (aturan hooks): tanpa
  // SessionForm/sticky bar selama memuat, tidak ditemukan, atau
  // gagal muat — form tidak pernah dirender berisi data kosong.
  if (statusMuat !== 'siap') {
    // Landmark `main` (TECH_SPEC §9.5) — editor memang di luar
    // AppLayout (fokus D3/D8), tetapi tetap butuh landmark.
    return (
      <main id="konten-utama" className="min-h-screen bg-bg pt-[calc(env(safe-area-inset-top)+1rem)]">
        {/* [overflow-wrap:anywhere]: nama panjang tanpa spasi tidak overflow (T4-05). */}
        <div className="mx-auto w-full max-w-5xl [overflow-wrap:anywhere] px-4">
          <header className="mb-4 flex items-center gap-1">
            <IconButton
              label="Kembali"
              icon={IKON_KEMBALI}
              onClick={keBelakang}
              className="-ml-2 text-ink"
            />
            <h1 className="text-xl font-bold text-ink">{judul}</h1>
          </header>

          {/* Gagal muat selain tidak-ditampilkan (jaringan, dll.):
              pesan ramah §6.7 + muat ulang. Selama retry banner TETAP
              tampil & tombol loading, bukan menghilang (§11.9, T4-06). */}
          {errorMuat && (statusMuat === 'gagal' || statusMuat === 'memuat') && (
            <div className="mb-4">
              <Banner
                action={{
                  label: 'Coba lagi',
                  onClick: () => setEpochMuat((n) => n + 1),
                  loading: statusMuat === 'memuat',
                }}
              >
                {errorMuat.userMessage}
              </Banner>
            </div>
          )}

          {/* Memuat (§11.3): skeleton bentuk akhir + pengumuman
              status — tanpa spinner full-page. */}
          {statusMuat === 'memuat' && (
            <div role="status" className="space-y-6">
              <span className="sr-only">Memuat workout…</span>
              <SkeletonText loading lines={2} />
              <SkeletonList loading count={3} />
            </div>
          )}

          {/* Sesi tidak ada / bukan milik akun (§6.11, §422):
              ikon + judul + alasan singkat, TANPA detail teknis. */}
          {statusMuat === 'tidakDitemukan' && (
            <LayarTidakDitemukan onHistory={() => navigate('/history')} />
          )}
        </div>
      </main>
    )
  }

  return (
    <main id="konten-utama" className="min-h-screen bg-bg pb-[calc(env(safe-area-inset-bottom)+7rem)] pt-[calc(env(safe-area-inset-top)+1rem)]">
      {/* [overflow-wrap:anywhere]: nama panjang tanpa spasi tidak overflow (T4-05). */}
      <div className="mx-auto w-full max-w-5xl [overflow-wrap:anywhere] px-4">
        <header className="mb-4 flex items-center gap-1">
          <IconButton
            label="Kembali"
            icon={IKON_KEMBALI}
            onClick={keBelakang}
            className="-ml-2 text-ink"
          />
          <h1 className="text-xl font-bold text-ink">{judul}</h1>
          {/* Simpan di header — desktop saja (D8; mobile lewat
              sticky save bar di bawah). */}
          <div className="ml-auto hidden md:block">
            <Button loading={menyimpan} onClick={mintaSimpan}>
              {labelSimpan}
            </Button>
          </div>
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
            (T2-11). `onValidSubmit` → alur simpan (T2-16, §8.7). */}
        <SessionForm
          name={draft.name}
          workoutDate={draft.workoutDate}
          notes={draft.notes}
          onChange={ubahForm}
          onValidSubmit={simpanWorkout}
        />

        {/* Ringkasan derivatif pindah ke **sticky save bar** di
            bawah (D8, §8.2) — mobile: selalu terlihat saat scroll;
            desktop: wireframe §6.3 tanpa ringkasan. */}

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
                  errSets={errSetExercise(indeks)}
                  fokusSetError={
                    targetFokus && targetFokus.jenis === 'set' && targetFokus.exercise === indeks
                      ? { set: targetFokus.set, field: targetFokus.field }
                      : null
                  }
                  fokusTambahSetEpoch={
                    targetFokus && targetFokus.jenis === 'tambahSet' && targetFokus.exercise === indeks
                      ? targetFokus.epoch
                      : null
                  }
                  onChangeSet={(setIndex, patch) =>
                    dispatch({ type: 'updateSet', exerciseIndex: indeks, setIndex, patch })
                  }
                  onTambahSet={() => tambahSet(indeks)}
                  onHapusSet={(setIndex) => hapusSet(indeks, setIndex)}
                  onSalinSetTerakhir={() => salinSetTerakhir(indeks)}
                  onSalinSebelumnya={() => salinDariSebelumnya(indeks)}
                />
              ) : null, // T2-17 mengisi `exercise` saat memuat data edit
            )}
          </ul>
        )}

        {/* Error kelengkapan exercises (§7.3): 0 exercise / exercise
            tanpa set — diletakkan tepat di atas pemicu picker (field
            terkait); muncul setelah submit gagal, hilang saat
            diperbaiki (turunan dari draft). */}
        {errorsDraft?.exercises && (
          <p role="alert" className="mb-2 text-sm font-medium text-danger">
            {errorsDraft.exercises}
          </p>
        )}

        {/* Revisi T4-12 #4: empty state saat0 exercise — jelaskan
            hubungan workout/exercise tepat di titik aksi (keputusan
            user: opsi D). Disembunyikan bila error submit "0 exercise"
            sudah tampil (maks. satu pesan per kondisi). */}
        {draft.exercises.length === 0 && !errorsDraft?.exercises && (
          <p className="mb-2 text-sm text-ink-muted">
            Belum ada exercise — satu workout bisa memuat beberapa gerakan (mis. Bench Press, Push
            Up).
          </p>
        )}

        {/* Pemicu picker (§6.3 wireframe: dashed, full width). */}
        <button
          ref={tambahExerciseRef}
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

        {/* O02 Copy Previous (T2-20): membuka riwayat SESI TERAKHIR
            exercise yang sama (§6.5); konfirmasi **Salin {n} set**
            mengganti seluruh set aktif (D9) + toast §6.5. */}
        <CopyPreviousModal
          open={entrySalin !== null && entrySalin.exercise !== undefined}
          exercise={entrySalin?.exercise ?? null}
          adaNilaiAktif={(entrySalin?.sets ?? []).some((s) => s.reps > 0 || s.weight > 0)}
          onSalin={terapkanSalinan}
          onClose={() => setSalinSasaran(null)}
        />

        {/* --- Fixed bottom (T2-16): SATU container untuk semua
            breakpoint — berisi (bila ada) ringkasan error validasi,
            banner error save + **Coba lagi** (§8.7#6), dan sticky
            save bar mobile (D8, §8.2). Banner/tombol di atas bar →
            tidak pernah menutupi tombol simpan (§11 banner rules).
            Desktop (≥768 px): ringkasan & banner tetap tampil;
            bar ringkasan+Simpan disembunyikan (simpan di header). */}
        <div className="fixed inset-x-0 bottom-0 z-40">
          <div className="mx-auto w-full max-w-5xl px-4 pb-[env(safe-area-inset-bottom)]">
            {/* Ringkasan error validasi (§11.5): hitung hanya
                exercises + set yang ditandai — nama/tanggal sudah
                ditandai SessionForm sendiri. */}
            {teksRingkasanError && (
              <p
                role="alert"
                className="mb-2 rounded-control border border-danger bg-danger-soft px-3 py-2 text-sm font-medium text-ink"
              >
                {teksRingkasanError}
              </p>
            )}

            {/* Error save (§8.7#6): memakai `userMessage` (§6.7 —
                hanya userMessage yang ditampilkan) + aksi Coba
                lagi → submit ulang (validasi jalan lagi). */}
            {errorSimpan && (
              <div className="mb-2">
                <Banner
                  action={{ label: 'Coba lagi', onClick: mintaSimpan, loading: menyimpan }}
                >
                  {errorSimpan.userMessage}
                </Banner>
              </div>
            )}

            {/* Sticky save bar (D8): ringkasan singkat + Simpan
                full width (wireframe §6.3 "Mobile — create"); hanya
                mobile; safe-area padding di container induk. */}
            <div className="rounded-t-card border-t border-line bg-surface-raised px-4 py-3 md:hidden">
              <div
                aria-label="Ringkasan sesi"
                className="mb-2 text-sm text-ink-muted"
              >
                {ringkasan.exerciseCount} exercise · {ringkasan.setCount} set · Volume:{' '}
                <span className="font-semibold text-ink">{teksVolume}</span>
              </div>
              <Button
                size="lg"
                className="w-full"
                loading={menyimpan}
                onClick={mintaSimpan}
              >
                {labelSimpan}
              </Button>
            </div>
          </div>
        </div>

        {/* O05 — Meninggalkan halaman (§8.9): tombol kembali /
            tautan keluar melewati guard; "Buang perubahan" menghapus
            draft lalu melanjutkan navigasi; aksi "Simpan" (§6.11)
            menjalankan alur simpan. */}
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
    </main>
  )
}

export default WorkoutEditorPage
