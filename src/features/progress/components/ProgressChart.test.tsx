// ============================================================
// EVOLTRA — uji ProgressChart / P07 (UI_UX_SPEC.md §6.8 aturan
// chart, §9.3 anatomi kartu, TECH_SPEC.md §9.6/§9.7, backlog
// T3-07)
//
// Chart Recharts diuji lewat jsdom dengan shim ukuran
// (`src/test/chart-jsdom.ts`) — tanpa itu `ResponsiveContainer`
// tidak merender SVG sama sekali.
//
// Yang diunci tes ini:
// - satu garis memakai token tema (`--color-primary`,
//   `--color-chart-grid`) — bukan warna hardcode (§9.7)
// - `connectNulls={false}` → sesi tanpa beban jadi GAP (subpath
//   terpisah di `d`), bukan 0 dan bukan garis lurus (§7.1)
// - sumbu X tanggal format pendek, sumbu Y bersatuan (§6.8/§9.3)
// - tooltip kustom: tanggal + nilai + satuan dengan token (§9.3)
// - empty state: semua titik null (bodyweight) & satu titik (§9.7)
// ============================================================

import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProgressPoint } from '@/types/domain'
import { bongkarUkuranChart, pasangUkuranChart } from '@/test/chart-jsdom'
import { IsiTooltip, ProgressChart } from './ProgressChart'

function titik(date: string, topWeight: number | null, totalReps: number): ProgressPoint {
  return { date, topWeight, totalReps }
}

/** Tiga sesi weighted — terurut tanggal naik (§7.2). */
const WEIGHT: ProgressPoint[] = [
  titik('2026-11-10', 50, 30),
  titik('2026-12-03', 60, 36),
  titik('2026-12-05', 62.5, 40),
]

/** Sesi kedua tanpa beban (bodyweight) → harus jadi gap. */
const DENGAN_GAP: ProgressPoint[] = [
  titik('2026-11-10', 50, 30),
  titik('2026-12-03', null, 36),
  titik('2026-12-05', 62.5, 40),
]

beforeEach(() => {
  pasangUkuranChart()
})

afterEach(() => {
  bongkarUkuranChart()
})

describe('ProgressChart — SVG, warna token, dan gap (§7.1, §9.7)', () => {
  it('merender satu garis + grid horizontal memakai token tema', () => {
    const { container } = render(<ProgressChart points={WEIGHT} metrik="weight" />)

    const svg = container.querySelector('svg.recharts-surface')
    expect(svg).not.toBeNull()

    // Grid horizontal (tanpa vertikal, §9.3) → --color-chart-grid.
    const grid = container.querySelectorAll('.recharts-cartesian-grid-horizontal line')
    expect(grid.length).toBeGreaterThan(0)
    grid.forEach((l) => expect(l.getAttribute('stroke')).toBe('var(--color-chart-grid)'))

    // Garis progres → --color-primary, bukan warna hardcode.
    const kurva = container.querySelectorAll('path.recharts-line-curve')
    expect(kurva.length).toBeGreaterThan(0)
    kurva.forEach((p) => expect(p.getAttribute('stroke')).toBe('var(--color-primary)'))
  })

  it('connectNulls={false}: sesi tanpa beban jadi gap (subpath terpisah), bukan 0', () => {
    const { container } = render(<ProgressChart points={DENGAN_GAP} metrik="weight" />)

    const kurva = container.querySelectorAll('path.recharts-line-curve')
    expect(kurva.length).toBeGreaterThan(0)

    // d3 `line().defined()` memecah path saat null → minimal dua
    // subpath "M…" pada data [50, null, 62.5]. Bila connectNulls
    // true (atau null diubah jadi 0) hanya ada satu subpath.
    const subpath = Array.from(kurva).reduce(
      (jumlah, p) => jumlah + ((p.getAttribute('d') ?? '').match(/M/g) ?? []).length,
      0,
    )
    expect(subpath).toBeGreaterThanOrEqual(2)

    // Titik null tidak diplot: dot hanya untuk sesi berbeban (2 dari 3).
    // (Sumbu Y mungkin menyentuh 0 — itu domain Recharts, bukan nilai data.)
    expect(container.querySelectorAll('.recharts-line-dot').length).toBe(2)
  })
})

describe('ProgressChart — sumbu & satuan (§6.8, §9.3)', () => {
  it('sumbu X memakai tanggal format pendek ("5 Des")', () => {
    const { container } = render(<ProgressChart points={WEIGHT} metrik="weight" />)

    const tickX = container.querySelectorAll(
      '.recharts-xAxis-tick-labels .recharts-cartesian-axis-tick-value',
    )
    const label = Array.from(tickX).map((el) => el.textContent)
    expect(label).toContain('10 Nov')
    expect(label).toContain('3 Des')
    expect(label).toContain('5 Des')
    // Tanpa tahun — muat di 360 px (§6.8).
    expect(label.join(' ')).not.toContain('2026')
  })

  it('sumbu Y: label "Beban (kg)"/"Reps" di TENGAH sumbu + tick polos (revisi poin 5)', () => {
    const { container: w } = render(<ProgressChart points={WEIGHT} metrik="weight" />)
    // Revisi poin 5: satuan pindah ke LABEL_SUMBU, bukan ke tiap tick.
    const labelW = w.querySelector('text.recharts-label')
    expect(labelW?.textContent).toBe('Beban (kg)')
    // Keputusan user 26 Des 2026: teks pas di tengah sumbu —
    // anchor "middle" pada titik tengah (bukan memanjang ke atas).
    expect(labelW?.getAttribute('text-anchor')).toBe('middle')
    const ysTick = Array.from(
      w.querySelectorAll('.recharts-yAxis-tick-labels .recharts-cartesian-axis-tick-value'),
    ).map((el) => Number(el.getAttribute('y')))
    expect(ysTick.length).toBeGreaterThan(0)
    // y label = rata-rata tick teratas & terbawah = tengah sumbu.
    expect(Number(labelW?.getAttribute('y'))).toBeCloseTo(
      (Math.min(...ysTick) + Math.max(...ysTick)) / 2,
      1,
    )
    const tickW = Array.from(
      w.querySelectorAll('.recharts-yAxis-tick-labels .recharts-cartesian-axis-tick-value'),
    ).map((el) => el.textContent ?? '')
    // Angka polos — tanpa "kg" maupun "reps".
    expect(tickW.every((t) => /^[\d.,]+$/.test(t))).toBe(true)
    // Skala rentang data (§6.8 wireframe 50/60/70) — bukan nol:
    // data 50–62,5 kg tidak perlu sumbu 0–100 yang menjejalkan garis.
    expect(tickW).not.toContain('0')
    // Semua label bulat (nice step, bukan 57,3).
    expect(tickW.every((t) => !t.includes(','))).toBe(true)

    const { container: r } = render(<ProgressChart points={WEIGHT} metrik="reps" />)
    expect(r.querySelector('text.recharts-label')?.textContent).toBe('Reps')
    expect(r.querySelector('text.recharts-label')?.getAttribute('text-anchor')).toBe('middle')
    const tickR = Array.from(
      r.querySelectorAll('.recharts-yAxis-tick-labels .recharts-cartesian-axis-tick-value'),
    ).map((el) => el.textContent ?? '')
    expect(tickR.every((t) => /^[\d.,]+$/.test(t))).toBe(true)
    expect(tickR.some((t) => t.includes('kg'))).toBe(false)
  })

  it('judul kartu menyebut metrik + agregasi; satuan TIDAK di judul (pindah ke sumbu Y)', () => {
    const { unmount } = render(<ProgressChart points={WEIGHT} metrik="weight" />)
    expect(screen.getByRole('region', { name: 'Beban tertinggi per sesi' })).toBeTruthy()
    // Keputusan user 26 Des 2026: satuan di kanan atas dihapus —
    // satuan hidup di label sumbu Y ("Beban (kg)") + ringkasan.
    expect(screen.queryByText('kg')).toBeNull()
    unmount()

    render(<ProgressChart points={WEIGHT} metrik="reps" />)
    expect(screen.getByRole('region', { name: 'Total reps per sesi' })).toBeTruthy()
    expect(screen.queryByText('reps')).toBeNull()
  })
})

describe('IsiTooltip — tanggal + nilai + satuan (§9.3)', () => {
  it('aktif → tanggal lengkap, nilai id-ID, dan satuan metrik', () => {
    render(
      <IsiTooltip
        active
        payload={[{ value: 62.5, payload: { date: '2026-12-05' } }]}
        metrik="weight"
      />,
    )
    expect(screen.getByText('5 Des 2026')).toBeTruthy()
    expect(screen.getByText('62,5 kg')).toBeTruthy()
  })

  it('metrik reps memakai satuan reps', () => {
    render(
      <IsiTooltip active payload={[{ value: 40, payload: { date: '2026-12-05' } }]} metrik="reps" />,
    )
    expect(screen.getByText('40 reps')).toBeTruthy()
    expect(screen.queryByText('40 kg')).toBeNull()
  })

  it('isi memakai token tema (bg-surface/border-line) — bukan putih hardcode (§9.7)', () => {
    const { container } = render(
      <IsiTooltip active payload={[{ value: 50, payload: { date: '2026-11-10' } }]} metrik="weight" />,
    )
    const isi = container.firstElementChild as HTMLElement
    expect(isi.className).toContain('bg-surface')
    expect(isi.className).toContain('border-line')
    expect(isi.className).toContain('text-ink')
    expect(isi.className).not.toContain('bg-white')
  })

  it('tidak aktif / tanpa payload → tidak ada isi', () => {
    const { container } = render(<IsiTooltip active={false} metrik="weight" />)
    expect(container.textContent).toBe('')
    render(<IsiTooltip active payload={[]} metrik="weight" />)
    expect(screen.queryByText(/Des 2026/)).toBeNull()
  })
})

describe('ProgressChart — empty state (§6.8, §9.7)', () => {
  it('semua titik tanpa beban (bodyweight) → catatan, bukan sumbu kosong', () => {
    const { container } = render(
      <ProgressChart
        points={[titik('2026-12-05', null, 40), titik('2026-12-12', null, 45)]}
        metrik="weight"
      />,
    )
    expect(screen.getByText('Tidak ada beban eksternal tercatat.')).toBeTruthy()
    expect(container.querySelector('svg.recharts-surface')).toBeNull()
    // Ringkasan tetap jujur: — , bukan 0 kg (D19).
    expect(screen.getAllByText('—').length).toBeGreaterThan(0)
  })

  it('satu titik → chart tetap tampil + catatan butuh 2 sesi', () => {
    const { container } = render(
      <ProgressChart points={[titik('2026-12-05', 62.5, 40)]} metrik="weight" />,
    )
    expect(container.querySelector('svg.recharts-surface')).not.toBeNull()
    expect(screen.getByText('Butuh minimal 2 sesi untuk melihat tren.')).toBeTruthy()
  })

  it('ringkasan Terakhir/Terbaik terbaca sebagai pasangan dt–dd (§9.3)', () => {
    // Naik lalu turun: Terakhir (55) ≠ Terbaik (60) — membuktikan
    // "terakhir" = titik terbaru, bukan maksimum.
    render(
      <ProgressChart
        points={[
          titik('2026-11-10', 50, 30),
          titik('2026-12-03', 60, 36),
          titik('2026-12-12', 55, 40),
        ]}
        metrik="weight"
      />,
    )
    expect(nilaiRingkasan('Terakhir')).toBe('55 kg')
    expect(nilaiRingkasan('Terbaik')).toBe('60 kg')
  })
})

/** Ambil `<dd>` yang mengikuti `<dt>` label itu. */
function nilaiRingkasan(label: string): string | null {
  const dt = screen.getByText(label)
  return dt.parentElement?.querySelector('dd')?.textContent ?? null
}

describe('ProgressChart — ikon filter + panel floating (revisi poin 4)', () => {
  it('ikon di ujung kanan judul → panel Dari/Sampai + Terapkan muncul saat diklik', async () => {
    const user = userEvent.setup()
    render(<ProgressChart points={WEIGHT} metrik="weight" rentang={{}} onRentang={vi.fn()} />)

    const tombol = screen.getByRole('button', { name: 'Filter rentang tanggal' })
    expect(tombol.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('dialog', { name: 'Filter rentang tanggal' })).toBeNull()

    await user.click(tombol)

    expect(tombol.getAttribute('aria-expanded')).toBe('true')
    const panel = screen.getByRole('dialog', { name: 'Filter rentang tanggal' })
    expect(within(panel).getByLabelText(/^Dari/)).toBeTruthy()
    expect(within(panel).getByLabelText(/^Sampai/)).toBeTruthy()
    expect(within(panel).getByRole('button', { name: 'Terapkan' })).toBeTruthy()
  })

  it('Terapkan valid → onChange(rentang); Dari > Sampai → error inline, tidak diterapkan', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<ProgressChart points={WEIGHT} metrik="weight" onRentang={onChange} />)

    await user.click(screen.getByRole('button', { name: 'Filter rentang tanggal' }))
    const panel = screen.getByRole('dialog', { name: 'Filter rentang tanggal' })

    // Dari > Sampai → error inline (pola Kustom §6.7), TIDAK diterapkan.
    fireEvent.change(within(panel).getByLabelText(/^Dari/), {
      target: { value: '2026-12-10' },
    })
    fireEvent.change(within(panel).getByLabelText(/^Sampai/), {
      target: { value: '2026-12-01' },
    })
    await user.click(within(panel).getByRole('button', { name: 'Terapkan' }))
    expect(screen.getByRole('alert').textContent).toContain('Tanggal Dari tidak boleh')
    expect(onChange).not.toHaveBeenCalled()

    // Perbaiki → Terapkan sukses, panel tertutup.
    fireEvent.change(within(panel).getByLabelText(/^Dari/), {
      target: { value: '2026-12-01' },
    })
    await user.click(within(panel).getByRole('button', { name: 'Terapkan' }))
    expect(onChange).toHaveBeenCalledWith({ from: '2026-12-01', to: '2026-12-01' })
    expect(screen.queryByRole('dialog', { name: 'Filter rentang tanggal' })).toBeNull()
  })

  it('pencegahan: Sampai < Dari → error live SEBELUM Terapkan + atribut min/max silang', async () => {
    const user = userEvent.setup()
    const onRentang = vi.fn()
    render(<ProgressChart points={WEIGHT} metrik="weight" onRentang={onRentang} />)

    await user.click(screen.getByRole('button', { name: 'Filter rentang tanggal' }))
    const panel = screen.getByRole('dialog', { name: 'Filter rentang tanggal' })
    const dari = within(panel).getByLabelText(/^Dari/) as HTMLInputElement
    const sampai = within(panel).getByLabelText(/^Sampai/) as HTMLInputElement

    // Belum ada rentang → tidak ada pembatasan silang.
    expect(dari.max).toBe('')
    expect(sampai.min).toBe('')

    // Dari diisi dulu → Sampai dibatasi Dari (min silang).
    fireEvent.change(dari, { target: { value: '2026-12-10' } })
    expect(sampai.min).toBe('2026-12-10')
    expect(dari.max).toBe('')

    // Sampai diisi sebelum Dari → error muncul langsung saat diubah,
    // SEBELUM tombol Terapkan disentuh.
    fireEvent.change(sampai, { target: { value: '2026-12-01' } })
    expect(screen.getByRole('alert').textContent).toContain(
      'Tanggal Dari tidak boleh setelah Tanggal Sampai.',
    )
    expect(onRentang).not.toHaveBeenCalled()

    // Klik Terapkan pun tetap tidak menerapkan (jaring pengaman).
    await user.click(within(panel).getByRole('button', { name: 'Terapkan' }))
    expect(onRentang).not.toHaveBeenCalled()

    // Dari juga dibatasi Sampai (max silang) — dua arah.
    expect(dari.max).toBe('2026-12-01')
    expect(sampai.min).toBe('2026-12-10')

    // Perbaiki → error hilang saat diubah, Terapkan sukses.
    fireEvent.change(sampai, { target: { value: '2026-12-20' } })
    expect(screen.queryByRole('alert')).toBeNull()
    await user.click(within(panel).getByRole('button', { name: 'Terapkan' }))
    expect(onRentang).toHaveBeenCalledWith({ from: '2026-12-10', to: '2026-12-20' })
  })

  it('Escape menutup + fokus kembali ke ikon; klik di luar menutup', async () => {
    const user = userEvent.setup()
    render(<ProgressChart points={WEIGHT} metrik="weight" onRentang={vi.fn()} />)
    const tombol = screen.getByRole('button', { name: 'Filter rentang tanggal' })

    await user.click(tombol)
    expect(screen.queryByRole('dialog')).not.toBeNull()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(tombol)

    await user.click(tombol)
    await user.click(document.body)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('Reset menghapus filter yang terpasang; disabled bila filter kosong', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const { rerender } = render(
      <ProgressChart points={WEIGHT} metrik="weight" rentang={{}} onRentang={onChange} />,
    )

    // Tanpa filter aktif → Reset disabled.
    await user.click(screen.getByRole('button', { name: 'Filter rentang tanggal' }))
    const resetKosong = screen.getByRole('button', { name: 'Reset' }) as HTMLButtonElement
    expect(resetKosong.disabled).toBe(true)
    await user.keyboard('{Escape}')

    // Filter aktif → draft terisi rentang berlaku, Reset aktif.
    rerender(
      <ProgressChart
        points={WEIGHT}
        metrik="weight"
        rentang={{ from: '2026-12-01' }}
        onRentang={onChange}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Filter rentang tanggal' }))
    const panel = screen.getByRole('dialog', { name: 'Filter rentang tanggal' })
    expect((within(panel).getByLabelText(/^Dari/) as HTMLInputElement).value).toBe(
      '2026-12-01',
    )
    const reset = screen.getByRole('button', { name: 'Reset' }) as HTMLButtonElement
    expect(reset.disabled).toBe(false)

    await user.click(reset)
    expect(onChange).toHaveBeenCalledWith({})
    expect(screen.queryByRole('dialog', { name: 'Filter rentang tanggal' })).toBeNull()
  })

  it('rentang tanpa data → catatan + aksi reset; ikon tetap ada; ringkasan disembunyikan', () => {
    const onRentang = vi.fn()
    const { container } = render(
      <ProgressChart
        points={[]}
        metrik="weight"
        rentang={{ from: '2027-01-01' }}
        onRentang={onRentang}
      />,
    )

    expect(screen.getByTestId('chart-tanpa-rentang')).toBeTruthy()
    expect(screen.getByText('Tidak ada data pada rentang tanggal ini.')).toBeTruthy()
    // Bukan "tanpa beban" (§9.7) dan ringkasan tidak menampilkan —.
    expect(screen.queryByText('Tidak ada beban eksternal tercatat.')).toBeNull()
    expect(screen.queryByText('Terakhir')).toBeNull()
    // Ikon filter tetap ada agar rentang bisa diubah.
    expect(screen.getByRole('button', { name: 'Filter rentang tanggal' })).toBeTruthy()
    expect(container.querySelector('svg.recharts-surface')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan semua tanggal' }))
    expect(onRentang).toHaveBeenCalledWith({})
  })
})
