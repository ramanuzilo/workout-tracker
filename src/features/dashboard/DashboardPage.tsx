// ============================================================
// EVOLTRA — DashboardPage (UI_UX_SPEC.md §6.2 P02, §9.2,
// TECH_SPEC.md §8.9, backlog T3-05)
//
// Tujuan §6.2: menjawab "apa yang sudah saya lakukan?" dan
// "bagaimana mulai lagi?" dalam sekali pandang — urutan informasi:
// periode → volume → workout/set → grafik (aktivitas + volume per
// workout) → workout terakhir (§6.2, revisi user 24 Des 2026).
//
// Yang dipegang (acceptance T3-05):
// - segmented **7 hari / 30 hari / Semua**, default 7 (§8.9);
//   pola radiogroup + panah kiri/kanan (§12.3) + roving tabindex
// - helper periode: 7/30 → rentang AKTUAL ("13–19 Des 2026",
//   §9.2); **'all' → "Sejak workout pertama"** — TANPA rentang
//   tanggal palsu; pada 'all' tanpa data helper tidak ditampilkan
// - hero TOTAL VOLUME: `N/A` + helper "Tidak ada beban eksternal
//   tercatat." bila tanpa external load (jangan `0 kg`, §7.1);
//   tanpa helper "dari N workout" (revisi user 21 Des 2026 —
//   jumlah workout sudah ada di kartu "Workout")
// - Workout/Set: `0` sah dan ditampilkan sebagai `0` (§6.2)
// - kartu ringkasan TIDAK interaktif; hanya **Lihat semua** →
//   History yang dapat diklik (acceptance T3-05)
// - daftar **Workout terakhir**: maks 3 item terbaru DALAM periode
//   (revisi user 24 Des 2026 — sebelumnya 5; §9.2 ganti periode
//   memuat ulang angka DAN daftar); seluruh
//   kartu → Session Detail; item memakai `HistoryItem` (§9.2 — satu
//   komponen dengan History, gaya `history_card.png` revisi poin 2:
//   judul+tanggal, chip Volume (kg)/Exercise/Set, chevron)
// - **grafik** (revisi user 24 Des 2026 — putaran 2: heatmap +
//   line; UI_UX_SPEC §6.2 lama melarang chart di Dashboard →
//   dokumen disesuaikan): dua kartu di atas "Workout terakhir" —
//   Aktivitas (HEATMAP sel per hari, nada = 0/1/2+ workout) +
//   Volume per hari (LINE 2 seri weight training vs calisthenics,
//   penanda khusus untuk sesi tanpa beban). Area
//   grafik SELALU tampil bila halaman menampilkan data; periode
//   kosong → catatan di dalam kartu (keputusan user). Recharts di-
//   lazy → bundle awal tetap tanpa recharts (keputusan T3-07).
// - states (§6.2 tabel state):
//   * loading awal → skeleton: blok hero + 2 kartu kecil + 2 kartu
//     grafik + 2 kartu list, gate 300 ms (§11.3 — respons cepat tak
//     berkedip)
//   * total data 0 (semua periode, termasuk 'all') → empty state
//     besar "Belum ada workout" + **Mulai Workout Pertama**
//   * 7/30 kosong tapi ada data lama → banner "Tidak ada workout
//     dalam {periode} terakhir." + **Tampilkan semua** +
//     "Lihat semua di History" — BUKAN empty besar
//   * error → banner + **Coba lagi**; data yang sudah tampil tetap
//     dipertahankan (§6.2); Coba lagi TIDAK menghilang saat retry —
//     tombol menampilkan spinner (§11.9, T3-08)
//   * gagal memuat DAFTAR (ringkasan sukses) → banner error di area
//     "Workout terakhir" dengan Coba lagi, angka tetap tampil
//     (§11.8 baris 1 — T3-08); tidak digabung ke banner atas agar
//     pesan tidak muncul dua kali
//   * truncated (cap 5.000 §8.4) → banner "Ringkasan memuat 5.000
//     workout terbaru." — jangan menyajikan angka seolah menyeluruh
//
// Keputusan (dicatat di backlog T3-05 + T3-08):
// - Daftar memakai `useHistory` (rentang periode aktif, limit 3 —
//   revisi user 24 Des 2026); guard stale memakai pola ref-tag HistoryPage: `useAsync`
//   mempertahankan data lama saat refetch, jadi item periode lama
//   disembunyikan sampai data periode BARU tiba — tidak pernah
//   disajikan sebagai data periode baru.
// - Skeleton memakai `useSkeletonVisible` (gate 300 ms) sehingga
//   ganti periode yang cepat tidak menampilkan skeleton sama sekali
//   — T3-08: skeleton daftar ikut gate yang sama lewat
//   `SkeletonList` (gate 300 ms ada di dalam komponennya; beri
//   `memuatDaftar` mentah, jangan digate dua kali).
// ============================================================

import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Banner } from '@/components/ui/Banner'
import { EmptyState } from '@/components/ui/EmptyState'
import { Skeleton, SkeletonList, useSkeletonVisible } from '@/components/ui/Skeleton'
import { HAL_SUMMARY, MAKS_HALAMAN } from '@/features/dashboard/api'
import { useBannerRetry } from '@/hooks/useBannerRetry'
import { useHistory } from '@/hooks/useHistory'
import { useDashboard } from '@/hooks/useDashboard'
import { formatNumberID } from '@/lib/calculations'
import { formatRentangID, rentangHariTerakhir } from '@/lib/date'
import type { ListSessionsResult } from '@/features/history/api'
import type { DashboardPeriod } from '@/types/domain'
import { HistoryItem } from '@/features/history/components/HistoryItem'
import { SummaryCard } from './components/SummaryCard'

// Grafik Dashboard di-lazy (revisi user 24 Des 2026): Recharts tetap
// di chunk terpisah dari bundle awal (keputusan T3-07 — sama seperti
// route Progress).
const DashboardCharts = lazy(() => import('./components/DashboardCharts'))

/**
 * Jumlah item "Workout terakhir" — revisi user 24 Des 2026:
 * dari 5 menjadi **3** (cukup 3 terbaru; "Lihat semua" → History).
 */
const DAFTAR_LIMIT = 3

/** Urutan segmented §6.2 — default 7 hari (§8.9). */
const PERIODE: DashboardPeriod[] = [7, 30, 'all']

const LABEL_PERIODE: Record<DashboardPeriod, string> = {
  7: '7 hari',
  30: '30 hari',
  all: 'Semua',
}

/** Ikon barbel untuk empty state besar (§6.2 state — "ikon barbel"). */
const IKON_BARBEL = (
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
    <path d="M2.5 9.5v5M5.5 6.5v11M18.5 6.5v11M21.5 9.5v5M5.5 12h13" />
  </svg>
)

/** Segmen aktif = surface + shadow (pola AuthPage §6.1). */
function kelasSegmen(aktif: boolean): string {
  return [
    'min-h-touch rounded-control px-3 text-sm font-medium transition-colors',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset',
    aktif ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink',
  ].join(' ')
}

export function DashboardPage() {
  const navigate = useNavigate()
  const [periode, setPeriode] = useState<DashboardPeriod>(7)

  const ringkasan = useDashboard(periode)

  // Daftar "Workout terakhir": 5 terbaru dalam periode aktif —
  // §9.2: ganti periode memuat ulang angka DAN daftar. Primitif
  // (string ISO) sebagai dependensi → tanpa refetch percuma.
  const rentang = periode === 'all' ? null : rentangHariTerakhir(periode)
  const daftar = useHistory({ ...(rentang ?? {}), limit: DAFTAR_LIMIT, offset: 0 })

  // Guard daftar (pola ref-tag HistoryPage): `useAsync` sengaja
  // mempertahankan data lama saat refetch (anti-kedip) — untuk
  // pergantian periode itu menyesatkan, jadi data di-tag dengan
  // periode saat tiba; item periode LAMA disembunyikan sampai data
  // periode baru datang (acceptance: tidak menampilkan data periode
  // lama sebagai data baru).
  const dataTag = useRef<ListSessionsResult | null>(null)
  const [periodeDaftar, setPeriodeDaftar] = useState<DashboardPeriod>(periode)
  useEffect(() => {
    if (daftar.data && dataTag.current !== daftar.data) {
      dataTag.current = daftar.data
      setPeriodeDaftar(periode)
    }
  }, [daftar.data, periode])

  const items = periodeDaftar === periode ? (daftar.data?.items ?? []) : []
  const data = ringkasan.data

  const memuatAwal = data === null && ringkasan.loading
  const skeletonAwal = useSkeletonVisible(memuatAwal)

  // Error dipecah per sumber (T3-08, §11.8 baris 1): banner ATAS
  // khusus ringkasan; kegagalan daftar ditampilkan di area "Workout
  // terakhir" dengan Coba lagi sendiri — pesan tidak muncul dua
  // kali dan angka tetap terbaca. Keduanya menahan pesan selama
  // retry berjalan (§11.9) dan gugur saat periode berganti.
  const errRingkasan = useBannerRetry(ringkasan, periode)
  const errDaftar = useBannerRetry(daftar, periode)

  // Empty besar = TIDAK ada data sama sekali (§6.2 — berlaku untuk
  // semua periode, termasuk 'all' tanpa banner "periode kosong").
  const kosongTotal = data !== null && !data.hasAnyData
  // Banner periode kosong HANYA 7/30 (§6.2): 'all' mencakup
  // seluruh riwayat sehingga selalu sinkron dengan total data.
  const kosongPeriode =
    data !== null && data.hasAnyData && !data.hasDataInPeriod && periode !== 'all'
  const memuatDaftar = daftar.loading && items.length === 0
  // Skeleton daftar di-gate 300 ms DI DALAM `SkeletonList` (§11.3) —
  // cukup beri `memuatDaftar` mentah; membungkusnya dengan
  // `useSkeletonVisible` lagi akan menggandakan jadi 600 ms.

  const refSegmen = useRef<Array<HTMLButtonElement | null>>([null, null, null])

  // Helper periode (§9.2): 7/30 → rentang aktual agar tidak
  // ambigu; 'all' → cakupan eksplisit, JANGAN rentang tanggal
  // palsu (acceptance T3-05); 'all' tanpa data → tidak ditampilkan.
  const keterangan = data
    ? periode === 'all'
      ? data.hasAnyData
        ? 'Sejak workout pertama'
        : null
      : formatRentangID(rentang!.from, rentang!.to)
    : null

  // Panah kiri/kanan/atas/bawah memilih segmen (§12.3 segmented),
  // memutar ujung, dan memindahkan fokus — pola radiogroup AuthPage.
  function padaPanah(event: KeyboardEvent<HTMLButtonElement>, indeks: number) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      return
    }
    event.preventDefault()
    const maju = event.key === 'ArrowRight' || event.key === 'ArrowDown'
    const target = (indeks + (maju ? 1 : PERIODE.length - 1)) % PERIODE.length
    setPeriode(PERIODE[target])
    refSegmen.current[target]?.focus()
  }

  return (
    <>
      <header className="mb-4">
        <h1 className="text-xl font-bold text-ink">Dashboard</h1>
        <p className="text-sm text-ink-muted">Ringkasan latihan Anda</p>

        {/* Segmented periode (§6.2): default 7; roving tabindex —
            hanya segmen aktif berhenti di urutan Tab. */}
        <div
          role="radiogroup"
          aria-label="Periode ringkasan"
          className="mt-3 inline-flex gap-1 rounded-control border border-line bg-bg p-1"
        >
          {PERIODE.map((p, i) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={periode === p}
              tabIndex={periode === p ? 0 : -1}
              ref={(el) => {
                refSegmen.current[i] = el
              }}
              onClick={() => setPeriode(p)}
              onKeyDown={(e) => padaPanah(e, i)}
              className={kelasSegmen(periode === p)}
            >
              {LABEL_PERIODE[p]}
            </button>
          ))}
        </div>

        {keterangan && (
          <p className="mt-1.5 text-sm text-ink-muted">{keterangan}</p>
        )}
      </header>

      {/* Error ringkasan (§6.2): banner pesan ramah + Coba lagi;
          pesan bertahan selama retry + tombol loading (§11.9, T3-08);
          data yang sudah tampil tetap dipertahankan di bawahnya. */}
      {errRingkasan.error && (
        <div className="mb-4">
          <Banner
            action={{
              label: 'Coba lagi',
              onClick: errRingkasan.retry,
              loading: errRingkasan.loading,
            }}
          >
            {errRingkasan.error.userMessage}
          </Banner>
        </div>
      )}

      {/* Loading awal / ganti periode: skeleton bentuk final
          (hero + 2 kartu kecil + 2 kartu list), gate 300 ms §11.3. */}
      {skeletonAwal ? (
        <div aria-hidden="true" className="space-y-3">
          <Skeleton className="h-24 rounded-card" />
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-20 rounded-card" />
            <Skeleton className="h-20 rounded-card" />
          </div>
          <Skeleton className="h-32 rounded-card" />
          <Skeleton className="h-48 rounded-card" />
          <Skeleton className="h-24 rounded-card" />
          <Skeleton className="h-24 rounded-card" />
        </div>
      ) : data ? (
        <>
          {/* Cap 5.000 (§8.4): jelaskan batasnya — jangan diam-diam
              memotong data atau menyajikan angka seolah menyeluruh. */}
          {data.truncated && (
            <div className="mb-4">
              <Banner variant="info">
                Ringkasan memuat {formatNumberID(HAL_SUMMARY * MAKS_HALAMAN)}{' '}
                workout terbaru.
              </Banner>
            </div>
          )}

          {kosongTotal ? (
            /* Empty besar (§6.2): belum ada workout sama sekali. */
            <EmptyState
              title="Belum ada workout"
              description="Catat latihan pertama Anda untuk melihat ringkasan dan progres."
              icon={IKON_BARBEL}
              action={{
                label: 'Mulai Workout Pertama',
                onClick: () => navigate('/workout/new'),
              }}
            />
          ) : (
            <>
              {/* Kartu ringkasan — TIDAK interaktif (§6.2); mobile:
                  hero penuh + 2 kolom. Desktop (revisi user 24 Des
                  2026): TOTAL VOLUME = ½ kontainer — LEBAR SAMA
                  PERSIS dengan card chart Aktivitas (grid `gap-3`
                  2 kolom yang sama); Workout & Set menempel di
                  kolom kanan (§9.2). */}
              <div className="grid grid-cols-2 gap-3">
                <SummaryCard
                  hero
                  className="col-span-2 md:col-span-1"
                  label="TOTAL VOLUME"
                  value={
                    data.volume === null
                      ? 'N/A'
                      : `${formatNumberID(data.volume)} kg`
                  }
                  // Revisi user (21 Des 2026): helper "dari N workout"
                  // diHAPUS — jumlah workout sudah ada di kartu "Workout"
                  // di sebelahnya (duplikat), dan kartu jadi compact
                  // (tinggi menyamai kartu kecil). Helper null tetap
                  // wajib (§7.1: N/A ≠ 0 kg).
                  helper={
                    data.volume === null
                      ? 'Tidak ada beban eksternal tercatat.'
                      : undefined
                  }
                />
                {/* Kolom kanan (desktop): Workout + Set sejajar —
                    pasangan setengah kontainer yang sama dengan
                    Total Volume di kiri. Mobile: 2 kolom seperti
                    sebelumnya. */}
                <div className="col-span-2 grid grid-cols-2 gap-3 md:col-span-1">
                  <SummaryCard
                    label="Workout"
                    value={formatNumberID(data.sessionCount)}
                  />
                  <SummaryCard label="Set" value={formatNumberID(data.setCount)} />
                </div>
              </div>

              {/* Grafik (revisi user 24 Des 2026): SELALU tampil
                  bila halaman menampilkan data — periode kosong →
                  catatan di dalam kartu. Lazy → chunk Recharts
                  terpisah; fallback = skeleton bentuk final §11.3. */}
              <Suspense
                fallback={
                  <div aria-hidden="true" className="mt-4 space-y-3">
                    <Skeleton className="h-32 rounded-card" />
                    <Skeleton className="h-48 rounded-card" />
                  </div>
                }
              >
                <DashboardCharts items={data.items} rentang={rentang} />
              </Suspense>

              {kosongPeriode ? (
                /* Banner periode kosong (§6.2): 7/30 kosong tapi ada
                   data lama — BUKAN empty besar. */
                <div className="mt-4">
                  <Banner
                    variant="info"
                    action={{
                      label: 'Tampilkan semua',
                      onClick: () => setPeriode('all'),
                    }}
                  >
                    <span>
                      Tidak ada workout dalam {LABEL_PERIODE[periode]} terakhir.
                    </span>{' '}
                    <Link
                      to="/history"
                      className="font-medium text-primary underline underline-offset-2"
                    >
                      Lihat semua di History
                    </Link>
                  </Banner>
                </div>
              ) : (
                /* Workout terakhir (§6.2): maks 3 (revisi user 24
                   Des 2026), urut terbaru,
                   seluruh kartu → Session Detail. */
                <section aria-label="Workout terakhir" className="mt-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h2 className="text-xs font-semibold tracking-wide text-ink-muted">
                      Workout terakhir
                    </h2>
                    <Link
                      to="/history"
                      // min-h-touch: link aksi mandiri → target sentuh
                      // ≥44 px (spec §12.1, audit T4-05; sebelumnya 20 px).
                      className="inline-flex min-h-touch shrink-0 items-center text-sm font-medium text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      Lihat semua <span aria-hidden="true">→</span>
                    </Link>
                  </div>

                  {/* Gagal memuat daftar (§11.8 baris 1, T3-08): angka
                      di atas TETAP tampil, banner + Coba lagi khusus
                      di area daftar — pesan tidak menyatu ke banner
                      ringkasan. Retry menampilkan spinner (§11.9). */}
                  {errDaftar.error && (
                    <div className="mb-3">
                      <Banner
                        action={{
                          label: 'Coba lagi',
                          onClick: errDaftar.retry,
                          loading: errDaftar.loading,
                        }}
                      >
                        {errDaftar.error.userMessage}
                      </Banner>
                    </div>
                  )}

                  {items.length > 0 ? (
                    <ul className="space-y-3">
                      {items.slice(0, DAFTAR_LIMIT).map((s) => (
                        <HistoryItem key={s.id} session={s} />
                      ))}
                    </ul>
                  ) : memuatDaftar ? (
                    <SkeletonList loading={memuatDaftar} count={3} />
                  ) : null}
                </section>
              )}
            </>
          )}
        </>
      ) : null}
    </>
  )
}

export default DashboardPage
