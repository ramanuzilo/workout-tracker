// ============================================================
// EVOLTRA — ProgressPage / P07 (UI_UX_SPEC.md §6.8, §9.3,
// TECH_SPEC.md §8.9 Progress, backlog T3-07)
//
// Urutan keputusan pengguna (§9.3): pilih exercise → pilih metrik →
// baca grafik → (opsional) buka tabel.
//
// Yang dipegang (acceptance T3-07):
// - pemilih exercise berupa tombol (nama + kategori, placeholder
//   "Pilih exercise") yang membuka sheet/modal pencarian; setelah
//   dipilih fokus kembali ke tombol selector (§6.8)
// - segmented **Weight / Reps**, default Weight; mengganti metrik
//   TIDAK menghapus pilihan exercise dan mengganti exercise TIDAK
//   mengubah metrik (§9.3) — pola radiogroup AuthPage/Dashboard
//   (`role="radio"`, `aria-checked`, roving tabindex, panah)
// - satu exercise per chart; `connectNulls={false}` → bodyweight
//   jadi gap; ringkasan Terakhir/Terbaik; tabel alternatif dalam
//   `<details>` (§9.6 — chart bukan satu-satunya sumber data)
// - empty state per kondisi (§6.8 tabel state):
//   * belum pilih → "Pilih exercise untuk melihat progres" + CTA
//     **Pilih Exercise**
//   * belum ada data → "Belum ada data untuk {nama}." + **Mulai Workout**
//   * 1 titik → chart tetap tampil + catatan "Butuh minimal 2 sesi
//     untuk melihat tren."
// - loading → skeleton bentuk final (selector/chart/ringkasan),
//   gate 300 ms (§11.3) — tanpa angka 0 palsu (§9.7)
// - error → SATU banner + **Coba lagi**; pilihan exercise dan data
//   yang sudah tampil tetap dipertahankan (§6.8, §11.8); banner
//   bertahan selama retry + tombol loading (§11.9, T3-08)
//
// Keputusan (dicatat di backlog T3-07 + T3-08):
// - Segmented metrik dirender HANYA setelah exercise dipilih —
//   sebelum itu tidak ada metrik untuk dipilih (§9.3 urutan 1→2).
// - Metrik Weight pada exercise bodyweight → chart diganti catatan
//   "Tidak ada beban eksternal tercatat." (bukan sumbu kosong,
//   §9.7); ringkasan menampilkan `—` dan tabel tetap tersedia.
// - T3-08: banner error memakai `useBannerRetry(exercise.id)` —
//   pesan gugur saat pengguna berganti exercise (konteks baru).
// - Filter rentang HANYA KUSTOM (revisi poin 4, 25 Des 2026):
//   ikon filter di ujung kanan judul chart → panel floating
//   Dari/Sampai + Terapkan (`RentangFilter`); filter berlaku ke
//   chart, ringkasan Terakhir/Terbaik, dan tabel; rentang tanpa
//   data → kartu tetap tampil dengan catatan + "Tampilkan semua
//   tanggal" (jangan mengklaim "Belum ada data" — datanya ada,
//   hanya di luar rentang).
// ============================================================

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Banner } from '@/components/ui/Banner'
import { EmptyState } from '@/components/ui/EmptyState'
import { Skeleton, useSkeletonVisible } from '@/components/ui/Skeleton'
import { LABEL_KATEGORI } from '@/features/exercises/labels'
import { ExercisePicker } from '@/features/workouts/components/ExercisePicker'
import { useBannerRetry } from '@/hooks/useBannerRetry'
import { useProgress } from '@/hooks/useProgress'
import { getPerformedExerciseIds } from './api'
import { formatDateID } from '@/lib/date'
import { track } from '@/lib/analytics'
import type { Exercise, ProgressPoint } from '@/types/domain'
import { ProgressChart } from './components/ProgressChart'
import { cocokRentang, type Rentang } from './components/RentangFilter'
import { LABEL_METRIK, METRIK, formatSelTabel, type Metrik } from './metrics'

/** Ikon grafik garis untuk empty state (§6.8 — "ikon grafik"). */
const IKON_GRAFIK = (
  <svg
    aria-hidden="true"
    className="h-10 w-10"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3 3v18h18" />
    <path d="m7 14 4-4 3 3 5-6" />
  </svg>
)

/** Chevron penanda tombol dapat ditekan (§6.8 "aksi Ganti jelas"). */
const IKON_CHEVRON = (
  <svg
    aria-hidden="true"
    className="h-5 w-5 shrink-0"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="m6 9 6 6 6-6" />
  </svg>
)

/** Segmen aktif = surface + shadow — pola AuthPage §6.1 / Dashboard §6.2. */
function kelasSegmen(aktif: boolean): string {
  return [
    'min-h-touch rounded-control px-3 text-sm font-medium transition-colors',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset',
    aktif ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink',
  ].join(' ')
}

// Tinggi trigger Exercise = tinggi TOTAL filter metrik di sebelahnya
// (border 2 + p-1 8 + tombol min-h-touch 44 = 54 px) — revisi user
// 21 Des 2026 ("kotak Exercise lebih besar dari filter Weight/Reps").
// `min-h-[54px]` tanpa py: konten 2 baris (nama 24 + kategori 20)
// tetap muat & tinggi selalu 54 px (box-border).
const KELAS_TOMBOL = [
  'flex w-full min-h-[54px] items-center gap-3 rounded-control border border-line bg-surface px-3',
  'text-left transition-colors hover:bg-primary-soft',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
].join(' ')

/** Tabel alternatif (§6.8 "Data tabel alternatif") — di bawah kartu. */
function TabelProgres({
  points,
  metrik,
  nama,
}: {
  points: ProgressPoint[]
  metrik: Metrik
  nama: string
}) {
  // Data terurut tanggal naik (§7.2); tabel menampilkan terbaru
  // dulu mengikuti contoh §6.8 (5 Des → 10 Nov).
  const baris = [...points].reverse()

  const kelasKolom = (m: Metrik) =>
    metrik === m ? 'font-semibold text-ink' : 'font-medium text-ink-muted'

  return (
    <details className="mt-3 rounded-card border border-line bg-surface">
      <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset">
        Lihat data tabel
      </summary>
      <div className="overflow-x-auto px-4 pb-4">
        <table className="w-full text-sm">
          <caption className="sr-only">
            Data progres {nama}. Metrik aktif: {LABEL_METRIK[metrik]}.
          </caption>
          <thead>
            <tr className="border-b border-line text-left">
              <th scope="col" className="py-2 pr-4 font-medium text-ink-muted">
                Tanggal
              </th>
              <th scope="col" className={`py-2 pr-4 ${kelasKolom('weight')}`}>
                Weight
                {metrik === 'weight' && (
                  <span className="sr-only"> (metrik aktif)</span>
                )}
              </th>
              <th scope="col" className={`py-2 ${kelasKolom('reps')}`}>
                Reps
                {metrik === 'reps' && <span className="sr-only"> (metrik aktif)</span>}
              </th>
            </tr>
          </thead>
          <tbody>
            {baris.map((p) => (
              <tr key={p.date} className="border-b border-line last:border-b-0">
                <th
                  scope="row"
                  className="whitespace-nowrap py-2 pr-4 text-left font-normal text-ink-muted"
                >
                  {formatDateID(p.date)}
                </th>
                <td className="py-2 pr-4 tabular-nums text-ink">
                  {formatSelTabel(p.topWeight, 'weight')}
                </td>
                <td className="py-2 tabular-nums text-ink">
                  {formatSelTabel(p.totalReps, 'reps')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}

export function ProgressPage() {
  const navigate = useNavigate()
  const [exercise, setExercise] = useState<Exercise | null>(null)
  const [metrik, setMetrik] = useState<Metrik>('weight') // default Weight §6.8
  // Filter rentang (revisi poin 4): HANYA kustom — panel floating
  // ikon filter di judul chart; `{}` = semua tanggal.
  const [rentang, setRentang] = useState<Rentang>({})
  const [pilihTerbuka, setPilihTerbuka] = useState(false)
  // Revisi T4-12 #7: pemisahan urutan picker (§6.8) — ID exercise
  // yang PERNAH muncul di sesi pemakai. `null` = belum dimuat /
  // gagal → picker tanpa pemisahan (grouping kosmetik, lihat api.ts).
  const [pernahIds, setPernahIds] = useState<ReadonlySet<string> | null>(null)

  const progres = useProgress(exercise?.id ?? null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  // Analytics (T4-08): progress_viewed — mount halaman Progress.
  // Guard ref: sekali per mount (StrictMode/dev effect dobel).
  const sudahTrackLihat = useRef(false)
  useEffect(() => {
    if (sudahTrackLihat.current) return
    sudahTrackLihat.current = true
    void track('progress_viewed')
  }, [])

  // Setelah exercise dipilih (lewat sheet ATAU CTA empty state),
  // fokus kembali ke tombol selector (§6.8). Efek ini berjalan
  // setelah Modal mengembalikan fokus ke pemicu lama, sehingga
  // selector yang menang — termasuk saat pemicu lamanya ikut
  // terhapus (CTA "Pilih Exercise" lenyap bersama empty state).
  useEffect(() => {
    if (exercise) triggerRef.current?.focus()
  }, [exercise])

  // Ambil ID yang pernah dilakukan sekali saat mount (T4-12 #7).
  // Gagal → diam (state tetap null → tanpa pemisahan); error
  // tidak ditampilkan karena tidak menghalangi pemakaian halaman.
  useEffect(() => {
    let batal = false
    getPerformedExerciseIds()
      .then((ids) => {
        if (!batal) setPernahIds(ids)
      })
      .catch(() => undefined)
    return () => {
      batal = true
    }
  }, [])

  const points = progres.data
  // Titik sesuai rentang aktif (revisi poin 4) — chart, ringkasan
  // Terakhir/Terbaik, dan tabel memakai hasil filter ini. Kosong
  // (ada data tapi di luar rentang) BUKAN "belum ada data".
  const pointsTampil =
    points === null ? null : points.filter((p) => cocokRentang(p.date, rentang))
  // Belum memilih → bukan loading (useProgress menahan fetch);
  // memilih → data lama tidak dipertahankan antar exercise (guard
  // stale useProgress), jadi `points === null` = sedang memuat.
  const sedangMemuat = exercise !== null && points === null && progres.loading
  const skeleton = useSkeletonVisible(sedangMemuat)
  // Banner menahan pesan error terakhir selama retry berjalan (§11.9,
  // T3-08); pesan lama gugur saat pengguna berganti exercise
  // (konteks fetch baru — §11.8).
  const errBanner = useBannerRetry(progres, exercise?.id ?? null)

  const refSegmen = useRef<Array<HTMLButtonElement | null>>([null, null])

  // Panah memilih metrik (§12.3 segmented), memutar ujung, dan
  // memindahkan fokus — pola radiogroup AuthPage/Dashboard.
  function padaPanah(event: KeyboardEvent<HTMLButtonElement>, indeks: number) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
    event.preventDefault()
    const maju = event.key === 'ArrowRight' || event.key === 'ArrowDown'
    const target = (indeks + (maju ? 1 : METRIK.length - 1)) % METRIK.length
    setMetrik(METRIK[target])
    refSegmen.current[target]?.focus()
  }

  return (
    <>
      <header className="mb-4">
        <h1 className="text-xl font-bold text-ink">Progress</h1>
        <p className="text-sm text-ink-muted">Lihat perkembangan per exercise</p>
      </header>

      {/* Error (§6.8): satu banner + Coba lagi; pilihan exercise
          dan data yang sudah tampil tetap dipertahankan. Pesan
          bertahan selama retry + tombol loading (§11.9, T3-08). */}
      {errBanner.error && (
        <div className="mb-4">
          <Banner
            action={{
              label: 'Coba lagi',
              onClick: errBanner.retry,
              loading: errBanner.loading,
            }}
          >
            {errBanner.error.userMessage}
          </Banner>
        </div>
      )}

      {/* Selector + toggle metrik (§6.8 desktop: satu baris). */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 sm:flex-1">
          <span
            id="label-exercise"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            Exercise
          </span>
          <button
            ref={triggerRef}
            type="button"
            aria-haspopup="dialog"
            aria-labelledby="label-exercise nilai-exercise"
            onClick={() => setPilihTerbuka(true)}
            className={KELAS_TOMBOL}
          >
            <span className="min-w-0 flex-1">
              <span
                id="nilai-exercise"
                className={
                  exercise
                    ? 'block truncate font-semibold text-ink'
                    : 'block truncate text-ink-muted'
                }
              >
                {exercise ? exercise.name : 'Pilih exercise'}
              </span>
              {exercise && (
                <span className="mt-0.5 block truncate text-xs text-ink-muted">
                  {LABEL_KATEGORI[exercise.category]}
                </span>
              )}
            </span>
            {/* Aksi "Ganti" eksplisit (§6.8) — pengguna tidak perlu
                menebak bahwa tombol dapat ditekan. */}
            {exercise && (
              <span className="shrink-0 text-sm font-medium text-primary">Ganti</span>
            )}
            {IKON_CHEVRON}
          </button>
        </div>

        {/* Segmented metrik (§6.8) — hanya setelah exercise dipilih. */}
        {exercise && (
          <div
            role="radiogroup"
            aria-label="Metrik chart"
            className="inline-flex gap-1 self-start rounded-control border border-line bg-bg p-1 sm:self-auto"
          >
            {METRIK.map((m, i) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={metrik === m}
                tabIndex={metrik === m ? 0 : -1}
                ref={(el) => {
                  refSegmen.current[i] = el
                }}
                onClick={() => setMetrik(m)}
                onKeyDown={(e) => padaPanah(e, i)}
                className={kelasSegmen(metrik === m)}
              >
                {LABEL_METRIK[m]}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4">
        {!exercise ? (
          /* Belum pilih (§6.8 state). */
          <EmptyState
            icon={IKON_GRAFIK}
            title="Pilih exercise untuk melihat progres"
            description="Pilih satu exercise untuk melihat perkembangan beban dan reps Anda."
            action={{ label: 'Pilih Exercise', onClick: () => setPilihTerbuka(true) }}
          />
        ) : skeleton ? (
          /* Loading (§9.7): skeleton bentuk final, aria-hidden. */
          <div aria-hidden="true" className="space-y-3">
            <Skeleton className="h-5 w-52 rounded-full" />
            <Skeleton className="h-[280px] rounded-card" />
            <Skeleton className="h-16 rounded-card" />
          </div>
        ) : points && points.length > 0 ? (
          <>
            <ProgressChart
              points={pointsTampil ?? []}
              metrik={metrik}
              rentang={rentang}
              onRentang={setRentang}
            />
            {/* Tabel mengikuti rentang; rentang kosong → kartu chart
                sudah menampilkan catatan + aksi reset (revisi poin 4). */}
            {pointsTampil && pointsTampil.length > 0 && (
              <TabelProgres points={pointsTampil} metrik={metrik} nama={exercise.name} />
            )}
          </>
        ) : points ? (
          /* Exercise belum punya data (§6.8 state). */
          <EmptyState
            icon={IKON_GRAFIK}
            title={`Belum ada data untuk ${exercise.name}.`}
            description="Catat workout dengan exercise ini untuk melihat grafik."
            action={{ label: 'Mulai Workout', onClick: () => navigate('/workout/new') }}
          />
        ) : null}
      </div>

      <ExercisePicker
        open={pilihTerbuka}
        onClose={() => setPilihTerbuka(false)}
        onSelect={setExercise}
        title="Pilih exercise"
        kelompokPernah={pernahIds}
      />
    </>
  )
}

export default ProgressPage
