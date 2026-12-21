// ============================================================
// EVOLTRA — SetRow (UI_UX_SPEC.md §6.3 "Set row — aturan
// interaksi" + wireframe, TECH_SPEC.md §7.7, §7.3, backlog T2-12)
//
// Satu baris set (nomor, reps, beban) dengan DUA varian render
// (keputusan D4: "Set berupa grid/kartu di mobile, tabel di
// desktop — dua render, data sama"):
// - `varian="tabel"` → `<tr>` di dalam `<table>` desktop (≥768 px)
// - `varian="kartu"` → `<div>` grid di kartu mobile (<768 px)
//
// Perilaku `tracking_type` (§7.7, acceptance T2-12):
// - `weighted` → field beban tampil, divalidasi saat blur (§7.3)
// - `bodyweight` → field beban TIDAK dirender; `weight` selalu 0
//   (tidak ada input sama sekali → tidak bisa menyimpan ≠ 0)
// - `weighted_bodyweight` → field beban OPSIONAL; kosong → 0
//
// Nilai & tampilan:
// - Draft menyimpan `number` (§8.5); input menampilkan string
//   lokal agar kosong tampil kosong (bukan "0") dan pengguna bisa
//   mengetik bertahap ("60,", "60,5").
// - `parse` menghasilkan `null` untuk nilai setengah jadi yang
//   tak terbaca (mis. "1.2.3") → TIDAK dispatch & TIDAK disinkron
//   (teks pengguna dipertahankan); blur menampilkan error format.
// - Sinkron dari luar (copySets T2-13, reset, undo) lewat `useEffect`
//   bila nilai prop berbeda dengan hasil parse teks lokal.
//
// Aksesibilitas (acceptance T2-12): setiap baris punya label
// "Set" (header kolom / `sr-only`), input reps & beban memakai
// `aria-label` "Reps set N" / "Beban (kg) set N", `aria-invalid`
// + `aria-describedby` saat error (§9.3).
//
// T2-13 (aturan interaksi §6.3): kolom keempat berisi ikon **Hapus
// set** 44×44 px (`aria-label` "Hapus set N") — langsung hapus tanpa
// dialog, dengan **Urungkan** di toast (dihandler di halaman).
// Kolom beban Dibuang sama sekali untuk `bodyweight` (wireframe §6.3
// menampilkan hanya "Set Reps [🗑]" untuk Push-up).
// ============================================================

import { useEffect, useId, useRef, useState, type Ref } from 'react'
import type { TrackingType, WorkoutSet } from '@/types/domain'
import { validateReps, validateWeight } from '@/lib/validation'
import { IconButton } from '@/components/ui/Button'

export type SetRowVarian = 'tabel' | 'kartu'

/**
 * Template grid baris kartu mobile — dipakai SetRow DAN header
 * kolom di ExerciseBlock agar sejajar. `bodyweight` tanpa kolom
 * beban (wireframe §6.3).
 */
export function kolomKartu(pakaiBeban: boolean): string {
  return pakaiBeban
    ? 'grid grid-cols-[2.5rem_1fr_1fr_2.75rem] gap-2'
    : 'grid grid-cols-[2.5rem_1fr_2.75rem] gap-2'
}

const IKON_HAPUS = (
  <svg
    aria-hidden="true"
    className="h-5 w-5"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
    <path d="M10 11v6M14 11v6" />
  </svg>
)

export interface SetRowProps {
  varian: SetRowVarian
  /** Nomor turunan dari posisi (1-based) — §8.5. */
  nomor: number
  reps: number
  weight: number
  trackingType: TrackingType
  onChange: (patch: Partial<WorkoutSet>) => void
  /** Hapus set baris ini (§6.3: tanpa dialog + toast Urungkan). */
  onHapus: () => void
  /**
   * Fokus ke input reps saat mount (§6.3 "Default & asumsi":
   * fokus otomatis ke field reps set pertama setelah exercise
   * ditambahkan). Ditunda `setTimeout` agar menang atas restorasi
   * fokus modal picker yang menutup pada commit yang sama.
   */
  autoFokus?: boolean
  /**
   * Error dari `validateDraft` saat submit gagal (T2-16, §8.7#2 —
   * kelengkapan menunggu validasi save). Tampil bila error internal
   * (blur) null; menghilang sendiri saat nilai diperbaiki karena
   * halaman menghitung ulang turunan dari draft.
   */
  errSubmit?: { reps?: string; weight?: string }
  /**
   * Fokus ke field yang error saat submit gagal (§7.3 "Fokus
   * error": field pertama yang salah difokus + scroll into view).
   * Object baru tiap kali submit gagal → efek berjalan ulang walau
   * fieldnya sama.
   */
  fokusSubmit?: { field: 'reps' | 'weight' } | null
}

const KELAS_FIELD = [
  'box-border w-full min-h-touch rounded-control border border-line bg-surface px-2 py-1.5',
  // Placeholder harus terbaca sebagai contoh, BUKAN teks normal:
  // ink-muted hampir sama gelapnya dengan text (light #353b34 vs
  // #20231f) → pakai token `ink-faint` khusus placeholder.
  'text-center text-base text-ink placeholder:text-ink-faint',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
  'aria-[invalid=true]:border-danger',
].join(' ')

const KELAS_ERROR = 'mt-1 text-xs leading-tight text-danger'

// ------------------------------------------------------------
// Konversi string ↔ number (modul-level agar referensi stabil
// untuk dependensi useEffect)
// ------------------------------------------------------------

/** Reps: hanya digit. */
const parseReps = (s: string): number | null => {
  if (s === '') return 0 // kosong = belum diisi (0)
  if (!/^\d+$/.test(s)) return null // setengah jadi → jangan dispatch
  return Number(s)
}

/** Beban: koma/titik diterima (D19); `null` bila tak terbaca. */
const parseBeban = (s: string): number | null => {
  if (s === '') return 0 // kosong → 0 (§7.7 weighted_bodyweight)
  const v = s.replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(v)) return null
  return Number(v)
}

/** Tampilkan `0` sebagai kosong (set segar = "Set baru kosong"). */
const formatNilai = (n: number): string => (n === 0 ? '' : String(n))

const hanyaAngka = (s: string) => s.replace(/[^\d.,]/g, '')

// ------------------------------------------------------------
// State teks lokal per field
// ------------------------------------------------------------
function useTeksNilai(
  nilai: number,
  parse: (s: string) => number | null,
  format: (n: number) => string,
) {
  const [teks, setTeks] = useState(() => format(nilai))
  const [err, setErr] = useState<string | null>(null)

  // Sinkron bila prop berubah dari LUAR (copySets, reset, undo) —
  // bukan dari ketikan sendiri (parse(teks) sudah sama dengan prop).
  useEffect(() => {
    const p = parse(teks)
    if (p !== null && p !== nilai) setTeks(format(nilai))
    // `parse`/`format` stabil (modul); efek sengaja mengikuti keduanya.
  }, [nilai, teks, parse, format])

  return { teks, setTeks, err, setErr }
}

interface FieldProps {
  id: string
  errId: string
  ariaLabel: string
  teks: string
  err: string | null
  inputMode: 'numeric' | 'decimal'
  placeholder: string
  inputRef?: Ref<HTMLInputElement>
  onInput: (teks: string) => void
  onBlur: () => void
}

function Field({
  id,
  errId,
  ariaLabel,
  teks,
  err,
  inputMode,
  placeholder,
  inputRef,
  onInput,
  onBlur,
}: FieldProps) {
  return (
    <>
      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode={inputMode}
        autoComplete="off"
        value={teks}
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-invalid={err ? true : undefined}
        aria-describedby={err ? errId : undefined}
        onChange={(event) => onInput(event.target.value)}
        onBlur={onBlur}
        className={KELAS_FIELD}
      />
      {err && (
        <p id={errId} role="alert" className={KELAS_ERROR}>
          {err}
        </p>
      )}
    </>
  )
}

// ------------------------------------------------------------
// SetRow
// ------------------------------------------------------------

export function SetRow({
  varian,
  nomor,
  reps,
  weight,
  trackingType,
  onChange,
  onHapus,
  autoFokus,
  errSubmit,
  fokusSubmit,
}: SetRowProps) {
  const baseId = useId()
  const idReps = `${baseId}-reps`
  const errReps = `${baseId}-reps-err`
  const idBeban = `${baseId}-beban`
  const errBeban = `${baseId}-beban-err`
  const inputRepsRef = useRef<HTMLInputElement>(null)
  const inputBebanRef = useRef<HTMLInputElement>(null)

  // Fokus otomatis ke input reps saat baru ditambahkan (§6.3
  // "Default & asumsi"). `setTimeout(0)` agar menang atas restorasi
  // fokus modal picker yang menutup pada commit yang sama.
  useEffect(() => {
    if (!autoFokus) return undefined
    const t = window.setTimeout(() => inputRepsRef.current?.focus(), 0)
    return () => window.clearTimeout(t)
  }, [autoFokus])

  // Fokus ke field yang error saat submit gagal validasi (T2-16,
  // §7.3 "Fokus error" + scroll into view). Object referensi baru
  // tiap submit gagal → efek berjalan ulang walau fieldnya sama.
  useEffect(() => {
    if (!fokusSubmit) return undefined
    const t = window.setTimeout(() => {
      const el = fokusSubmit.field === 'weight' ? inputBebanRef.current : inputRepsRef.current
      el?.focus()
      // §7.3: scroll into view (opsional di jsdom → optional call).
      el?.scrollIntoView?.({ block: 'center' })
    }, 0)
    return () => window.clearTimeout(t)
  }, [fokusSubmit])

  const pakaiBeban = trackingType !== 'bodyweight'
  const repsField = useTeksNilai(reps, parseReps, formatNilai)
  const bebanField = useTeksNilai(weight, parseBeban, formatNilai)

  const ubahReps = (raw: string) => {
    const bersih = hanyaAngka(raw)
    repsField.setTeks(bersih)
    if (repsField.err) repsField.setErr(null) // hilang saat diperbaiki (§7.3)
    const p = parseReps(bersih)
    if (p !== null) onChange({ reps: p })
  }

  const semakReps = () => {
    // Kelengkapan (kosong) menunggu validasi save (T2-16, §8.8);
    // blur hanya memvalidasi format nilai non-kosong (§7.3).
    if (repsField.teks === '') {
      repsField.setErr(null)
      return
    }
    repsField.setErr(validateReps(repsField.teks))
  }

  const ubahBeban = (raw: string) => {
    const bersih = hanyaAngka(raw)
    bebanField.setTeks(bersih)
    if (bebanField.err) bebanField.setErr(null)
    const p = parseBeban(bersih)
    if (p !== null) onChange({ weight: p }) // kosong → 0 (§7.7)
  }

  const semakBeban = () => {
    if (bebanField.teks === '') {
      bebanField.setErr(null)
      return
    }
    bebanField.setErr(validateWeight(bebanField.teks))
  }

  // Error tampil: internal (blur, format) lebih dulu; bila null,
  // pakai error submit (kelengkapan, T2-16) — keduanya saling
  // melengkapi dan hilang saat nilai diperbaiki (§7.3).
  const errRepsAkhir = repsField.err ?? errSubmit?.reps ?? null
  const errBebanAkhir = bebanField.err ?? errSubmit?.weight ?? null

  const selReps = (
    <Field
      id={idReps}
      errId={errReps}
      ariaLabel={`Reps set ${nomor}`}
      teks={repsField.teks}
      err={errRepsAkhir}
      inputMode="numeric"
      placeholder="10"
      inputRef={inputRepsRef}
      onInput={ubahReps}
      onBlur={semakReps}
    />
  )

  const selBeban = pakaiBeban ? (
    <Field
      id={idBeban}
      errId={errBeban}
      ariaLabel={`Beban (kg) set ${nomor}`}
      teks={bebanField.teks}
      err={errBebanAkhir}
      inputMode="decimal"
      placeholder="60"
      inputRef={inputBebanRef}
      onInput={ubahBeban}
      onBlur={semakBeban}
    />
  ) : null // bodyweight: kolom beban tidak dirender sama sekali (§6.3)

  const tombolHapus = (
    <IconButton
      label={`Hapus set ${nomor}`}
      icon={IKON_HAPUS}
      variant="ghost"
      onClick={onHapus}
      className="text-ink-muted hover:text-danger"
    />
  )

  if (varian === 'tabel') {
    return (
      <tr className="border-b border-line last:border-b-0">
        <th scope="row" className="py-1 text-center text-sm font-medium text-ink">
          {nomor}
        </th>
        <td className="py-1 pr-2 align-top">{selReps}</td>
        {pakaiBeban && <td className="py-1 pr-2 align-top">{selBeban}</td>}
        <td className="py-1 text-right align-middle">{tombolHapus}</td>
      </tr>
    )
  }

  // Kartu mobile: grid sejajar dengan header "Set/Reps/[Beban]/aksi".
  return (
    <div className={`${kolomKartu(pakaiBeban)} items-start py-1`}>
      <span className="self-center text-center text-sm font-medium text-ink">
        <span className="sr-only">Set </span>
        {nomor}
      </span>
      <div className="min-w-0">{selReps}</div>
      {pakaiBeban && <div className="min-w-0">{selBeban}</div>}
      <div className="flex justify-end">{tombolHapus}</div>
    </div>
  )
}

export default SetRow
