// ============================================================
// EVOLTRA — grafik Dashboard (revisi user 24 Des 2026: "sebelum
// Workout terakhir berikan grafik"; putaran 2 — keputusan user:
// Aktivitas = HEATMAP, Volume = LINE CHART 2 seri;
// UI_UX_SPEC §6.2 disesuaikan — prinsip lama melarang chart di
// Dashboard sudah dicabut)
//
// DUA kartu grafik (mengikuti periode aktif 7/30/Semua):
// 1. **Aktivitas** — HEATMAP gaya GitHub (bukan bar): sel per hari,
//    nada `--color-primary` bertingkat (opacity 10/40/100 → 0 / 1 /
//    2+ workout). Strip 1 baris untuk rentang pendek (≤ 42 titik),
//    grid 7 baris (kolom = minggu) untuk rentang panjang harian,
//    strip khusus untuk bucket mingguan `'all'` (lihat
//    `chart-data.ts`). Tiap sel punya `aria-label` tanggal + jumlah.
// 2. **Volume per hari** — LINE CHART 2 seri per tanggal (dua
//    workout sehari digabung — keputusan user): weight training
//    (`--color-chart-wt`) vs calisthenics (`--color-chart-cal`).
//    `connectNulls={false}` → hari tanpa workout jadi GAP (§9.1 #4,
//    konsisten Progress). Sesi TANPA external load → penanda lingkaran
//    berongga pada garis dasar + legenda "Tanpa beban" — BUKAN 0 kg
//    (§7.1; keputusan user: kalistenik murni tidak memalsukan angka).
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
//   bundle awal tetap tanpa recharts (keputusan T3-07). Heatmap
//   sendiri murni HTML — tidak butuh Recharts.
// - Tinggi tetap: aktivitas 112 px, volume 180 px (compact, mobile).
// ============================================================

import { useState } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatNumberID } from '@/lib/calculations'
import { formatDateID, formatTanggalPendek } from '@/lib/date'
import {
  gridAktivitas,
  titikActivity,
  titikVolume,
  type TitikActivity,
  type TitikVolume,
} from '../chart-data'
import type { SessionSummary } from '@/types/domain'

/** Tinggi kartu Aktivitas (px). */
export const TINGGI_ACTIVITY = 112
/** Tinggi kartu Volume per hari (px). */
export const TINGGI_VOLUME = 180

const MARGIN = { top: 8, right: 8, bottom: 0, left: 0 }
const TICK_STYLE = { fontSize: 12, fill: 'var(--color-text-muted)' }

/** Maks label X agar tidak menumpuk (pola `intervalLabelX` Progress). */
const MAKS_LABEL_X = 8

/** Di atas jumlah ini, titik garis (dot) disembunyikan — hanya garis. */
const MAKS_DOT = 40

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
// Heatmap Aktivitas (murni HTML — tanpa Recharts)
// ------------------------------------------------------------

/** Nada sel: 0 = 10%, 1 = 40%, 2+ = 100% opasitas `--color-primary`. */
const OPACITY_LEVEL = ['opacity-10', 'opacity-40', 'opacity-100'] as const

/** Level nada dari jumlah workout (dipotong di 2 → label legenda "2+"). */
function levelNada(jumlah: number): 0 | 1 | 2 {
  if (jumlah <= 0) return 0
  return jumlah === 1 ? 1 : 2
}

/** Label tanggal di bawah heatmap: awal, tengah, akhir (dedupe) —
 *  generik untuk semua pola (strip 3-3-1 / 6-per-baris / grid 7). */
function labelBawah(titik: TitikActivity[]): string[] {
  if (titik.length === 0) return []
  const indeks = [0, Math.floor((titik.length - 1) / 2), titik.length - 1]
  return [...new Set(indeks)].map((i) => formatTanggalPendek(titik[i].tanggal))
}

/** Tinggi baris per pola heatmap (sentuhan akhir 24 Des 2026). */
function tinggiBaris(grid: { mode: string; kolom: number }): string {
  if (grid.mode === 'strip') return 'h-6'
  if (grid.kolom >= 7) return 'h-3' // grid 7 baris gaya GitHub
  if (grid.kolom >= 6) return 'h-9' // 30 hari → 6/baris
  return 'h-14' // 7 hari → pola 3-3-1, sel besar
}

// ------------------------------------------------------------
// Tooltip
// ------------------------------------------------------------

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
      {/* Sentuhan akhir 24 Des 2026: kategori TETAP tampil walau
          hari itu juga punya sesi tanpa load — "Tanpa beban" hanya
          baris TAMBAHAN, bukan pengganti. */}
      {baris.wt !== null && (
        <p className="tabular-nums">Weight training: {formatNumberID(baris.wt)} kg</p>
      )}
      {baris.cal !== null && (
        <p className="tabular-nums">Calisthenics: {formatNumberID(baris.cal)} kg</p>
      )}
      {baris.tanpaBeban && (
        <p className="text-ink-muted">Tanpa beban eksternal</p>
      )}
    </div>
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
  const grid = gridAktivitas(aktivitas)
  const volume = titikVolume(items)
  const adaWorkout = items.length > 0
  const adaBeban = items.some((s) => s.volume !== null)
  const adaTanpaBeban = items.some((s) => s.volume === null)

  // Sentuhan akhir 24 Des 2026: tooltip saat sel DITEKAN (mobile —
  // hover tidak ada). Derivasi → otomatis reset saat periode ganti
  // (tanggal lama tak ada lagi di deret).
  const [selTekan, setSelTekan] = useState<TitikActivity | null>(null)
  const selAktif =
    selTekan && aktivitas.titik.some((t) => t.tanggal === selTekan.tanggal)
      ? selTekan
      : null

  // Dot seri hanya bila titik sedikit; penanda SELALU tampil.
  const dotSerif = volume.length <= MAKS_DOT

  // Tanggal dengan sesi tanpa load → lingkaran berongga di garis
  // dasar. ReferenceDot (bukan dot seri) karena ReactElement `dot`
  // di-clone Recharts untuk SETIAP titik — termasuk yang null.
  const tanggalTanpaBeban = volume.filter((t) => t.tanpaBeban).map((t) => t.date)

  // Sentuhan akhir 24 Des 2026: dua chart satu baris di desktop
  // (≥ md), tetap bertumpuk di mobile. Kartu stretch → tinggi
  // seragam sejajar.
  return (
    <div className="mt-4 grid gap-3 md:grid-cols-2" data-testid="grafik-dashboard">
      {/* 1. Aktivitas — heatmap: nada = jumlah workout per hari. */}
      <section
        aria-label="Aktivitas"
        className="relative rounded-card border border-line bg-surface p-4"
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Aktivitas</h2>
          <span className="text-xs text-ink-muted">
            {aktivitas.satuan === 'minggu' ? 'Workout per minggu' : 'Workout per hari'}
          </span>
        </div>
        {adaWorkout ? (
          /* pb-7 → ruang legend absolute di pojok kiri bawah kartu
             (sentuhan akhir 24 Des 2026: legend tidak ikut tinggi
             heatmap). */
          <div data-testid="heatmap-aktivitas" className="space-y-2 pb-7">
            <div
              role="grid"
              aria-label={`Heatmap ${
                aktivitas.satuan === 'minggu' ? 'mingguan' : 'harian'
              } — nada menunjukkan jumlah workout`}
              className="grid gap-[2px]"
            >
              {grid.baris.map((baris, ri) => (
                <div
                  key={ri}
                  role="row"
                  className={`grid gap-[2px] ${tinggiBaris(grid)}`}
                  style={{ gridTemplateColumns: `repeat(${Math.max(baris.length, 1)}, minmax(0, 1fr))` }}
                >
                  {baris.map((sel, ci) =>
                    sel ? (
                      <div
                        key={ci}
                        role="gridcell"
                        aria-label={`${formatDateID(sel.tanggal)}: ${sel.jumlah} workout`}
                        aria-selected={selAktif?.tanggal === sel.tanggal}
                        title={`${formatDateID(sel.tanggal)} — ${sel.jumlah} workout`}
                        data-level={levelNada(sel.jumlah)}
                        tabIndex={0}
                        onClick={() =>
                          setSelTekan(
                            selAktif?.tanggal === sel.tanggal ? null : sel,
                          )
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            setSelTekan(
                              selAktif?.tanggal === sel.tanggal ? null : sel,
                            )
                          }
                        }}
                        className={`cursor-pointer rounded-[2px] bg-[var(--color-primary)] ${
                          OPACITY_LEVEL[levelNada(sel.jumlah)]
                        } ${
                          selAktif?.tanggal === sel.tanggal
                            ? 'ring-2 ring-[var(--color-text)]'
                            : ''
                        }`}
                      />
                    ) : (
                      <div key={ci} role="gridcell" aria-hidden="true" />
                    ),
                  )}
                </div>
              ))}
            </div>

            {/* Label tanggal subset (awal–tengah–akhir). */}
            <div className="flex justify-between text-[10px] tabular-nums text-ink-muted">
              {labelBawah(aktivitas.titik).map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>

            {/* Tooltip saat ditekan (mobile) — ujung kanan sejajar
                legend 0·1·2+ di kiri (sentuhan akhir 24 Des 2026);
                role status agar screen reader ikut mengumumkan (§2.3). */}
            {selAktif && (
              <p
                role="status"
                data-testid="tooltip-heatmap"
                className="absolute bottom-3 right-4 rounded-control border border-line bg-surface px-2 py-1 text-xs tabular-nums text-ink shadow-raised"
              >
                {formatDateID(selAktif.tanggal)} · {selAktif.jumlah} workout
              </p>
            )}

            {/* Skala nada — MENEMPEL pojok kiri bawah kartu (absolute,
                tidak ikut tinggi heatmap — sentuhan akhir 24 Des 2026).
                Warna bukan satu-satunya pembeda: setiap sel punya
                aria-label jumlah workout (§2.3 aturan). */}
            <ul
              className="absolute bottom-3 left-4 flex items-center gap-3 text-[10px] text-ink-muted"
              aria-label="Skala jumlah workout per titik"
            >
              {[0, 1, 2].map((lvl) => (
                <li key={lvl} className="flex items-center gap-1">
                  <span
                    aria-hidden="true"
                    className={`h-2.5 w-2.5 rounded-[2px] bg-[var(--color-primary)] ${
                      OPACITY_LEVEL[lvl as 0 | 1 | 2]
                    }`}
                  />
                  {lvl === 2 ? '2+' : lvl}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <Catatan tinggi={TINGGI_ACTIVITY}>
            Belum ada workout pada periode ini.
          </Catatan>
        )}
      </section>

      {/* 2. Volume per hari — line 2 seri; sesi tanpa load →
          penanda berongga di garis dasar. */}
      <section
        aria-label="Volume per hari"
        className="rounded-card border border-line bg-surface p-4"
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Volume per hari</h2>
        </div>

        {/* Legenda seri (token warna — §9.7). */}
        <ul className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-0.5 w-4 rounded-full bg-[var(--color-chart-wt)]"
            />
            Weight training
          </li>
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-0.5 w-4 rounded-full bg-[var(--color-chart-cal)]"
            />
            Calisthenics
          </li>
          {adaTanpaBeban && adaBeban && (
            <li className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full border border-[var(--color-text-muted)] bg-surface"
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
             sumbu kosong / garis nol (keputusan user poin 1). */
          <Catatan tinggi={TINGGI_VOLUME}>
            Tidak ada beban eksternal tercatat.
          </Catatan>
        ) : (
          <ResponsiveContainer width="100%" height={TINGGI_VOLUME}>
            <LineChart data={volume} margin={MARGIN}>
              <CartesianGrid stroke="var(--color-chart-grid)" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={formatTanggalPendek}
                interval={intervalX(volume.length)}
                tick={TICK_STYLE}
                tickLine={false}
                axisLine={{ stroke: 'var(--color-border)' }}
              />
              {/* Sumbu Y berlabel satuan → angka tick polos (kg di
                  label, bukan di tiap nilai — konsisten poin 5);
                  domain dari 0 agar penanda "tanpa beban" berada di
                  garis dasar yang sama. */}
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
                  // Keputusan user 26 Des 2026 — seragam dengan label
                  // sumbu Y Progress: teks PAS DI TENGAH sumbu (tanpa
                  // ini anchor "start" membuat teks memanjang ke atas).
                  textAnchor: 'middle',
                  style: { fontSize: 11, fill: 'var(--color-text-muted)' },
                }}
              />
              <Tooltip
                content={<TooltipVolume />}
                cursor={{ stroke: 'var(--color-border)' }}
              />
              {/* Hari tanpa workout → null → gap (connectNulls
                  false, §9.1 #4 — konsisten Progress). */}
              <Line
                dataKey="wt"
                stroke="var(--color-chart-wt)"
                strokeWidth={2}
                dot={dotSerif ? { r: 2.5, fill: 'var(--color-chart-wt)' } : false}
                connectNulls={false}
                isAnimationActive={false}
              />
              <Line
                dataKey="cal"
                stroke="var(--color-chart-cal)"
                strokeWidth={2}
                dot={dotSerif ? { r: 2.5, fill: 'var(--color-chart-cal)' } : false}
                connectNulls={false}
                isAnimationActive={false}
              />
              {/* Penanda "tanpa beban": lingkaran berongga di garis
                  dasar per tanggal tanpa load — ReferenceDot, bukan
                  dot seri (ReactElement dot dirender utk semua titik
                  termasuk null). Stroke seri tidak perlu `none`. */}
              {tanggalTanpaBeban.map((tgl) => (
                <ReferenceDot
                  key={tgl}
                  x={tgl}
                  y={0}
                  r={2.5}
                  shape={
                    <circle
                      data-testid="penanda-tanpa-beban"
                      fill="var(--color-surface)"
                      stroke="var(--color-text-muted)"
                      strokeWidth={1.5}
                    />
                  }
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </section>
    </div>
  )
}

export default DashboardCharts
