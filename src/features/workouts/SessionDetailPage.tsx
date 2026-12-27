// ============================================================
// EVOLTRA — SessionDetailPage (UI_UX_SPEC.md §6.6 P05,
// TECH_SPEC.md §8.1 route `/workout/:id`, backlog T2-18)
//
// Satu layar meninjau satu sesi + titik masuk edit/hapus.
// Cakupan T2-18:
// - Muat data via `getWorkoutSession(id)` (T2-17, §6.6 — sort di
//   client); status `memuat | siap | tidakDitemukan | gagal`
//   seperti editor: skeleton (§11.3 "Detail: skeleton header +
//   2 kartu"), layar **Workout tidak ditemukan** + CTA History
//   (§6.11), error lain → banner + **Coba lagi** (§6.6 State).
// - Header: `[←]` + nama + tanggal format `5 Des 2026` (§7.4,
//   bukan ISO) + jumlah exercise; desktop: tombol **Edit** di
//   kanan (D8 gaya header).
// - Kartu **TOTAL VOLUME**: volume sesi (§7.1 `sessionVolume`,
//   `null` → `N/A`) + jumlah set; **Catatan** hanya bila ada
//   (§6.6 "Ditampilkan hanya bila ada").
// - Kartu exercise: nomor + nama, meta kategori · tipe tracking
//   (label manusia §6.12), tabel set (Set/Reps/Beban/Volume) —
//   mobile grid ringkas, desktop tabel (D4 dua render); volume
//   per set `beban × reps`, set tanpa beban `—`; footer **Volume
//   exercise** `N/A` bila tanpa external load (§7.1/D19 — tidak
//   pernah `0 kg`).
// - Aksi: **Edit Workout** → `/workout/:id/edit` (primary, mobile
//   di bawah + pemisah "atau"; desktop di header) dan **Hapus
//   workout** (danger, terpisah di bawah).
// - **Hapus (T2-19, §8.8):** tombol → **O03** `ConfirmDialog` yang
//   menyebut nama sesi + "tidak dapat dibatalkan"; konfirmasi →
//   `deleteWorkoutSession(id)` (cascade child, §5.3) dengan label
//   **"Menghapus…"**; sukses → toast **"Workout dihapus."** +
//   navigasi `/history`; gagal → dialog tertutup, **banner error +
//   Coba lagi** (retry) dan data tetap tampil (§6.6 "Hapus").
// - **Setelah simpan edit (T4-12 #5):** editor mengirim
//   `hasilSimpanEdit` via `location.state` → scroll ke card
//   exercise baru, atau scroll + highlight cell Reps/Beban yang
//   berubah (~2,5 detik); state dikonsumsi sekali lalu dibersihkan.
// ============================================================

import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { Banner } from '@/components/ui/Banner'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { SkeletonList, SkeletonText } from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import { AppError, mapSupabaseError } from '@/lib/errors'
import {
  exerciseVolume,
  formatNumberID,
  sessionVolume,
  setVolume,
} from '@/lib/calculations'
import { formatDateID } from '@/lib/date'
import { LABEL_KATEGORI, LABEL_TRACKING } from '@/features/exercises/labels'
import { deleteWorkoutSession, getWorkoutSession } from './api'
import type { HasilSimpanEdit } from './hasil-simpan'
import { LayarTidakDitemukan } from './components/LayarTidakDitemukan'
import type { WorkoutSession } from '@/types/domain'

/** Tombol kembali header (wireframe §6.6 `[←]`). */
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

const KELAS_HEADER_KOL = 'pb-1 text-left text-sm font-medium text-ink-muted'

/** Angka + unit (§7.6 format `id-ID`; satuan selalu menempel). */
const teksKg = (nilai: number) => `${formatNumberID(nilai)} kg`

// ------------------------------------------------------------
// Status muat (pola T2-17): `memuat` → skeleton (§11.3),
// `siap` → konten, `tidakDitemukan` → layar §6.11 (CTA History),
// `gagal` → banner + **Coba lagi** (retry muat ulang).
// ------------------------------------------------------------
type StatusMuat = 'memuat' | 'siap' | 'tidakDitemukan' | 'gagal'

export function SessionDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()

  const [sesi, setSesi] = useState<WorkoutSession | null>(null)
  const [statusMuat, setStatusMuat] = useState<StatusMuat>('memuat')
  /** Error selain tidak-ditampilkan (banner + **Coba lagi**, §6.6). */
  const [errorMuat, setErrorMuat] = useState<AppError | null>(null)
  /** Naik untuk memuat ulang setelah gagal (**Coba lagi**). */
  const [epochMuat, setEpochMuat] = useState(0)

  // T4-06 (§11.8): pindah ke sesi lain → pesan error lama gugur.
  // Dijalankan SEBELUM efek muat; `epochMuat` tidak menyentuh pesan
  // agar banner bertahan selama retry (§11.9).
  const idSebelumnya = useRef<string | null>(null)
  useEffect(() => {
    const idKini = id ?? null
    if (idSebelumnya.current !== idKini) {
      idSebelumnya.current = idKini
      setErrorMuat(null)
    }
  }, [id])

  useEffect(() => {
    if (!id) {
      // Route selalu menyediakan `id`; defensif → layar 404.
      setStatusMuat('tidakDitemukan')
      return undefined
    }
    let batal = false
    setStatusMuat('memuat')
    getWorkoutSession(id)
      .then((data) => {
        if (batal) return
        setSesi(data)
        setErrorMuat(null)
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
  }, [id, epochMuat])

  // --- Revisi T4-12 #5: scroll/highlight hasil simpan edit ---
  // Editor mengirim `hasilSimpanEdit` lewat location.state (opsi C,
  // mode edit saja): exercise baru → scroll ke card; nilai berubah
  // → scroll + highlight cell Reps/Beban. State dikonsumsi SEKALI
  // lalu dibersihkan (replace) agar back-navigation tidak
  // mengulang. Highlight mati sendiri via timeout (efek terpisah)
  // sehingga tetap berjalan di StrictMode (setup→cleanup→setup).
  const lokasi = useLocation()
  const [sorot, setSorot] = useState<HasilSimpanEdit | null>(null)

  useEffect(() => {
    if (statusMuat !== 'siap') return
    const hasil = (lokasi.state as { hasilSimpanEdit?: HasilSimpanEdit } | null | undefined)
      ?.hasilSimpanEdit
    if (!hasil) return
    if (hasil.jenis === 'nilaiBerubah') setSorot(hasil)
    document
      .querySelector(`[data-card-exercise="${hasil.index}"]`)
      ?.scrollIntoView?.({ block: 'center' })
    navigate(lokasi.pathname, { replace: true, state: null })
  }, [statusMuat, lokasi, navigate])

  // Highlight hilang sendiri ~2,5 detik (kelas dihapus dari state;
  // animasi CSS ikut berhenti — lihat index.css `evoltra-sorot`).
  useEffect(() => {
    if (!sorot) return undefined
    const timer = window.setTimeout(() => setSorot(null), 2500)
    return () => window.clearTimeout(timer)
  }, [sorot])

  // --- Hapus workout (T2-19, §8.8 delete flow / O03 §6.11) ---
  const toast = useToast()
  /** Dialog **O03** terbuka? */
  const [dialogHapus, setDialogHapus] = useState(false)
  /** Proses hapus → label "Menghapus…" + dialog tak bisa ditutup. */
  const [menghapus, setMenghapus] = useState(false)
  /** Guard sinkron — cegah double-klik konfirmasi (pola §8.7#7). */
  const menghapusRef = useRef(false)
  /** Banner error hapus + **Coba lagi** (§6.6 "Hapus", §11.5). */
  const [errorHapus, setErrorHapus] = useState<AppError | null>(null)

  const bukaDialogHapus = () => {
    setErrorHapus(null)
    setDialogHapus(true)
  }

  /** Konfirmasi O03 → `deleteWorkoutSession`; sukses → toast +
   *  navigasi History; gagal → data tetap + banner (§8.8). */
  const jalankanHapus = async () => {
    if (!sesi || menghapusRef.current) return
    menghapusRef.current = true
    setMenghapus(true)
    setErrorHapus(null)
    try {
      await deleteWorkoutSession(sesi.id)
      setDialogHapus(false)
      toast.success('Workout dihapus.')
      navigate('/history')
    } catch (err) {
      // Gagal: SELURUH data tetap tampil (§6.6 "Setelah gagal:
      // banner error, data tetap tampil"); dialog tertutup agar
      // banner + **Coba lagi** terlihat (§11.5).
      setDialogHapus(false)
      setErrorHapus(err instanceof AppError ? err : mapSupabaseError(err))
    } finally {
      menghapusRef.current = false
      setMenghapus(false)
    }
  }

  // Kembali: `history.back` bila ada entry sebelumnya (biasanya
  // History); entry pertama (tab baru langsung ke URL) → History.
  const keBelakang = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx
    if (typeof idx === 'number' && idx > 0) navigate(-1)
    else navigate('/history')
  }

  const keEdit = () => navigate(`/workout/${id}/edit`)

  // Layar di luar konten — setelah seluruh hook (aturan hooks).
  if (statusMuat !== 'siap' || !sesi) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 pt-4">
        <header className="mb-4 flex items-center gap-1">
          <IconButton
            label="Kembali"
            icon={IKON_KEMBALI}
            onClick={keBelakang}
            className="-ml-2 text-ink"
          />
          <h1 className="text-xl font-bold text-ink">Detail Workout</h1>
        </header>

        {/* Gagal muat selain tidak-ditampilkan (§6.6 "Error"):
            pesan ramah §6.7 + **Coba lagi** (muat ulang). Selama retry
            banner TETAP tampil & tombol loading — bukan menghilang
            (§11.9, T4-06). */}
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

        {/* Memuat (§11.3 "Detail: skeleton header + 2 kartu"):
            skeleton bentuk akhir + pengumuman status. */}
        {statusMuat === 'memuat' && (
          <div role="status" className="space-y-4">
            <span className="sr-only">Memuat workout…</span>
            <SkeletonText loading lines={2} />
            <SkeletonList loading count={2} />
          </div>
        )}

        {statusMuat === 'tidakDitemukan' && (
          <LayarTidakDitemukan onHistory={() => navigate('/history')} />
        )}
      </div>
    )
  }

  // --- Konten (§6.6 wireframe) ---
  const jumlahExercise = sesi.exercises.length
  const jumlahSet = sesi.exercises.reduce((n, entry) => n + entry.sets.length, 0)
  const totalVolume = sessionVolume(sesi.exercises)
  const catatan = sesi.notes?.trim() ?? ''

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-10 pt-4">
      {/* Header: [←] + nama + tanggal · N exercise; desktop —
          tombol Edit di kanan (§6.6 "Desktop"). */}
      <header className="mb-4 flex items-start gap-1">
        <IconButton
          label="Kembali"
          icon={IKON_KEMBALI}
          onClick={keBelakang}
          className="-ml-2 mt-1 text-ink"
        />
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold text-ink">{sesi.name}</h1>
          <p className="text-sm text-ink-muted">
            {formatDateID(sesi.workoutDate)} · {jumlahExercise} exercise
          </p>
        </div>
        <div className="hidden md:block">
          {/* Revisi T4-12 #2: ukuran disamakan dengan tombol edit/
              hapus lain — ketiganya `md` (text-sm; revisi lanjutan:
              teks sedikit lebih kecil dari text-base lg). */}
          <Button onClick={keEdit}>Edit</Button>
        </div>
      </header>

      {/* Banner error hapus (§6.6 "Setelah gagal: banner error,
          data tetap tampil") + **Coba lagi** (§11.5) → retry. */}
      {errorHapus && (
        <div className="mb-4">
          <Banner action={{ label: 'Coba lagi', onClick: jalankanHapus, loading: menghapus }}>
            {errorHapus.userMessage}
          </Banner>
        </div>
      )}

      {/* Kartu TOTAL VOLUME (§6.6 "Ringkasan"): volume sesi +
          jumlah set; `N/A` bila tanpa external load (§7.1). */}
      <section
        aria-labelledby="total-volume"
        className="mb-4 rounded-card border border-line bg-surface p-4"
      >
        <h2
          id="total-volume"
          className="text-xs font-semibold uppercase tracking-wide text-ink-muted"
        >
          Total volume
        </h2>
        <p className="mt-1 text-3xl font-bold tabular-nums text-ink">
          {totalVolume === null ? 'N/A' : teksKg(totalVolume)}
        </p>
        <p className="mt-1 text-sm text-ink-muted">{jumlahSet} set</p>
      </section>

      {/* Catatan — hanya bila ada (§6.6; lipat >4 baris opsional,
          tidak diwajibkan acceptance). */}
      {catatan && (
        <section aria-labelledby="catatan" className="mb-4">
          <h2 id="catatan" className="mb-1 text-sm font-semibold text-ink">
            Catatan
          </h2>
          <p className="whitespace-pre-line text-sm text-ink-muted">{catatan}</p>
        </section>
      )}

      {/* Kartu exercise + daftar set (§6.6 "Kartu exercise"). */}
      <ul aria-label="Exercise dalam sesi" className="space-y-4">
        {sesi.exercises.map((entry, indeks) => {
          const ex = entry.exercise
          const sets = entry.sets
          const vol = exerciseVolume(sets)
          const teksVol = vol === null ? 'N/A' : teksKg(vol)

          const barisSet = sets.map((set, i) => ({
            nomor: i + 1,
            reps: set.reps,
            beban: set.weight > 0 ? teksKg(set.weight) : '—',
            volume: set.weight > 0 ? teksKg(setVolume(set.weight, set.reps)) : '—',
          }))

          // Revisi T4-12 #5: cell Reps/Beban set yang berubah
          // disorot (mobile grid + desktop tabel, D4). Kelas
          // `transition-colors` SELALU terpasang → highlight muncul
          // & hilang dengan fade halus (±0,5 dtk). Bentuk
          // `rounded` + bg saja — TANPA padding → ukuran sel
          // tetap sama saat highlight masuk/keluar (keputusan
          // user). Highlight dilepas timeout ~2,5 detik di state
          // `sorot`; toast "Workout tersimpan." tetap jadi penanda
          // teks (bukan warna saja).
          const disorotSet = (setIndex: number) =>
            sorot?.jenis === 'nilaiBerubah' &&
            sorot.index === indeks &&
            sorot.sets.includes(setIndex)
          const kelasSel = (setIndex: number) =>
            disorotSet(setIndex) ? ' rounded bg-primary-soft' : ''

          return (
            <li
              key={`${entry.id ?? entry.exerciseId}-${indeks}`}
              data-card-exercise={indeks}
              className="rounded-card border border-line bg-surface p-4"
            >
              <div className="mb-3">
                <h2 className="font-semibold text-ink">
                  {indeks + 1}. {ex?.name ?? ''}
                </h2>
                <p className="text-sm text-ink-muted">
                  {ex
                    ? `${LABEL_KATEGORI[ex.category]} · ${LABEL_TRACKING[ex.trackingType]}`
                    : ''}
                </p>
              </div>

              {sets.length === 0 && (
                <p className="text-sm text-ink-muted">Tidak ada set</p>
              )}

              {/* Mobile (<768 px): grid ringkas (D4). */}
              {sets.length > 0 && (
                <div className="md:hidden">
                  <div className="grid grid-cols-[2.5rem_1fr_1fr_1fr] gap-2 pb-1 text-sm font-medium text-ink-muted">
                    <span className="text-center">Set</span>
                    <span>Reps</span>
                    <span>Beban</span>
                    <span>Volume</span>
                  </div>
                  {barisSet.map((b, i) => (
                    <div
                      key={b.nomor}
                      className="grid grid-cols-[2.5rem_1fr_1fr_1fr] gap-2 border-t border-line py-1.5 text-sm tabular-nums text-ink"
                    >
                      <span className="text-center">{b.nomor}</span>
                      <span className={`transition-colors duration-500${kelasSel(i)}`}>
                        {b.reps}
                      </span>
                      <span className={`transition-colors duration-500${kelasSel(i)}`}>
                        {b.beban}
                      </span>
                      <span>{b.volume}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Desktop (≥768 px): tabel kolom lega (§6.6). */}
              {sets.length > 0 && (
                <div className="hidden md:block">
                  <table className="w-full border-collapse">
                    <caption className="sr-only">
                      Set untuk {ex?.name ?? ''}
                    </caption>
                    <thead>
                      <tr className="border-b border-line">
                        <th scope="col" className={`w-16 ${KELAS_HEADER_KOL} text-center`}>
                          Set
                        </th>
                        <th scope="col" className={KELAS_HEADER_KOL}>
                          Reps
                        </th>
                        <th scope="col" className={KELAS_HEADER_KOL}>
                          Beban
                        </th>
                        <th scope="col" className={`${KELAS_HEADER_KOL} text-right`}>
                          Volume
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {barisSet.map((b, i) => (
                        <tr key={b.nomor} className="border-b border-line last:border-0">
                          <td className="py-1.5 text-center text-sm tabular-nums text-ink">
                            {b.nomor}
                          </td>
                          <td
                            className={`py-1.5 text-sm tabular-nums text-ink transition-colors duration-500${kelasSel(i)}`}
                          >
                            {b.reps}
                          </td>
                          <td
                            className={`py-1.5 text-sm tabular-nums text-ink transition-colors duration-500${kelasSel(i)}`}
                          >
                            {b.beban}
                          </td>
                          <td className="py-1.5 text-right text-sm tabular-nums text-ink">
                            {b.volume}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Footer "Volume exercise" — N/A tanpa external load. */}
              <p className="mt-3 flex items-center justify-between border-t border-line pt-2 text-sm">
                <span className="text-ink-muted">Volume exercise</span>
                <span className="font-semibold tabular-nums text-ink" data-testid="volume-exercise">
                  {teksVol}
                </span>
              </p>
            </li>
          )
        })}
      </ul>

      {/* Aksi (§6.6 "Aksi"): mobile — Edit Workout + "atau" +
          Hapus workout; desktop — Edit di header, Hapus tetap
          terpisah di bawah. */}
      <div className="mt-6 space-y-3">
        <Button size="md" className="w-full md:hidden" onClick={keEdit}>
          Edit Workout
        </Button>
        <div className="flex items-center gap-3 text-xs text-ink-muted md:hidden">
          <span aria-hidden="true" className="h-px flex-1 bg-line" />
          atau
          <span aria-hidden="true" className="h-px flex-1 bg-line" />
        </div>
        {/* **Hapus workout** (T2-19): danger terpisah di bawah
            (§6.6 wireframe) → **O03** di bawah. Revisi T4-12 #2:
            `size="md"` (text-sm) — seragam dengan kedua tombol Edit;
            teks sedikit lebih kecil dari `lg` (keputusan user). */}
        <div className="flex justify-center">
          <Button variant="danger" size="md" className="w-full md:w-auto" onClick={bukaDialogHapus}>
            Hapus workout
          </Button>
        </div>
      </div>

      {/* O03 — konfirmasi hapus workout (§6.11): judul + pesan
          menyebut nama sesi & sifat permanen (§8.8); fokus awal
          Batal, Esc/backdrop = Batal, "Menghapus…" saat proses —
          semuanya ditangani `ConfirmDialog` (T1-12). */}
      <ConfirmDialog
        open={dialogHapus}
        title="Hapus workout?"
        message={`"${sesi.name}" akan dihapus permanen, termasuk semua set dan volumenya. Tindakan ini tidak dapat dibatalkan.`}
        confirmLabel="Hapus workout"
        cancelLabel="Batal"
        processing={menghapus}
        processingLabel="Menghapus…"
        onCancel={() => setDialogHapus(false)}
        onConfirm={jalankanHapus}
      />
    </div>
  )
}

export default SessionDetailPage
