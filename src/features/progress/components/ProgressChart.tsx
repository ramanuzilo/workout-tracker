// ============================================================
// EVOLTRA — ProgressChart / P07 (UI_UX_SPEC.md §6.8 aturan chart,
// §9.3 anatomi kartu, TECH_SPEC.md §9.6 Chart, backlog T3-07)
//
// Kontrak (acceptance T3-07):
// - SATU garis untuk SATU exercise — data sudah difilter pemilik
//   `useProgress` (PRD §4.3: tidak mencampur exercise).
// - `connectNulls={false}` → sesi tanpa external load jadi GAP,
//   bukan 0 dan bukan garis lurus yang menyesatkan (§9.3).
// - Sumbu X tanggal format pendek (subset label bila > 6 titik,
//   §6.8); sumbu Y (revisi poin 5): angka tick POLOS format id-ID
//   lewat `tickFormatter` + label satuan `LABEL_SUMBU` ("Beban (kg)"
//   / "Reps") dengan `textAnchor: 'middle'` — teks PAS DI TENGAH
//   sumbu (keputusan user 26 Des 2026).
// - Skala sumbu Y = rentang DATA ± padding yang disnap ke angka
//   nice — wireframe §6.8 (50/60/70), bukan bawaan nol Recharts
//   yang menjepit garis progres (keputusan T3-07; angka tetap
//   aktual, §9.1 #2).
// - Tooltip: tanggal lengkap + nilai + satuan (§9.3) dengan warna
//   token tema — bukan gaya bawaan Recharts yang hardcode putih.
// - Warna dari token CSS: garis `--color-primary`, grid horizontal
//   `--color-chart-grid` (§9.7 "Chart: stroke/fill memakai var(...)").
// - Tinggi tetap 280 px lewat `ResponsiveContainer` (§9.6).
// - Ringkasan **Terakhir** (titik terbaru) & **Terbaik** (maksimum)
//   terbaca screen reader lewat `<dl>`; tabel alternatif ada di
//   halaman (§9.6 — chart bukan satu-satunya sumber data).
// - Semua titik tanpa nilai (exercise bodyweight pada metrik Weight)
//   → chart DIGANTI catatan, bukan sumbu kosong (§9.7).
// - Animasi dimatikan → otomatis menghormati `prefers-reduced-motion`
//   (§9.5) dan menjaga test deterministik.
// ============================================================

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Button } from '@/components/ui/Button'
import {
  JUDUL_METRIK,
  LABEL_SUMBU,
  SATUAN,
  formatDenganSatuan,
  intervalLabelX,
  nilaiTitik,
  semuaNull,
  terakhir,
  terbaik,
  type Metrik,
} from '@/features/progress/metrics'
import { formatNumberID } from '@/lib/calculations'
import { formatDateID, formatTanggalPendek } from '@/lib/date'
import type { ProgressPoint } from '@/types/domain'
import { RentangFilter, type Rentang } from './RentangFilter'

/** Tinggi chart tetap (TECH_SPEC.md §9.6 — "mis. 280 px"). */
export const TINGGI_CHART = 280

const MARGIN = { top: 8, right: 8, bottom: 0, left: 0 }

const TICK_STYLE = { fontSize: 12, fill: 'var(--color-text-muted)' }

/** Baris data yang diterima tooltip (sudah dipetakan per metrik). */
interface BarisChart {
  date: string
  value: number | null
}

/**
 * Bulatkan langkah ke angka "nice" 1/2/5 × 10^k (Heckbert).
 */
function niceStep(x: number): number {
  const exp = Math.floor(Math.log10(x))
  const base = 10 ** exp
  const frac = x / base
  const nice = frac < 1.5 ? 1 : frac < 3 ? 2 : frac < 7 ? 5 : 10
  return nice * base
}

/**
 * Rentang sumbu Y mengikuti DATA (± 12% padding), bukan nol.
 *
 * Wireframe §6.8 memakai skala rentang (50/60/70) — tujuan halaman
 * ini menjawab "apakah beban berubah?" (§9.1 #1), dan garis yang
 * terjepit di sepertiga atas kanvas dengan sumbu 0–100 tidak
 * terbaca. Nilai tetap aktual (label sumbu menampilkan angka
 * sebenarnya) — tidak ada klaim peningkatan (§9.1 #2).
 *
 * Recharts membagi domain menjadi 5 tick (4 interval) tanpa
 * pembulatan, jadi kedua ujung disnap ke kelipatan langkah "nice"
 * — label selalu bulat ("60", bukan "57,3"; satuan ada di label
 * sumbu, revisi poin 5).
 *
 * Semua-null tidak pernah sampai ke sini (sudah diganti catatan
 * §9.7); pengaman `length === 0` hanya untuk ketahanan tipe.
 */
function domainY(values: ReadonlyArray<number | null>): [number, number] {
  const isi = values.filter((v): v is number => v !== null)
  if (isi.length === 0) return [0, 1]
  const min = Math.min(...isi)
  const max = Math.max(...isi)
  const pad = max > min ? (max - min) * 0.12 : Math.max(Math.abs(max) * 0.12, 1)
  const lo0 = min - pad
  const hi0 = max + pad
  let step = niceStep((hi0 - lo0) / 4)
  let lo = Math.floor(lo0 / step) * step
  let hi = lo + 4 * step
  for (let i = 0; i < 12 && hi < max; i++) {
    step = niceStep(step * 1.5)
    lo = Math.floor(lo0 / step) * step
    hi = lo + 4 * step
  }
  return [lo, hi]
}

export interface IsiTooltipProps {
  active?: boolean
  payload?: ReadonlyArray<{ value?: number | null; payload?: Partial<BarisChart> }>
  metrik: Metrik
}

/**
 * Isi tooltip kustom: tanggal lengkap + nilai + satuan (§9.3).
 * Warna memakai token (`bg-surface`, `border-line`, `text-ink`) —
 * tooltip bawaan Recharts memakai putih hardcode yang rusak di
 * tema gelap.
 */
export function IsiTooltip({ active, payload, metrik }: IsiTooltipProps) {
  if (!active || !payload || payload.length === 0) return null

  const baris = payload[0]
  const tanggal = baris.payload?.date
  const nilai = typeof baris.value === 'number' ? baris.value : null

  return (
    <div className="rounded-control border border-line bg-surface px-2 py-1 text-xs text-ink shadow-raised">
      {tanggal && <p className="font-medium">{formatDateID(tanggal)}</p>}
      <p className="tabular-nums">{formatDenganSatuan(nilai, metrik)}</p>
    </div>
  )
}

export interface ProgressChartProps {
  /** Titik SATU exercise, terurut tanggal naik (§7.2) — SUDAH
   *  difilter halaman sesuai rentang aktif (revisi poin 4). */
  points: ProgressPoint[]
  metrik: Metrik
  /** Rentang aktif (revisi poin 4) — panel floating ikon filter. */
  rentang?: Rentang
  /** Terapkan rentang baru; `{}` = tampilkan semua tanggal. */
  onRentang?: (rentang: Rentang) => void
}

export function ProgressChart({
  points,
  metrik,
  rentang = {},
  onRentang,
}: ProgressChartProps) {
  const data: BarisChart[] = points.map((p) => ({
    date: p.date,
    value: nilaiTitik(p, metrik),
  }))
  // Kosong = halaman mengirim titik terfilter yang tidak ada yang
  // jatuh dalam rentang (kartu tetap tampil — lihat ProgressPage).
  const kosongRentang = points.length === 0
  const tanpaBeban = semuaNull(points, metrik)
  const satuTitik = points.length === 1

  return (
    <section
      aria-label={JUDUL_METRIK[metrik]}
      className="rounded-card border border-line bg-surface p-4"
    >
      {/* Judul + satuan + IKON FILTER di ujung kanan (revisi poin 4:
          klik → panel floating Dari/Sampai). */}
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">{JUDUL_METRIK[metrik]}</h2>
        <div className="flex items-center gap-1.5">
          <span className="text-sm text-ink-muted">{SATUAN[metrik]}</span>
          <RentangFilter rentang={rentang} onChange={onRentang ?? (() => {})} />
        </div>
      </div>

      {kosongRentang ? (
        /* Rentang tanpa data (revisi poin 4): kartu + ikon filter
           tetap tampil agar rentang bisa diubah; jangan mengklaim
           "Belum ada data untuk {exercise}" — datanya ada, hanya di
           luar rentang (jujur, §9.1). */
        <div
          data-testid="chart-tanpa-rentang"
          className="flex h-[280px] flex-col items-center justify-center gap-3 px-4 text-center"
        >
          <p className="text-sm text-ink-muted">Tidak ada data pada rentang tanggal ini.</p>
          {onRentang && (
            <Button variant="ghost" size="sm" onClick={() => onRentang({})}>
              Tampilkan semua tanggal
            </Button>
          )}
        </div>
      ) : tanpaBeban ? (
        /* §9.7: jangan menampilkan chart dengan sumbu kosong —
           sampaikan N/A sebagai informasi (§7.1/D19). */
        <p
          data-testid="chart-tanpa-beban"
          className="flex h-[280px] items-center justify-center text-center text-sm text-ink-muted"
        >
          Tidak ada beban eksternal tercatat.
        </p>
      ) : (
        <ResponsiveContainer width="100%" height={TINGGI_CHART}>
          <LineChart data={data} margin={MARGIN}>
            {/* Grid horizontal tipis saja (§9.3). */}
            <CartesianGrid stroke="var(--color-chart-grid)" vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={formatTanggalPendek}
              interval={intervalLabelX(data.length)}
              tick={TICK_STYLE}
              tickLine={false}
              axisLine={{ stroke: 'var(--color-border)' }}
            />
            <YAxis
              domain={domainY(data.map((d) => d.value))}
              // Revisi poin 5: satuan pindah ke LABEL_SUMBU —
              // angka tick polos (konsisten chart Volume Dashboard).
              tickFormatter={(v) => formatNumberID(v)}
              tick={TICK_STYLE}
              tickLine={false}
              axisLine={false}
              width={56}
              label={{
                value: LABEL_SUMBU[metrik],
                angle: -90,
                position: 'insideLeft',
                // Keputusan user 26 Des 2026: teks PAS DI TENGAH
                // sumbu — tanpa ini anchor "start" membuat teks
                // memanjang ke atas dari titik tengah.
                textAnchor: 'middle',
                style: { fontSize: 11, fill: 'var(--color-text-muted)' },
              }}
            />
            <Tooltip
              content={<IsiTooltip metrik={metrik} />}
              cursor={{ stroke: 'var(--color-border)' }}
            />
            <Line
              dataKey="value"
              connectNulls={false}
              stroke="var(--color-primary)"
              strokeWidth={2}
              dot={{ r: 3, fill: 'var(--color-primary)', strokeWidth: 0 }}
              activeDot={{ r: 5 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      )}

      {satuTitik && (
        <p className="mt-2 text-sm text-ink-muted">
          Butuh minimal 2 sesi untuk melihat tren.
        </p>
      )}

      {/* Ringkasan hanya bila ada tampilan — rentang kosong tidak
          boleh menampilkan "Terakhir —" seolah itu data (revisi poin 4). */}
      {!kosongRentang && (
        <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-line pt-3">
          <div>
            <dt className="text-xs text-ink-muted">Terakhir</dt>
            <dd className="text-lg font-semibold tabular-nums text-ink">
              {formatDenganSatuan(terakhir(points, metrik), metrik)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Terbaik</dt>
            <dd className="text-lg font-semibold tabular-nums text-ink">
              {formatDenganSatuan(terbaik(points, metrik), metrik)}
            </dd>
          </div>
        </dl>
      )}
    </section>
  )
}

export default ProgressChart
