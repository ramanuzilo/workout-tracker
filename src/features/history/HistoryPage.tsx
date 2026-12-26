// ============================================================
// EVOLTRA — HistoryPage (UI_UX_SPEC.md §6.7 P06, D11,
// TECH_SPEC.md §8.1, backlog T3-02 + T3-03)
//
// Tujuan §6.7: menemukan sesi lama dengan cepat — primary action
// membuka detail (tanpa tombol primary global).
//
// Yang dipegang (acceptance T3-02 + T3-03):
// - daftar terurut tanggal terbaru, dikelompokkan per bulan dengan
//   label (D11: "Desember 2026"; casing uppercase via CSS)
// - volume `N/A` bila tanpa external load (item `HistoryItem`)
// - pagination MENAMBAH data tanpa menghapus yang sudah ada —
//   halaman disimpan kumulatif di state lokal; offset = jumlah yang
//   sudah tampil sehingga gagal muat tidak melewatkan halaman
// - filter tanggal preset **7/30/90 hari + Semua + Kustom**
//   (default 30 hari §6.7); mengganti filter MERESET daftar ke
//   halaman pertama; chip **Kustom** hanya MEMBUKA panel
//   Dari/Sampai + **Terapkan** — query baru berubah saat Terapkan;
//   Dari > Sampai → error inline dan filter TIDAK diterapkan
// - counter "N workout" = TOTAL tanpa filter (§6.7 wireframe;
//   acceptance: filter tidak mengubah angka di luar daftar) —
//   sekaligus pembeda empty total vs empty filter; urutan header
//   SATU KOLOM: judul → filter → counter (revisi 25 Des 2026)
// - empty total: **"Belum ada riwayat"** + **Mulai Workout**;
//   empty filter: **"Tidak ada workout pada periode ini"** +
//   **Tampilkan 30 hari** (dari preset 7) / **Tampilkan semua**
// - error memuat: banner + **Coba lagi** (§6.7 state); gagal saat
//   memuat lebih banyak: teks "Gagal memuat. Coba lagi." di bawah
//   daftar (§6.7 pagination)
// - skeleton awal: 4 kartu + skeleton filter (§11.3/state §6.7),
//   **gate 300 ms** (T3-08 — pola Dashboard/Progress: respons cepat
//   tidak menampilkan skeleton sama sekali)
// - tombol **Muat lebih banyak** bila `hasMore`; habis → teks
//   "Semua workout sudah ditampilkan."
// - **Coba lagi TIDAK menghilang saat retry** (T3-08, §11.9): banner
//   menahan pesan error terakhir selama refetch berjalan dan tombol
//   menampilkan spinner (`useBannerRetry` + prop `loading` Banner)
//
// Keputusan (dicatat di backlog T3-03 + T3-08):
// - Preset `N hari` = `from = today − (N−1)`, `to = today`
//   (N hari termasuk hari ini, komponen lokal §7.4).
// - Panel Kustom: kedua field opsional (boleh salah satu); validasi
//   hanya bila keduanya terisi (persis AC).
// - Empty filter: preset 7 → "Tampilkan 30 hari" (naik bertahap);
//   30/90/Kustom → "Tampilkan semua".
// - Gagal memuat counter → counter disembunyikan (senyap) — tidak
//   mengganggu daftar; empty bila count tak diketahui memakai
//   empty filter (jangan mengklaim "Belum ada riwayat").
// - T3-08: gate skeleton memakai `useSkeletonVisible(memuatAwal)`
//   — chip filter ikut terskeleton HANYA setelah 300 ms (sebelumnya
//   langsung, sehingga respons cepat berkedip); empty state tetap
//   memakai `memuatAwal` mentah agar tidak pernah muncul saat data
//   masih dimuat; 4 kartu daftar juga `memuatAwal` mentah karena
//   gate 300 ms sudah ada di dalam `SkeletonList` (jangan digate
//   dua kali → 600 ms).
// ============================================================

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Banner } from '@/components/ui/Banner'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Input'
import { Skeleton, SkeletonList, useSkeletonVisible } from '@/components/ui/Skeleton'
import { useBannerRetry } from '@/hooks/useBannerRetry'
import { useHistory, useSessionCount } from '@/hooks/useHistory'
import { errRentangTanggal, formatMonthID, rentangHariTerakhir } from '@/lib/date'
import type { ListSessionsResult } from '@/features/history/api'
import type { SessionSummary } from '@/types/domain'
import { HistoryItem } from './components/HistoryItem'

/** Ukuran halaman — default §6.6 (30). */
const HAL = 30

/** Pilihan filter §6.7 (tabel "Filter"); default 30 hari. */
type Preset = '7' | '30' | '90' | 'all' | 'custom'

/** Rentang tanggal ISO; field boleh kosong (tanpa batas). */
interface Rentang {
  from?: string
  to?: string
}

const PRESET: { id: Preset; label: string }[] = [
  { id: '7', label: '7 hari' },
  { id: '30', label: '30 hari' },
  { id: '90', label: '90 hari' },
  { id: 'all', label: 'Semua' },
  { id: 'custom', label: 'Kustom' },
]

/** Chip filter: aktif = primary-soft + border primary + teks tebal (§10). */
function chipKelas(aktif: boolean): string {
  return [
    'shrink-0 rounded-control border px-3 py-1.5 text-sm transition-colors',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
    aktif
      ? 'border-primary bg-primary-soft font-semibold text-ink'
      : 'border-line bg-surface text-ink-muted hover:bg-bg',
  ].join(' ')
}

/** Terjemahan preset non-Kustom → rentang query (Kustom lewat Terapkan). */
function rentangPreset(p: Preset): Rentang {
  if (p === 'all') return {}
  if (p === 'custom') return {} // tak dipakai — lihat pilihPreset()
  return rentangHariTerakhir(Number(p))
}

interface GrupBulan {
  /** `YYYY-MM` — kunci stabil supaya halaman baru merge mulus. */
  key: string
  label: string
  items: SessionSummary[]
}

/**
 * Daftar terurut `workout_date` desc → kelompok per bulan (D11).
 * Karena data sudah terurut, cukup scan linear sekali jalan.
 */
function kelompokPerBulan(items: SessionSummary[]): GrupBulan[] {
  const grup: GrupBulan[] = []
  for (const s of items) {
    const key = s.workoutDate.slice(0, 7)
    const akhir = grup[grup.length - 1]
    if (akhir?.key === key) {
      akhir.items.push(s)
    } else {
      grup.push({ key, label: formatMonthID(s.workoutDate), items: [s] })
    }
  }
  return grup
}

export function HistoryPage() {
  const navigate = useNavigate()

  // Akumulasi halaman: halaman pertama mengganti, halaman
  // berikutnya menambah — tidak ada data yang hilang saat pagination.
  const [daftar, setDaftar] = useState<SessionSummary[]>([])
  const [offset, setOffset] = useState(0)

  // Filter tanggal (T3-03): default 30 hari (§6.7). `preset` = chip
  // aktif (Kustom = panel terbuka); `rentang` = rentang yang
  // BENAR-BENAR dipakai query — berubah hanya saat preset lain
  // dipilih atau panel Kustom di-Terapkan. Menekan chip Kustom hanya
  // MEMBUKA panel (§6.7: "Kustom → membuka panel Dari/Sampai +
  // tombol Terapkan") — filter tidak berubah sebelum Terapkan.
  const [preset, setPreset] = useState<Preset>('30')
  const [rentang, setRentang] = useState<Rentang>(() => rentangHariTerakhir(30))
  const [dari, setDari] = useState('')
  const [sampai, setSampai] = useState('')
  const [errKustom, setErrKustom] = useState<string | null>(null)

  const { from, to } = rentang

  const sesi = useHistory({ from, to, limit: HAL, offset })
  // Counter tanpa filter (deps `[]`) — tak berubah saat filter berganti.
  const hitung = useSessionCount()

  // Terima objek data BARU saja (identitas berbeda dari yang sudah
  // diproses): render ulang dengan objek lama tidak menggandakan
  // baris, dan retry setelah gagal tetap menambah hasil baru.
  const dataDiproses = useRef<ListSessionsResult | null>(null)
  useEffect(() => {
    if (!sesi.data || dataDiproses.current === sesi.data) return
    dataDiproses.current = sesi.data
    setDaftar((prev) => {
      if (offset === 0) return sesi.data!.items
      const sudah = new Set(prev.map((s) => s.id))
      return [...prev, ...sesi.data!.items.filter((s) => !sudah.has(s.id))]
    })
  }, [sesi.data, offset])

  const memuatAwal = daftar.length === 0 && (sesi.loading || hitung.loading)
  const memuatLebih = sesi.loading && daftar.length > 0

  // Banner error menahan pesan terakhir selama retry berjalan (§11.9,
  // T3-08) — tombol Coba lagi berubah jadi loading, bukan menghilang.
  // Pesan lama gugur saat rentang filter berubah (konteks baru).
  const errBanner = useBannerRetry(sesi, `${from ?? ''}|${to ?? ''}`)
  const errorAwal = errBanner.error !== null && daftar.length === 0
  const errorLebih = errBanner.error !== null && daftar.length > 0
  const hasMore = sesi.data?.hasMore ?? false
  const kosongTotal = !memuatAwal && !errorAwal && daftar.length === 0 && hitung.data === 0
  const kosongFilter = !memuatAwal && !errorAwal && daftar.length === 0 && hitung.data !== 0

  // Skeleton awal gate 300 ms (§11.3, T3-08): respons cepat tidak
  // menampilkan skeleton sama sekali. Empty state tetap memakai
  // `memuatAwal` mentah — tidak boleh muncul selama data dimuat.
  const skeletonAwal = useSkeletonVisible(memuatAwal)

  // Offset = jumlah yang sudah tampil: fetch berikutnya melanjutkan
  // persis dari situ (gagal pun, klik ulang tidak melewatkan halaman).
  const muatLebih = () => setOffset(daftar.length)

  /**
   * Ganti preset → MERESET daftar ke halaman pertama (§6.7:
   * "Mengganti filter mereset daftar ke halaman pertama").
   * Reset dilakukan di handler (bukan effect) agar tidak ada fetch
   * dengan offset lama pada rentang baru.
   *
   * Kustom hanya membuka panel — query TIDAK berubah sampai
   * Terapkan (rentang diganti di `terapkanKustom`).
   */
  const pilihPreset = (p: Preset) => {
    if (p === 'custom') {
      setPreset('custom')
      return
    }
    setPreset(p)
    setRentang(rentangPreset(p))
    setDaftar([])
    setOffset(0)
  }

  /**
   * Terapkan panel Kustom; Dari > Sampai → error inline, jangan
   * terapkan (§6.7). Validasi `errRentangTanggal` = jaring
   * pengaman terakhir — error sudah tampil langsung saat tanggal
   * diubah (pencegahan 25 Des 2026, sama dengan filter Progress).
   */
  const terapkanKustom = (e: FormEvent) => {
    e.preventDefault()
    const errBaru = errRentangTanggal(dari, sampai)
    if (errBaru) {
      setErrKustom(errBaru)
      return
    }
    setErrKustom(null)
    setPreset('custom')
    setRentang({ from: dari || undefined, to: sampai || undefined })
    setDaftar([])
    setOffset(0)
  }

  // Aksi empty filter (§6.7 state): preset 7 naik bertahap ke 30
  // hari; sisanya langsung ke Semua.
  const aksiKosongFilter =
    preset === '7'
      ? { label: 'Tampilkan 30 hari', onClick: () => pilihPreset('30') }
      : { label: 'Tampilkan semua', onClick: () => pilihPreset('all') }

  return (
    <>
      {/* Header URUTAN SATU KOLOM (revisi user 25 Des 2026):
          judul → filter → total workout. Sebelumnya counter menempel
          di bawah judul dan desktop memakai baris 2 kolom. */}
      <header className="mb-4">
        <h1 className="text-xl font-bold text-ink">History</h1>

        {/* Chips filter — scroll horizontal (§6.7); skeleton saat
            loading awal (gate 300 ms §11.3 — T3-08). */}
        <div className="mt-3 min-w-0">
          {skeletonAwal ? (
            <div className="flex gap-2" aria-hidden="true">
              {PRESET.map((p) => (
                <Skeleton key={p.id} className="h-9 w-16 rounded-control" />
              ))}
            </div>
          ) : (
            <div
              className="flex gap-2 overflow-x-auto pb-1"
              role="group"
              aria-label="Filter tanggal"
            >
              {PRESET.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={preset === p.id}
                  onClick={() => pilihPreset(p.id)}
                  className={chipKelas(preset === p.id)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Panel Kustom (§6.7): tanggal Dari / Sampai + tombol
            Terapkan — menempel pada filter (di atas counter). */}
        {preset === 'custom' && (
          <form
            onSubmit={terapkanKustom}
            // Inline error kami yang jadi gerbang validasi — jangan
            // ditimpa bubble native (pencegahan 25 Des 2026).
            noValidate
            className="mt-3 grid gap-3 rounded-card border border-line bg-surface p-3 sm:grid-cols-2"
          >
            <Input
              type="date"
              label="Dari"
              optional
              // Pencegahan (25 Des 2026): Dari dibatasi Sampai yang
              // sudah dipilih — berlaku sama dengan filter Progress.
              max={sampai || undefined}
              value={dari}
              onChange={(e) => {
                setDari(e.target.value)
                setErrKustom(errRentangTanggal(e.target.value, sampai))
              }}
            />
            <Input
              type="date"
              label="Sampai"
              optional
              // Pencegahan: Sampai tidak boleh sebelum Dari.
              min={dari || undefined}
              value={sampai}
              onChange={(e) => {
                setSampai(e.target.value)
                setErrKustom(errRentangTanggal(dari, e.target.value))
              }}
            />
            {errKustom && (
              <p role="alert" className="text-sm text-danger sm:col-span-2">
                {errKustom}
              </p>
            )}
            <div className="sm:col-span-2">
              <Button type="submit" variant="secondary">
                Terapkan
              </Button>
            </div>
          </form>
        )}

        {/* Counter TOTAL tanpa filter (§6.7) — urutan terakhir setelah
            judul & filter (revisi 25 Des 2026); bila gagal → senyap. */}
        {hitung.data !== null && (
          <p className="mt-1.5 text-sm text-ink-muted">{hitung.data} workout</p>
        )}
      </header>

      {/* Error memuat (§6.7 state): banner pesan ramah + Coba lagi;
          pesan bertahan selama retry + tombol loading (§11.9, T3-08). */}
      {errorAwal && errBanner.error && (
        <div className="mb-4">
          <Banner
            action={{ label: 'Coba lagi', onClick: errBanner.retry, loading: errBanner.loading }}
          >
            {errBanner.error.userMessage}
          </Banner>
        </div>
      )}

      {/* Loading awal: skeleton filter (di header) + 4 kartu (§11.3,
          gate 300 ms — T3-08). 4 kartu memakai `memuatAwal` mentah:
          gate 300 ms dilakukan DI DALAM `SkeletonList` — membungkusnya
          dengan `skeletonAwal` akan menggandakan jadi 600 ms. */}
      {memuatAwal && <SkeletonList loading={memuatAwal} count={4} />}

      {/* Empty total (§6.7 state): tanpa workout sama sekali —
          berlaku walau filter aktif (count = total tanpa filter). */}
      {kosongTotal && (
        <EmptyState
          title="Belum ada riwayat"
          description="Workout yang Anda simpan akan muncul di sini."
          action={{
            label: 'Mulai Workout',
            onClick: () => navigate('/workout/new'),
          }}
        />
      )}

      {/* Empty filter (§6.7 state): ada data, tapi tidak di rentang ini. */}
      {kosongFilter && (
        <EmptyState
          title="Tidak ada workout pada periode ini"
          description="Ubah rentang tanggal untuk melihat data lain."
          action={aksiKosongFilter}
        />
      )}

      {daftar.length > 0 && (
        <div className="space-y-6">
          {kelompokPerBulan(daftar).map((grup) => (
            <section key={grup.key} aria-label={grup.label}>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                {grup.label}
              </h2>
              <ul className="space-y-3">
                {grup.items.map((s) => (
                  <HistoryItem key={s.id} session={s} />
                ))}
              </ul>
            </section>
          ))}

          {/* Pagination §6.7: gagal → teks + Coba lagi (menjadi
              loading selama retry, §11.9 T3-08); masih ada →
              tombol (disabled + "Memuat…" saat proses); habis →
              teks kecil tanpa tombol. */}
          <div className="pb-2 text-center">
            {errorLebih ? (
              <p className="text-sm text-ink-muted">
                Gagal memuat.{' '}
                <Button
                  variant="ghost"
                  size="sm"
                  loading={errBanner.loading}
                  onClick={errBanner.retry}
                >
                  Coba lagi
                </Button>
              </p>
            ) : hasMore ? (
              <Button
                variant="secondary"
                size="lg"
                className="w-full sm:w-auto"
                loading={memuatLebih}
                onClick={muatLebih}
              >
                {memuatLebih ? 'Memuat…' : 'Muat lebih banyak'}
              </Button>
            ) : (
              <p className="text-sm text-ink-muted">
                Semua workout sudah ditampilkan.
              </p>
            )}
          </div>
        </div>
      )}
    </>
  )
}

export default HistoryPage
