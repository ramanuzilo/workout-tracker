// ============================================================
// EVOLTRA — grafik Dashboard (revisi user 24 Des 2026: "sebelum
// Workout terakhir berikan grafik"; UI_UX_SPEC §6.2 disesuaikan —
// sebelumnya prinsip lama melarang chart di Dashboard)
//
// DUA kartu grafik (mengikuti periode aktif 7/30/Semua):
// 1. **Aktivitas** — jumlah workout per hari (0 = hari tanpa
//    workout, celah terbaca). Rentang `'all'` panjang → mingguan
//    (lihat `chart-data.ts`).
// 2. **Volume per workout** — batang bertumpuk per kategori:
//    weight training (`--color-chart-wt`) vs calisthenics
//    (`--color-chart-cal`, = beban tambahan). Sesi TANPA external
//    load → penanda lingkaran berongga pada garis dasar + legenda
//    "Tanpa beban" — BUKAN batang 0 kg (§7.1; keputusan user:
//    kalistenik murni tidak memalsukan angka).
//
// Aturan yang dipegang:
// - Area grafik SELALU tampil bila halaman menampilkan data
//   (keputusan user): periode kosong → catatan di dalam kartu.
// - Warna memakai token CSS (§9.7 — tanpa warna hardcode); unit
//   ada di label sumbu Y ("Volume (kg)") sehingga angka tick polos
//   (konsisten revisi sumbu Progress, poin 5).
// - `isAnimationActive={false}` → test deterministik + hormati
//   `prefers-reduced-motion` (§9.5).
// - Tooltip kustom token tema (bukan gaya bawaan Recharts putih).
// - Recharts hanya di-chunk ini (di-`React.lazy` DashboardPage) —
//   bundle awal tetap tanpa recharts (keputusan T3-07).
// - Tinggi tetap: activity 112 px, volume 180 px (compact, mobile).
// ============================================================

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatNumberID } from '@/lib/calculations'
import { formatDateID, formatTanggalPendek } from '@/lib/date'
import {
  titikActivity,
  titikVolume,
  type TitikVolume,
} from '../chart-data'
import type { SessionSummary } from '@/types/domain'

/** Tinggi kartu Aktivitas (px). */
export const TINGGI_ACTIVITY = 112
/** Tinggi kartu Volume per workout (px). */
export const TINGGI_VOLUME = 180

const MARGIN = { top: 8, right: 8, bottom: 0, left: 0 }
const TICK_STYLE = { fontSize: 12, fill: 'var(--color-text-muted)' }

/** Maks label X agar tidak menumpuk (pola `intervalLabelX` Progress). */
const MAKS_LABEL_X = 8

/** Interval label X Recharts: tampilkan ≤ ~8 label (skip sisanya). */
function intervalX(jumlahTitik: number): number {
  if (jumlahTitik <= MAKS_LABEL_X) return 0
  return Math.ceil(jumlahTitik / MAKS_LABEL_X) - 1
}

/** Catatan kosong di dalam kartu (area selalu tampil, keputusan user). */
function Catatan({ tinggi, children }: { tinggi: number; children: string }) {
  return (
    <p
      data-testid="catatan-kosong"
      className="flex items-center justify-center text-center text-sm text-ink-muted"
      style={{ height: tinggi }}
    >
      {children}
    </p>
  )
}

// ------------------------------------------------------------
// Tooltip
// ------------------------------------------------------------

interface BarisActivity {
  tanggal: string
  jumlah: number
}

export function TooltipActivity({
  active,
  payload,
}: {
  active?: boolean
  payload?: ReadonlyArray<{ payload?: BarisActivity }>
}) {
  if (!active || !payload || payload.length === 0) return null
  const baris = payload[0]?.payload
  if (!baris) return null
  return (
    <div className="rounded-control border border-line bg-surface px-2 py-1 text-xs text-ink shadow-raised">
      <p className="font-medium">{formatDateID(baris.tanggal)}</p>
      <p className="tabular-nums">
        {baris.jumlah > 0 ? `${baris.jumlah} workout` : 'Tidak ada workout'}
      </p>
    </div>
  )
}

export function TooltipVolume({
  active,
  payload,
}: {
  active?: boolean
  payload?: ReadonlyArray<{ payload?: TitikVolume }>
}) {
  if (!active || !payload || payload.length === 0) return null
  const baris = payload[0]?.payload
  if (!baris) return null
  return (
    <div className="rounded-control border border-line bg-surface px-2 py-1 text-xs text-ink shadow-raised">
      <p className="font-medium">{formatDateID(baris.date)}</p>
      {baris.tanpaBeban ? (
        <p className="text-ink-muted">Tanpa beban eksternal</p>
      ) : (
        <>
          {baris.wt !== null && (
            <p className="tabular-nums">
              Weight training: {formatNumberID(baris.wt)} kg
            </p>
          )}
          {baris.cal !== null && (
            <p className="tabular-nums">Calisthenics: {formatNumberID(baris.cal)} kg</p>
          )}
        </>
      )}
    </div>
  )
}

// ------------------------------------------------------------
// Penanda "tanpa beban" — lingkaran berongga di garis dasar
// ------------------------------------------------------------

/** Bentuk kustom segmen `penanda` (value 0) → lingkaran, bukan batang. */
function PenandaBeban(props: {
  x?: number
  y?: number
  width?: number
  /** Baris data — Recharts memanggil shape untuk SEMUA baris stack (null stack → 0), jadi guard di sini. */
  payload?: { tanpaBeban?: boolean }
}) {
  const { x = 0, y = 0, width = 0, payload } = props
  // Hanya sesi TANPA beban yang mendapat penanda; baris ber-beban
  // tidak boleh ikut melingkar di puncak stack-nya (§7.1).
  if (payload?.tanpaBeban !== true) return null
  return (
    <circle
      data-testid="penanda-tanpa-beban"
      cx={x + width / 2}
      cy={y}
      r={4}
      fill="var(--color-surface)"
      stroke="var(--color-text-muted)"
      strokeWidth={2}
    />
  )
}

// ------------------------------------------------------------
// Kartu
// ------------------------------------------------------------

export interface DashboardChartsProps {
  /** Seluruh sesi dalam periode aktif (dari `useDashboard`). */
  items: SessionSummary[]
  /** Rentang periode aktif; `null` untuk `'all'`. */
  rentang: { from: string; to: string } | null
}

export function DashboardCharts({ items, rentang }: DashboardChartsProps) {
  const aktivitas = titikActivity(items, rentang)
  const volume = titikVolume(items)
  const adaWorkout = items.length > 0
  const adaBeban = items.some((s) => s.volume !== null)
  const adaTanpaBeban = items.some((s) => s.volume === null)

  const barisVolume = volume.map((t) => ({
    ...t,
    // Segmen penanda: 0 (tampil di garis dasar) bila tanpa beban;
    // null → Recharts tidak merender segmen.
    penanda: t.tanpaBeban ? 0 : null,
  }))

  return (
    <div className="mt-4 space-y-3" data-testid="grafik-dashboard">
      {/* 1. Aktivitas — ada/tidaknya workout per hari. */}
      <section
        aria-label="Aktivitas"
        className="rounded-card border border-line bg-surface p-4"
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Aktivitas</h2>
          <span className="text-xs text-ink-muted">Workout per hari</span>
        </div>
        {adaWorkout ? (
          <ResponsiveContainer width="100%" height={TINGGI_ACTIVITY}>
            <BarChart data={aktivitas} margin={MARGIN}>
              <CartesianGrid stroke="var(--color-chart-grid)" vertical={false} />
              <XAxis
                dataKey="tanggal"
                tickFormatter={formatTanggalPendek}
                interval={intervalX(aktivitas.length)}
                tick={TICK_STYLE}
                tickLine={false}
                axisLine={{ stroke: 'var(--color-border)' }}
              />
              {/* Skala dari 0: batang = jumlah workout hari itu. */}
              <YAxis hide domain={[0, 'auto']} />
              <Tooltip
                content={<TooltipActivity />}
                cursor={{ stroke: 'var(--color-border)' }}
              />
              <Bar
                dataKey="jumlah"
                fill="var(--color-primary)"
                radius={[2, 2, 0, 0]}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <Catatan tinggi={TINGGI_ACTIVITY}>
            Belum ada workout pada periode ini.
          </Catatan>
        )}
      </section>

      {/* 2. Volume per workout — batang terpisah weight training vs
          calisthenics; sesi tanpa load → penanda berongga. */}
      <section
        aria-label="Volume per workout"
        className="rounded-card border border-line bg-surface p-4"
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Volume per workout</h2>
        </div>

        {/* Legenda seri (token warna — §9.7). */}
        <ul className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-[2px] bg-[var(--color-chart-wt)]"
            />
            Weight training
          </li>
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-[2px] bg-[var(--color-chart-cal)]"
            />
            Calisthenics
          </li>
          {adaTanpaBeban && adaBeban && (
            <li className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full border-2 border-[var(--color-text-muted)] bg-surface"
              />
              Tanpa beban
            </li>
          )}
        </ul>

        {!adaWorkout ? (
          <Catatan tinggi={TINGGI_VOLUME}>
            Belum ada workout pada periode ini.
          </Catatan>
        ) : !adaBeban ? (
          /* N/A ≠ 0 (§7.1): sampaikan sebagai informasi, jangan
             sumbu kosong / batang nol (keputusan user poin 1). */
          <Catatan tinggi={TINGGI_VOLUME}>
            Tidak ada beban eksternal tercatat.
          </Catatan>
        ) : (
          <ResponsiveContainer width="100%" height={TINGGI_VOLUME}>
            <BarChart data={barisVolume} margin={MARGIN}>
              <CartesianGrid stroke="var(--color-chart-grid)" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={formatTanggalPendek}
                interval={intervalX(barisVolume.length)}
                tick={TICK_STYLE}
                tickLine={false}
                axisLine={{ stroke: 'var(--color-border)' }}
              />
              {/* Sumbu Y berlabel satuan → angka tick polos (kg di
                  label, bukan di tiap nilai — konsisten poin 5). */}
              <YAxis
                domain={[0, 'auto']}
                tickFormatter={(v) => formatNumberID(Number(v))}
                tick={TICK_STYLE}
                tickLine={false}
                axisLine={false}
                width={56}
                label={{
                  value: 'Volume (kg)',
                  angle: -90,
                  position: 'insideLeft',
                  style: { fontSize: 11, fill: 'var(--color-text-muted)' },
                }}
              />
              <Tooltip
                content={<TooltipVolume />}
                cursor={{ stroke: 'var(--color-border)' }}
              />
              <Bar
                dataKey="wt"
                stackId="v"
                fill="var(--color-chart-wt)"
                isAnimationActive={false}
              />
              <Bar
                dataKey="cal"
                stackId="v"
                fill="var(--color-chart-cal)"
                isAnimationActive={false}
              />
              <Bar
                dataKey="penanda"
                stackId="v"
                shape={PenandaBeban}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </section>
    </div>
  )
}

export default DashboardCharts
