// ============================================================
// EVOLTRA — uji DashboardCharts (revisi user 24 Des 2026: heatmap
// Aktivitas + line Volume per hari; UI_UX_SPEC §6.2, TECH_SPEC
// §9.7 token warna, §7.1 N/A ≠ 0)
//
// Chart Recharts diuji lewat jsdom dengan shim ukuran
// (`src/test/chart-jsdom.ts`) — tanpa itu `ResponsiveContainer`
// tidak merender SVG sama sekali. Heatmap sendiri murni HTML.
//
// Yang diunci tes ini:
// - heatmap: grid/strip, `aria-label` per sel, level nada (opasitas
//   `--color-primary`), label tanggal, skala 0/1/2+
// - line: stroke token `--color-chart-wt`/`--color-chart-cal`,
//   `connectNulls={false}` → gap hari tanpa workout, penanda
//   lingkaran BERONGGA untuk sesi tanpa load (bukan 0)
// - area SELALU tampil: periode kosong / N/A → catatan (keputusan
//   user), bukan menghilang
// - tooltip kustom token tema (§9.3/§9.7)
// ============================================================

import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SessionSummary } from '@/types/domain'
import { bongkarUkuranChart, pasangUkuranChart } from '@/test/chart-jsdom'
import {
  DashboardCharts,
  TINGGI_ACTIVITY,
  TINGGI_VOLUME,
  TooltipVolume,
} from './DashboardCharts'

function sesi(
  id: string,
  workoutDate: string,
  over: Partial<SessionSummary> = {},
): SessionSummary {
  const gabung = {
    exerciseCount: 1,
    setCount: 2,
    volume: 500 as number | null,
    ...over,
  }
  return {
    id,
    name: `Workout ${id}`,
    workoutDate,
    ...gabung,
    volumeWeightTraining:
      'volumeWeightTraining' in over ? over.volumeWeightTraining ?? null : gabung.volume,
    volumeCalisthenics:
      'volumeCalisthenics' in over ? over.volumeCalisthenics ?? null : null,
  }
}

const RENTANG = { from: '2026-12-12', to: '2026-12-18' }

/**
 * Campuran untuk line: 12 Des ber-beban (wt), 13 Des 2 sesi (level
 * heatmap 2+), 15 Des tanpa load (penanda), 18 Des campuran wt+cal.
 */
const CAMPURAN: SessionSummary[] = [
  sesi('a', '2026-12-12', {
    volume: 400,
    volumeWeightTraining: 400,
    volumeCalisthenics: null,
  }),
  sesi('b1', '2026-12-13', {
    volume: 300,
    volumeWeightTraining: 300,
    volumeCalisthenics: null,
  }),
  sesi('b2', '2026-12-13', {
    volume: 200,
    volumeWeightTraining: 200,
    volumeCalisthenics: null,
  }),
  sesi('bw', '2026-12-15', {
    volume: null,
    volumeWeightTraining: null,
    volumeCalisthenics: null,
  }),
  sesi('c', '2026-12-18', {
    volume: 700,
    volumeWeightTraining: 600,
    volumeCalisthenics: 100,
  }),
]

beforeEach(() => {
  pasangUkuranChart()
})

afterEach(() => {
  bongkarUkuranChart()
})

describe('DashboardCharts — dua kartu grafik (revisi 24 Des 2026)', () => {
  it('merender region "Aktivitas" + "Volume per hari"', () => {
    render(<DashboardCharts items={CAMPURAN} rentang={RENTANG} />)

    expect(screen.getByRole('region', { name: 'Aktivitas' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Volume per hari' })).toBeTruthy()
    // Hanya volume yang memakai Recharts — heatmap murni HTML.
    expect(document.querySelectorAll('svg.recharts-surface')).toHaveLength(1)
  })

  it('subtitle menyebut satuan: "Workout per hari"', () => {
    render(<DashboardCharts items={CAMPURAN} rentang={RENTANG} />)
    expect(screen.getByText('Workout per hari')).toBeTruthy()
  })

  it('desktop: dua chart dalam satu baris (md:grid-cols-2) — sentuhan akhir 24 Des', () => {
    render(<DashboardCharts items={CAMPURAN} rentang={RENTANG} />)
    const wadah = screen.getByTestId('grafik-dashboard')
    expect(wadah.className).toContain('grid')
    expect(wadah.className).toContain('md:grid-cols-2')
  })
})

describe('Heatmap Aktivitas — sel, aria-label, nada (keputusan user)', () => {
  it('gridcell per hari dengan aria-label tanggal + jumlah workout', () => {
    render(<DashboardCharts items={CAMPURAN} rentang={RENTANG} />)

    const grid = screen.getByRole('grid', { name: /Heatmap harian/ })
    const sel = within(grid).getAllByRole('gridcell').filter((c) => !c.hasAttribute('aria-hidden'))
    expect(sel).toHaveLength(7) // rentang 12–18 Des
    expect(sel[0].getAttribute('aria-label')).toBe('12 Des 2026: 1 workout')
    expect(sel[2].getAttribute('aria-label')).toBe('14 Des 2026: 0 workout')
    expect(sel[6].getAttribute('aria-label')).toBe('18 Des 2026: 1 workout')
  })

  it('level nada: 0/1/2+ workout → opasitas bertingkat (token --color-primary)', () => {
    render(<DashboardCharts items={CAMPURAN} rentang={RENTANG} />)

    const sel12 = screen.getByRole('gridcell', { name: '12 Des 2026: 1 workout' })
    const sel13 = screen.getByRole('gridcell', { name: '13 Des 2026: 2 workout' })
    const sel14 = screen.getByRole('gridcell', { name: '14 Des 2026: 0 workout' })

    expect(sel12.getAttribute('data-level')).toBe('1')
    expect(sel12.className).toContain('opacity-40')
    expect(sel13.getAttribute('data-level')).toBe('2')
    expect(sel13.className).toContain('opacity-100')
    expect(sel14.getAttribute('data-level')).toBe('0')
    expect(sel14.className).toContain('opacity-10')

    // Semua sel memakai token primary — tanpa warna hardcode.
    ;[sel12, sel13, sel14].forEach((s) => expect(s.className).toContain('bg-[var(--color-primary)]'))
  })

  it('periode 7 hari → grid 3 baris pola 3-3-1, tinggi baris h-14 (sentuhan akhir)', () => {
    render(<DashboardCharts items={CAMPURAN} rentang={RENTANG} />)
    const grid = screen.getByRole('grid')
    const baris = within(grid).getAllByRole('row')
    expect(baris).toHaveLength(3)
    // Pola 3-3-1: baris 3 hanya 1 sel data + 2 aria-hidden.
    const data = (r: HTMLElement) =>
      within(r).getAllByRole('gridcell', { hidden: true }).filter((c) => !c.hasAttribute('aria-hidden'))
    expect(data(baris[0])).toHaveLength(3)
    expect(data(baris[1])).toHaveLength(3)
    expect(data(baris[2])).toHaveLength(1)
    baris.forEach((r) => expect(r.className).toContain('h-14'))
  })

  it('tooltip muncul saat sel DITEKAN (mobile); tekan lagi untuk tutup', () => {
    render(<DashboardCharts items={CAMPURAN} rentang={RENTANG} />)
    expect(screen.queryByTestId('tooltip-heatmap')).toBeNull()

    const sel = screen.getByRole('gridcell', { name: '13 Des 2026: 2 workout' })
    fireEvent.click(sel)
    const tooltip = screen.getByTestId('tooltip-heatmap')
    expect(tooltip.textContent).toContain('13 Des 2026')
    expect(tooltip.textContent).toContain('2 workout')
    expect(tooltip.getAttribute('role')).toBe('status')
    // Ujung kanan bawah kartu, sejajar legend 0·1·2+ di kiri.
    expect(tooltip.className).toContain('absolute')
    expect(tooltip.className).toContain('right-4')
    expect(tooltip.className).toContain('bottom-3')
    expect(sel.getAttribute('aria-selected')).toBe('true')

    // Tekan sel yang sama → tutup.
    fireEvent.click(sel)
    expect(screen.queryByTestId('tooltip-heatmap')).toBeNull()
  })

  it('legend nada menempel pojok kiri bawah kartu (absolute — tidak ikut tinggi heatmap)', () => {
    render(<DashboardCharts items={CAMPURAN} rentang={RENTANG} />)
    const skala = screen.getByRole('list', { name: 'Skala jumlah workout per titik' })
    expect(skala.className).toContain('absolute')
    expect(skala.className).toContain('bottom-3')
    expect(skala.className).toContain('left-4')
    // Kartu heatmap jadi positioned ancestor untuk legend.
    expect(
      screen.getByRole('region', { name: 'Aktivitas' }).className,
    ).toContain('relative')
  })

  it('mode grid (harian >42 titik): 7 baris + sel di luar rentang aria-hidden', () => {
    // 60 hari rentang → 60 titik harian → grid 7 baris.
    const items = [sesi('x', '2026-11-20')]
    render(
      <DashboardCharts
        items={items}
        rentang={{ from: '2026-11-01', to: '2026-12-30' }}
      />,
    )

    const grid = screen.getByRole('grid')
    const baris = within(grid).getAllByRole('row')
    expect(baris).toHaveLength(7)
    // 60 titik → 9 kolom; baris 0 penuh (9); baris 4 → 8 data + 1
    // kosong (i%7=4: titik 4..53 = 8, kolom ke-9 kosong).
    // `{ hidden: true }` — sel aria-hidden dikeluarkan default TL.
    const semua = (r: HTMLElement) =>
      within(r).getAllByRole('gridcell', { hidden: true })
    const data = (r: HTMLElement) =>
      semua(r).filter((c) => !c.hasAttribute('aria-hidden'))
    const kosong = (r: HTMLElement) =>
      semua(r).filter((c) => c.hasAttribute('aria-hidden'))
    expect(data(baris[0])).toHaveLength(9)
    expect(data(baris[4])).toHaveLength(8)
    expect(kosong(baris[4])).toHaveLength(1)
  })

  it('skala nada tampil: 0, 1, 2+', () => {
    render(<DashboardCharts items={CAMPURAN} rentang={RENTANG} />)
    const skala = screen.getByRole('list', { name: 'Skala jumlah workout per titik' })
    expect(skala.textContent).toContain('0')
    expect(skala.textContent).toContain('1')
    expect(skala.textContent).toContain('2+')
  })
})

describe('Line Volume per hari — token, gap, penanda (§7.1, §9.7)', () => {
  it('dua seri garis memakai token kategori (bukan hardcode)', () => {
    const { container } = render(<DashboardCharts items={CAMPURAN} rentang={RENTANG} />)

    const garis = container.querySelectorAll('path.recharts-line-curve')
    const strokes = Array.from(garis).map((p) => p.getAttribute('stroke'))
    expect(strokes).toContain('var(--color-chart-wt)')
    expect(strokes).toContain('var(--color-chart-cal)')
    strokes.forEach((s) => expect(s).not.toMatch(/^(#|rgb)/))
  })

  it('connectNulls={false}: 12→13→[15 gap]→18 Des jadi segmen terpisah (§9.1 #4)', () => {
    const { container } = render(<DashboardCharts items={CAMPURAN} rentang={RENTANG} />)

    const garisWt = Array.from(container.querySelectorAll('path.recharts-line-curve')).find(
      (p) => p.getAttribute('stroke') === 'var(--color-chart-wt)',
    )
    expect(garisWt).toBeTruthy()
    // 15 Des null → path pecah: minimal 2 subpath "M…".
    const subpath = ((garisWt?.getAttribute('d') ?? '').match(/M/g) ?? []).length
    expect(subpath).toBeGreaterThanOrEqual(2)
  })

  it('sesi tanpa load → SATU lingkaran berongga di garis dasar, bukan garis nol', () => {
    const { container } = render(<DashboardCharts items={CAMPURAN} rentang={RENTANG} />)

    const penanda = container.querySelectorAll('[data-testid="penanda-tanpa-beban"]')
    expect(penanda).toHaveLength(1) // hanya 15 Des
    expect(penanda[0].tagName.toLowerCase()).toBe('circle')
    // Ukuran sama dengan dot seri (r 2.5) — hanya outline (sentuhan
    // akhir 24 Des 2026), bukan lingkaran besar.
    expect(penanda[0].getAttribute('r')).toBe('2.5')
    // Hanya 2 seri garis (wt + cal) — tidak ada garis "0 kg".
    expect(container.querySelectorAll('path.recharts-line-curve')).toHaveLength(2)
  })

  it('label sumbu Y "Volume (kg)" — angka tick polos tanpa kg + pas di tengah', () => {
    const { container } = render(<DashboardCharts items={CAMPURAN} rentang={RENTANG} />)

    // Recharts v3 memberi kelas `recharts-label` pada label sumbu.
    const label = container.querySelector(
      'section[aria-label="Volume per hari"] text.recharts-label',
    )
    expect(label?.textContent).toBe('Volume (kg)')
    // Seragam dengan label sumbu Y Progress (keputusan user): teks
    // PAS DI TENGAH sumbu — anchor middle, bukan memanjang ke atas.
    expect(label?.getAttribute('text-anchor')).toBe('middle')

    const ticks = Array.from(
      container.querySelectorAll(
        'section[aria-label="Volume per hari"] .recharts-yAxis-tick-labels .recharts-cartesian-axis-tick-value',
      ),
    )
    const tick = ticks.map((el) => el.textContent ?? '')
    expect(tick.length).toBeGreaterThan(0)
    expect(tick.every((t) => !t.includes('kg'))).toBe(true)
    // y label = rata-rata tick teratas & terbawah = tengah sumbu.
    const ys = ticks.map((el) => Number(el.getAttribute('y')))
    expect(Number(label?.getAttribute('y'))).toBeCloseTo(
      (Math.min(...ys) + Math.max(...ys)) / 2,
      1,
    )
  })

  it('legenda seri: Weight training + Calisthenics + Tanpa beban (campuran)', () => {
    render(<DashboardCharts items={CAMPURAN} rentang={RENTANG} />)
    const volume = screen.getByRole('region', { name: 'Volume per hari' })
    expect(volume.textContent).toContain('Weight training')
    expect(volume.textContent).toContain('Calisthenics')
    expect(volume.textContent).toContain('Tanpa beban')
  })
})

describe('DashboardCharts — seluruh sesi tanpa load (§7.1, keputusan user)', () => {
  it('catatan N/A, tanpa SVG volume & tanpa "0 kg"', () => {
    const items = [
      sesi('bw1', '2026-12-15', {
        volume: null,
        volumeWeightTraining: null,
        volumeCalisthenics: null,
      }),
      sesi('bw2', '2026-12-17', {
        volume: null,
        volumeWeightTraining: null,
        volumeCalisthenics: null,
      }),
    ]
    const { container } = render(<DashboardCharts items={items} rentang={RENTANG} />)

    const volume = screen.getByRole('region', { name: 'Volume per hari' })
    expect(volume.textContent).toContain('Tidak ada beban eksternal tercatat.')
    expect(volume.querySelector('svg.recharts-surface')).toBeNull()
    expect(container.textContent).not.toContain('0 kg')

    // Heatmap Aktivitas tetap tampil (itu bukan soal beban).
    expect(screen.getByRole('grid')).toBeTruthy()
    // Legenda penanda tidak menyesatkan bila tak ada penanda.
    expect(volume.textContent).not.toContain('Tanpa beban')
  })
})

describe('DashboardCharts — area SELALU tampil (keputusan user)', () => {
  it('periode kosong (tanpa sesi) → kedua kartu tetap ada dengan catatan', () => {
    render(<DashboardCharts items={[]} rentang={RENTANG} />)

    const aktivitas = screen.getByRole('region', { name: 'Aktivitas' })
    const volume = screen.getByRole('region', { name: 'Volume per hari' })
    expect(aktivitas.textContent).toContain('Belum ada workout pada periode ini.')
    expect(volume.textContent).toContain('Belum ada workout pada periode ini.')
    // Tidak ada grid/SVG — catatan menggantikan area, tinggi tetap.
    expect(screen.queryByRole('grid')).toBeNull()
    expect(document.querySelectorAll('svg.recharts-surface')).toHaveLength(0)
    expect(aktivitas.querySelector('[data-testid="catatan-kosong"]')).not.toBeNull()
    expect(volume.querySelector('[data-testid="catatan-kosong"]')).not.toBeNull()
  })

  it('tinggi area tetap konsisten (112 / 180 px)', () => {
    render(<DashboardCharts items={[]} rentang={RENTANG} />)
    const catatan = document.querySelectorAll<HTMLElement>('[data-testid="catatan-kosong"]')
    expect(catatan[0].style.height).toBe(`${TINGGI_ACTIVITY}px`)
    expect(catatan[1].style.height).toBe(`${TINGGI_VOLUME}px`)
  })
})

describe('TooltipVolume — split kategori + penanda (§7.1)', () => {
  it('aktif → tanggal + nilai per kategori id-ID bersatuan', () => {
    render(
      <TooltipVolume
        active
        payload={[
          {
            payload: {
              date: '2026-12-18',
              wt: 600,
              cal: 12.5,
              tanpaBeban: false,
            },
          },
        ]}
      />,
    )
    expect(screen.getByText('18 Des 2026')).toBeTruthy()
    expect(screen.getByText('Weight training: 600 kg')).toBeTruthy()
    expect(screen.getByText('Calisthenics: 12,5 kg')).toBeTruthy()
  })

  it('sesi tanpa load → "Tanpa beban eksternal" (tanpa angka)', () => {
    render(
      <TooltipVolume
        active
        payload={[
          { payload: { date: '2026-12-15', wt: null, cal: null, tanpaBeban: true } },
        ]}
      />,
    )
    expect(screen.getByText('Tanpa beban eksternal')).toBeTruthy()
    expect(screen.queryByText(/kg/)).toBeNull()
  })

  it('campur (ber-beban + tanpa load) → kategori TETAP tampil + baris tanpa beban (sentuhan akhir)', () => {
    render(
      <TooltipVolume
        active
        payload={[
          { payload: { date: '2026-12-15', wt: 600, cal: 100, tanpaBeban: true } },
        ]}
      />,
    )
    expect(screen.getByText('Weight training: 600 kg')).toBeTruthy()
    expect(screen.getByText('Calisthenics: 100 kg')).toBeTruthy()
    expect(screen.getByText('Tanpa beban eksternal')).toBeTruthy()
  })

  it('kategori null (tanpa load) → baris kategori itu tidak ditampilkan', () => {
    render(
      <TooltipVolume
        active
        payload={[
          { payload: { date: '2026-12-18', wt: 300, cal: null, tanpaBeban: false } },
        ]}
      />,
    )
    expect(screen.getByText('Weight training: 300 kg')).toBeTruthy()
    expect(screen.queryByText(/Calisthenics/)).toBeNull()
  })

  it('tidak aktif → tidak ada isi', () => {
    const { container } = render(<TooltipVolume active={false} />)
    expect(container.textContent).toBe('')
  })
})
