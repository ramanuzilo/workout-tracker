// ============================================================
// EVOLTRA — uji DashboardCharts (revisi user 24 Des 2026:
// "sebelum Workout terakhir berikan grafik" — UI_UX_SPEC §6.2,
// TECH_SPEC §9.7 token warna, §7.1 N/A ≠ 0)
//
// Chart Recharts diuji lewat jsdom dengan shim ukuran
// (`src/test/chart-jsdom.ts`) — tanpa itu `ResponsiveContainer`
// tidak merender SVG sama sekali.
//
// Yang diunci tes ini:
// - dua kartu region "Aktivitas" + "Volume per workout"
// - batang render memakai token (`--color-primary`,
//   `--color-chart-wt`, `--color-chart-cal`) — bukan hardcode
// - sesi tanpa load → penanda lingkaran BERONGGA, bukan batang 0
// - area SELALU tampil: periode kosong / N/A → catatan (keputusan
//   user), bukan menghilang
// - tooltip kustom token tema (§9.3/§9.7)
// ============================================================

import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SessionSummary } from '@/types/domain'
import { bongkarUkuranChart, pasangUkuranChart } from '@/test/chart-jsdom'
import {
  DashboardCharts,
  TINGGI_ACTIVITY,
  TINGGI_VOLUME,
  TooltipActivity,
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

/** Campuran: 1 sesi ber-beban (wt + cal) + 1 sesi tanpa load. */
const CAMPURAN: SessionSummary[] = [
  sesi('a', '2026-12-18', {
    volume: 700,
    volumeWeightTraining: 600,
    volumeCalisthenics: 100,
  }),
  sesi('bw', '2026-12-15', {
    volume: null,
    volumeWeightTraining: null,
    volumeCalisthenics: null,
  }),
]

beforeEach(() => {
  pasangUkuranChart()
})

afterEach(() => {
  bongkarUkuranChart()
})

describe('DashboardCharts — dua kartu grafik (revisi 24 Des 2026)', () => {
  it('merender region "Aktivitas" + "Volume per workout" dengan SVG', () => {
    const { container } = render(<DashboardCharts items={CAMPURAN} rentang={RENTANG} />)

    expect(screen.getByRole('region', { name: 'Aktivitas' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Volume per workout' })).toBeTruthy()
    expect(container.querySelectorAll('svg.recharts-surface').length).toBe(2)
  })

  it('batang aktivitas memakai token --color-primary (bukan hardcode)', () => {
    const { container } = render(<DashboardCharts items={CAMPURAN} rentang={RENTANG} />)

    const batang = container.querySelectorAll(
      'g[aria-label="Aktivitas"] .recharts-bar-rectangle, section[aria-label="Aktivitas"] .recharts-bar-rectangle',
    )
    expect(batang.length).toBeGreaterThan(0)
    batang.forEach((b) => {
      const isi = b.querySelector('path, rect')
      expect(isi?.getAttribute('fill')).toBe('var(--color-primary)')
    })
  })

  it('batang volume terpisah per token kategori (wt & cal)', () => {
    const { container } = render(<DashboardCharts items={CAMPURAN} rentang={RENTANG} />)

    const isiChart = container.querySelectorAll(
      'section[aria-label="Volume per workout"] .recharts-bar-rectangle path, ' +
        'section[aria-label="Volume per workout"] .recharts-bar-rectangle rect',
    )
    const fills = Array.from(isiChart).map((el) => el.getAttribute('fill'))
    expect(fills).toContain('var(--color-chart-wt)')
    expect(fills).toContain('var(--color-chart-cal)')
    // Tidak ada warna hardcode hex/rgb pada batang volume.
    fills.forEach((f) => expect(f).not.toMatch(/^(#|rgb)/))
  })

  it('legenda seri: Weight training + Calisthenics + Tanpa beban (campuran)', () => {
    render(<DashboardCharts items={CAMPURAN} rentang={RENTANG} />)
    const volume = screen.getByRole('region', { name: 'Volume per workout' })
    expect(volume.textContent).toContain('Weight training')
    expect(volume.textContent).toContain('Calisthenics')
    expect(volume.textContent).toContain('Tanpa beban')
  })

  it('label sumbu Y "Volume (kg)" — angka tick polos tanpa kg', () => {
    const { container } = render(<DashboardCharts items={CAMPURAN} rentang={RENTANG} />)

    // Recharts v3 memberi kelas `recharts-label` pada label sumbu.
    const label = container.querySelector(
      'section[aria-label="Volume per workout"] text.recharts-label',
    )
    expect(label?.textContent).toBe('Volume (kg)')

    const tick = Array.from(
      container.querySelectorAll(
        'section[aria-label="Volume per workout"] .recharts-yAxis-tick-labels .recharts-cartesian-axis-tick-value',
      ),
    ).map((el) => el.textContent ?? '')
    expect(tick.length).toBeGreaterThan(0)
    expect(tick.every((t) => !t.includes('kg'))).toBe(true)
  })
})

describe('DashboardCharts — penanda "tanpa beban" (§7.1, keputusan user)', () => {
  it('sesi tanpa load → lingkaran berongga, BUKAN batang 0', () => {
    const { container } = render(<DashboardCharts items={CAMPURAN} rentang={RENTANG} />)

    const penanda = container.querySelectorAll('[data-testid="penanda-tanpa-beban"]')
    expect(penanda).toHaveLength(1)
    expect(penanda[0].tagName.toLowerCase()).toBe('circle')

    // Batang volume HANYA untuk sesi ber-beban (a): wt + cal.
    // Sesi 'bw' tidak menyumbang path batang sama sekali.
    const batang = container.querySelectorAll(
      'section[aria-label="Volume per workout"] path.recharts-rectangle',
    )
    expect(batang).toHaveLength(2)
  })

  it('seluruh sesi tanpa load → catatan, tanpa SVG volume & tanpa "0 kg"', () => {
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

    const volume = screen.getByRole('region', { name: 'Volume per workout' })
    expect(volume.textContent).toContain('Tidak ada beban eksternal tercatat.')
    expect(volume.querySelector('svg.recharts-surface')).toBeNull()
    expect(container.textContent).not.toContain('0 kg')

    // Grafik Aktivitas tetap tampil (itu bukan soal beban).
    expect(screen.getByRole('region', { name: 'Aktivitas' }).querySelector('svg.recharts-surface')).not.toBeNull()
    // Legenda penanda tidak menyesatkan bila tak ada penanda.
    expect(screen.getByRole('region', { name: 'Volume per workout' }).textContent).not.toContain('Tanpa beban')
  })
})

describe('DashboardCharts — area SELALU tampil (keputusan user)', () => {
  it('periode kosong (tanpa sesi) → kedua kartu tetap ada dengan catatan', () => {
    const { container } = render(<DashboardCharts items={[]} rentang={RENTANG} />)

    const aktivitas = screen.getByRole('region', { name: 'Aktivitas' })
    const volume = screen.getByRole('region', { name: 'Volume per workout' })
    expect(aktivitas.textContent).toContain('Belum ada workout pada periode ini.')
    expect(volume.textContent).toContain('Belum ada workout pada periode ini.')
    // Tidak ada SVG — catatan menggantikan area, tinggi tetap.
    expect(container.querySelectorAll('svg.recharts-surface')).toHaveLength(0)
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

describe('TooltipActivity — tanggal + jumlah workout', () => {
  it('aktif → tanggal lengkap + jumlah workout', () => {
    render(<TooltipActivity active payload={[{ payload: { tanggal: '2026-12-18', jumlah: 2 } }]} />)
    expect(screen.getByText('18 Des 2026')).toBeTruthy()
    expect(screen.getByText('2 workout')).toBeTruthy()
  })

  it('jumlah 0 → "Tidak ada workout" (bukan "0 workout")', () => {
    render(<TooltipActivity active payload={[{ payload: { tanggal: '2026-12-18', jumlah: 0 } }]} />)
    expect(screen.getByText('Tidak ada workout')).toBeTruthy()
  })

  it('tidak aktif / tanpa payload → tidak ada isi', () => {
    const { container } = render(<TooltipActivity active={false} />)
    expect(container.textContent).toBe('')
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
              id: 'a',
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
          { payload: { id: 'bw', date: '2026-12-15', wt: null, cal: null, tanpaBeban: true } },
        ]}
      />,
    )
    expect(screen.getByText('Tanpa beban eksternal')).toBeTruthy()
    expect(screen.queryByText(/kg/)).toBeNull()
  })

  it('kategori null (tanpa load) → baris kategori itu tidak ditampilkan', () => {
    render(
      <TooltipVolume
        active
        payload={[
          { payload: { id: 'x', date: '2026-12-18', wt: 300, cal: null, tanpaBeban: false } },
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
