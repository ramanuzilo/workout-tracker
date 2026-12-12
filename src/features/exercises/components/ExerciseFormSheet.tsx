// ============================================================
// EVOLTRA — ExerciseFormSheet / O07 (UI_UX_SPEC.md §6.12 "Form
// tambah/edit — O07", TECH_SPEC.md §8.9, §9.3, backlog T2-05)
//
// Aturan §6.12 yang dipegang:
// - nama wajib 2–60 karakter, spasi dirapikan (btrim), unik
//   terhadap bawaan + custom sendiri → duplikat tampil ERROR
//   INLINE dan form TIDAK ditutup
// - kategori & tipe tracking wajib dipilih (radio group
//   `<fieldset>`/`<legend>` + helper, §9.3)
// - tipe tracking terkunci bila sudah dipakai: field tetap
//   terlihat tapi disabled + helper alasannya; nama/kategori
//   tetap boleh diubah (§9.3)
// - Batal/Esc/backdrop dengan perubahan tersimpan → konfirmasi
//   ringan "Buang perubahan?"
// - sukses → form menutup, daftar di-refetch (invalidasi T2-04),
//   toast "Exercise ditambahkan." / "Perubahan exercise tersimpan."
// - gagal menyimpan → BANNER di dalam form + input dipertahankan
//   (§6.12 state "Gagal menyimpan")
//
// Bentuk: `Modal variant="sheet"` — mobile bottom sheet (drag
// handle + swipe-down + tombol ✕), desktop modal; fokus-trap, Esc,
// dan fokus kembali ke pemicu ditangani Modal (§7.6).
//
// Sementara menyimpan, overlay tidak bisa ditutup (dismissible
// false) agar permintaan yang berjalan tidak ditinggalkan —
// mengikuti pola ConfirmDialog (§7.6).
// ============================================================

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Banner } from '@/components/ui/Banner'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { isExerciseUsed, PESAN_EXERCISE } from '@/features/exercises/api'
import { useExerciseMutations } from '@/hooks/useExerciseMutations'
import { AppError } from '@/lib/errors'
import type { Exercise, ExerciseCategory, TrackingType } from '@/types/domain'
import { LABEL_KATEGORI, LABEL_TRACKING } from '../labels'

/** Panjang nama (§6.12: wajib 2–60 karakter). */
const NAMA_MIN = 2
const NAMA_MAKS = 60

/** Validasi inline (§9.3: pesan di bawah field, fokus ke yang salah). */
const PESAN = {
  namaKosong: 'Nama exercise wajib diisi.',
  namaPendek: `Nama exercise minimal ${NAMA_MIN} karakter.`,
  namaPanjang: `Nama exercise maksimal ${NAMA_MAKS} karakter.`,
  kategoriWajib: 'Pilih kategori exercise.',
  trackingWajib: 'Pilih tipe tracking.',
} as const

/** Helper per tipe tracking — teks wireframe O07 (§6.12). */
const HELP_TRACKING: Record<TrackingType, string> = {
  weighted: 'Beban wajib; volume dihitung.',
  bodyweight: 'Tanpa field beban; volume N/A.',
  weighted_bodyweight: 'Beban tambahan opsional.',
}

/** Field-level helper tabel A.3 (§6.12). */
const HELP_GRUP_TRACKING = 'Menentukan field beban saat logging'

/** Helper kunci tipe tracking (§6.12 + tabel pesan A.4 "Exercise locked"). */
const HELP_TERKUNCI = PESAN_EXERCISE.trackingTerkunci

const IKON_PERINGATAN = (
  <svg aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 2 1 21h22L12 2zm1 14h-2v2h2v-2zm0-7h-2v5h2V9z" />
  </svg>
)

function PesanError({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} role="alert" className="mt-1 flex items-start gap-1 text-sm text-danger">
      {IKON_PERINGATAN}
      <span className="min-w-0 break-words">{children}</span>
    </p>
  )
}

/** Status "sudah dipakai" — `memeriksa` menahan radio sampai jelas. */
type StatusDipakai = 'memeriksa' | 'dipakai' | 'bebas'

export interface ExerciseFormSheetProps {
  open: boolean
  /** Mode edit bila terisi; `null` = tambah baru. */
  exercise: Exercise | null
  onClose: () => void
}

export function ExerciseFormSheet({ open, exercise, onClose }: ExerciseFormSheetProps) {
  const modeEdit = exercise !== null
  const toast = useToast()
  const { createExercise, updateExercise, creating, updating } = useExerciseMutations()

  const baseId = useId()
  const idErrKategori = `${baseId}-err-kategori`
  const idHelpTracking = `${baseId}-help-tracking`
  const idLockTracking = `${baseId}-lock-tracking`
  const idErrTracking = `${baseId}-err-tracking`

  const [nama, setNama] = useState('')
  const [kategori, setKategori] = useState<ExerciseCategory | null>(null)
  const [tracking, setTracking] = useState<TrackingType | null>(null)

  const [errNama, setErrNama] = useState<string | null>(null)
  const [errKategori, setErrKategori] = useState<string | null>(null)
  const [errTracking, setErrTracking] = useState<string | null>(null)
  const [banner, setBanner] = useState<string | null>(null)

  const [status, setStatus] = useState<StatusDipakai>('bebas')
  const [konfirmasi, setKonfirmasi] = useState(false)

  const namaRef = useRef<HTMLInputElement>(null)
  const kategoriRef = useRef<HTMLInputElement>(null)
  const trackingRef = useRef<HTMLInputElement>(null)

  const saving = creating || updating

  // Bersih setiap form dibuka (tambah ATAU edit) — tidak ada sisa
  // state dari sesi sebelumnya (pola ExercisePicker, §6.4).
  useEffect(() => {
    if (!open) return
    setNama(exercise?.name ?? '')
    setKategori(exercise?.category ?? null)
    setTracking(exercise?.trackingType ?? null)
    setErrNama(null)
    setErrKategori(null)
    setErrTracking(null)
    setBanner(null)
    setKonfirmasi(false)
    setStatus(exercise ? 'memeriksa' : 'bebas')
    // `exercise` di-reset bersama `open`; identitasnya stabil selama
    // form terbuka (diambil dari state halaman, bukan dari refetch).
  }, [open, exercise])

  // Edit: cek pemakaian untuk mengunci tipe tracking di UI (§9.3).
  // Bila pemeriksaan gagal, radio dibiarkan aktif — API tetap
  // penjaga terakhir (pra-check + trigger P0003, T2-04).
  useEffect(() => {
    if (!open || !exercise) return
    let batal = false
    setStatus('memeriksa')
    isExerciseUsed(exercise.id)
      .then((hasil) => {
        if (!batal) setStatus(hasil ? 'dipakai' : 'bebas')
      })
      .catch(() => {
        if (!batal) setStatus('bebas')
      })
    return () => {
      batal = true
    }
  }, [open, exercise])

  /** Perubahan belum disimpan? (§6.12: Batal → "Buang perubahan?") */
  const kotor = modeEdit
    ? nama !== exercise.name || kategori !== exercise.category || tracking !== exercise.trackingType
    : nama !== '' || kategori !== null || tracking !== null

  const mintaTutup = () => {
    if (saving) return
    if (kotor) {
      setKonfirmasi(true)
      return
    }
    onClose()
  }

  const fokusField = (field: 'nama' | 'kategori' | 'tracking') => {
    if (field === 'nama') namaRef.current?.focus()
    else if (field === 'kategori') kategoriRef.current?.focus()
    else trackingRef.current?.focus()
  }

  const simpan = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return

    // Validasi lokal dulu (§9.3: inline + fokus ke field pertama salah).
    const bersih = nama.trim()
    let salah: 'nama' | 'kategori' | 'tracking' | null = null

    if (bersih === '') {
      setErrNama(PESAN.namaKosong)
      salah ??= 'nama'
    } else if (bersih.length < NAMA_MIN) {
      setErrNama(PESAN.namaPendek)
      salah ??= 'nama'
    } else if (bersih.length > NAMA_MAKS) {
      setErrNama(PESAN.namaPanjang)
      salah ??= 'nama'
    } else {
      setErrNama(null)
    }

    if (kategori === null) {
      setErrKategori(PESAN.kategoriWajib)
      salah ??= 'kategori'
    } else {
      setErrKategori(null)
    }

    if (tracking === null) {
      setErrTracking(PESAN.trackingWajib)
      salah ??= 'tracking'
    } else {
      setErrTracking(null)
    }

    if (salah) {
      fokusField(salah)
      return
    }
    // Keduanya pasti terisi (sudah divalidasi di atas) — guard agar
    // TypeScript menyimpulkan hal yang sama dengan pemeriksaan di atas.
    if (kategori === null || tracking === null) return

    setBanner(null)
    try {
      const input = { name: bersih, category: kategori, trackingType: tracking }
      if (exercise) await updateExercise(exercise.id, input)
      else await createExercise(input)
      // Daftar ikut tersimpan lewat invalidasi T2-04 (§8.4).
      toast.success(exercise ? 'Perubahan exercise tersimpan.' : 'Exercise ditambahkan.')
      onClose()
    } catch (err) {
      // Hook selalu melempar AppError (T2-04); pilih kanal tampilan:
      // duplikat nama → inline (§6.12: jangan tutup form), lainnya →
      // banner di dalam form + input dipertahankan.
      const appError = err instanceof AppError ? err : null
      const pesan = appError?.userMessage ?? 'Exercise gagal disimpan. Coba lagi.'
      if (pesan === PESAN_EXERCISE.namaDuplikat) {
        setErrNama(pesan)
        fokusField('nama')
      } else {
        setBanner(pesan)
      }
    }
  }

  const trackingTerkunci = status === 'dipakai'
  const trackingDisabled = status !== 'bebas'
  const deskripsiTracking = [
    idHelpTracking,
    trackingTerkunci ? idLockTracking : null,
    errTracking ? idErrTracking : null,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <>
      <Modal
        open={open}
        onClose={mintaTutup}
        title={modeEdit ? 'Edit Exercise' : 'Tambah Exercise'}
        variant="sheet"
        initialFocusRef={namaRef}
        closeLabel="Tutup form"
        // Selama menyimpan / konfirmasi terbuka, overlay tidak bisa
        // ditutup (Esc, backdrop, ✕) — permintaan tidak ditinggalkan.
        dismissible={!saving && !konfirmasi}
      >
        <form noValidate className="flex flex-col gap-4" onSubmit={simpan}>
          {banner && <Banner>{banner}</Banner>}

          <Input
            ref={namaRef}
            label="Nama exercise"
            value={nama}
            onChange={(event) => {
              setNama(event.target.value)
              if (errNama) setErrNama(null)
            }}
            helper="Gunakan nama yang mudah dikenali."
            error={errNama ?? undefined}
            maxLength={NAMA_MAKS}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />

          {/* Kategori — radio group wajib (§9.3 fieldset/legend). */}
          <fieldset
            className="min-w-0"
            aria-describedby={errKategori ? idErrKategori : undefined}
          >
            <legend className="text-sm font-medium text-ink">
              Kategori
              <span aria-hidden="true" className="ml-0.5 text-danger">
                *
              </span>
            </legend>
            <div className="mt-1.5 flex gap-2">
              {(Object.keys(LABEL_KATEGORI) as ExerciseCategory[]).map((nilai, indeks) => {
                const aktif = kategori === nilai
                return (
                  <label
                    key={nilai}
                    className={[
                      'flex min-h-touch min-w-0 flex-1 cursor-pointer items-center justify-center rounded-control border px-3 py-2 text-center text-sm font-medium transition-colors',
                      'focus-within:outline-none focus-within:ring-2 focus-within:ring-offset-2',
                      aktif ? 'border-primary bg-primary-soft text-ink' : 'border-line bg-surface text-ink',
                    ].join(' ')}
                  >
                    <input
                      ref={indeks === 0 ? kategoriRef : undefined}
                      type="radio"
                      name={`${baseId}-kategori`}
                      value={nilai}
                      checked={aktif}
                      onChange={() => {
                        setKategori(nilai)
                        if (errKategori) setErrKategori(null)
                      }}
                      className="sr-only"
                    />
                    <span>{LABEL_KATEGORI[nilai]}</span>
                  </label>
                )
              })}
            </div>
            {errKategori && <PesanError id={idErrKategori}>{errKategori}</PesanError>}
          </fieldset>

          {/* Tipe tracking — radio card + helper per opsi (wireframe O07). */}
          <fieldset className="min-w-0" aria-describedby={deskripsiTracking || undefined}>
            <legend className="text-sm font-medium text-ink">
              Tipe tracking
              <span aria-hidden="true" className="ml-0.5 text-danger">
                *
              </span>
            </legend>
            <p id={idHelpTracking} className="mt-1 text-sm text-ink-muted">
              {HELP_GRUP_TRACKING}
            </p>

            <div className="mt-2 flex flex-col gap-2">
              {(Object.keys(LABEL_TRACKING) as TrackingType[]).map((nilai, indeks) => {
                const aktif = tracking === nilai
                return (
                  <label
                    key={nilai}
                    className={[
                      'flex min-h-touch cursor-pointer items-start gap-3 rounded-control border px-3 py-3 transition-colors',
                      'focus-within:outline-none focus-within:ring-2 focus-within:ring-offset-2',
                      trackingDisabled ? 'cursor-not-allowed opacity-60' : 'hover:bg-bg',
                      aktif ? 'border-primary bg-primary-soft' : 'border-line bg-surface',
                    ].join(' ')}
                  >
                    <input
                      ref={indeks === 0 ? trackingRef : undefined}
                      type="radio"
                      name={`${baseId}-tracking`}
                      value={nilai}
                      checked={aktif}
                      disabled={trackingDisabled}
                      aria-describedby={HELP_TRACKING_ID(nilai, baseId)}
                      onChange={() => {
                        setTracking(nilai)
                        if (errTracking) setErrTracking(null)
                      }}
                      className="mt-0.5 h-5 w-5 shrink-0 accent-primary disabled:cursor-not-allowed"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-ink">
                        {LABEL_TRACKING[nilai]}
                      </span>
                      <span
                        id={HELP_TRACKING_ID(nilai, baseId)}
                        className="mt-0.5 block text-xs text-ink-muted"
                      >
                        {HELP_TRACKING[nilai]}
                      </span>
                    </span>
                  </label>
                )
              })}
            </div>

            {/* Tipe tracking terkunci bila sudah dipakai (§9.3): field
                tetap terlihat tapi disabled + helper alasannya. */}
            {trackingTerkunci && (
              <p id={idLockTracking} className="mt-1 text-sm text-ink-muted">
                {HELP_TERKUNCI}
              </p>
            )}
            {errTracking && <PesanError id={idErrTracking}>{errTracking}</PesanError>}
          </fieldset>

          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button
              type="submit"
              loading={saving}
              className="w-full sm:w-auto"
            >
              {modeEdit ? 'Simpan Perubahan' : 'Simpan Exercise'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={mintaTutup}
              disabled={saving}
              className="w-full sm:w-auto"
            >
              Batal
            </Button>
          </div>
        </form>
      </Modal>

      {/* Konfirmasi ringan saat ada perubahan belum disimpan (§6.12). */}
      <ConfirmDialog
        open={konfirmasi}
        title="Buang perubahan?"
        message="Perubahan yang belum disimpan akan hilang."
        cancelLabel="Tetap di sini"
        confirmLabel="Buang perubahan"
        tone="danger"
        onCancel={() => setKonfirmasi(false)}
        onConfirm={() => {
          setKonfirmasi(false)
          onClose()
        }}
      />
    </>
  )
}

/** id helper per opsi tipe tracking (di dalam label → jadi deskripsi). */
function HELP_TRACKING_ID(nilai: TrackingType, baseId: string): string {
  return `${baseId}-help-${nilai}`
}

export default ExerciseFormSheet
