// ============================================================
// EVOLTRA — RentangFilter (UI_UX_SPEC.md §6.8 — REVISI POIN 4,
// 25 Des 2026: filter rentang hari di halaman Progress)
//
// Bentuk (keputusan user 25 Des 2026):
// - HANYA rentang Kustom — tanpa preset 7/30/90.
// - Ikon filter di UJUNG KANAN judul chart; pilihan rentang
//   muncul FLOATING (popover) saat ikon diklik.
// - Isi panel: tanggal Dari / Sampai (dua-duanya opsional) +
//   tombol **Reset** (revisi 25 Des 2026 — hapus filter, disabled
//   bila tak ada filter aktif) + tombol **Terapkan** — pola panel
//   Kustom History (§6.7): Dari >
//   Sampai → error inline, filter TIDAK diterapkan; keduanya
//   kosong = tanpa batas (tampilkan semua).
//
// Yang dipegang:
// - Aksesibilitas: tombol `aria-haspopup="dialog"` +
//   `aria-expanded`; panel `role="dialog"` berlabel; Escape
//   menutup + fokus kembali ke tombol; klik di luar menutup
//   (fokus tetap di tempat klik — pointer memang di sana);
//   target sentuh 44 px (§12.1, `h-11 w-11`).
// - Draft panel di-reset dari rentang BERLAKU setiap dibuka —
//   pengguna selalu melihat angka yang sedang dipakai.
// - `cocokRentang` membandingkan string ISO (`YYYY-MM-DD`) —
//   urutan leksikal = urutan kronologis (§7.4).
// ============================================================

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { errRentangTanggal } from '@/lib/date'

/** Rentang tanggal ISO; kedua sisi opsional (kosong = tanpa batas). */
export interface Rentang {
  from?: string
  to?: string
}

/** Titik `date` (ISO) masuk rentang? Perbandingan leksikal aman. */
export function cocokRentang(date: string, rentang: Rentang): boolean {
  if (rentang.from && date < rentang.from) return false
  if (rentang.to && date > rentang.to) return false
  return true
}

const KELAS_TOMBOL = [
  'flex h-11 w-11 shrink-0 items-center justify-center rounded-control transition-colors',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
].join(' ')

/** Ikon filter (corong) — dekoratif, label ada di tombol. */
const IKON_FILTER = (
  <svg
    aria-hidden="true"
    className="h-5 w-5"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
  </svg>
)

export interface RentangFilterProps {
  /** Rentang yang sedang berlaku (draft panel diisi dari ini). */
  rentang: Rentang
  /** Terapkan rentang baru — `{}` = tampilkan semua tanggal. */
  onChange: (rentang: Rentang) => void
}

export function RentangFilter({ rentang, onChange }: RentangFilterProps) {
  const [terbuka, setTerbuka] = useState(false)
  const [dari, setDari] = useState('')
  const [sampai, setSampai] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const wadahRef = useRef<HTMLDivElement>(null)
  const tombolRef = useRef<HTMLButtonElement>(null)

  const aktif = Boolean(rentang.from || rentang.to)

  /** Buka panel — draft diisi dari rentang yang sedang berlaku. */
  const buka = () => {
    setDari(rentang.from ?? '')
    setSampai(rentang.to ?? '')
    setErr(null)
    setTerbuka(true)
  }

  /**
   * Terapkan + tutup + fokus kembali ke ikon (§6.8 pola selector).
   * Validasi `errRentangTanggal` jadi jaring pengaman terakhir —
   * error sudah tampil langsung saat tanggal diubah (pencegahan).
   */
  const terapkan = (e: FormEvent) => {
    e.preventDefault()
    const errBaru = errRentangTanggal(dari, sampai)
    if (errBaru) {
      setErr(errBaru)
      return
    }
    setErr(null)
    onChange({ from: dari || undefined, to: sampai || undefined })
    setTerbuka(false)
    tombolRef.current?.focus()
  }

  /**
   * Reset (revisi 25 Des 2026): hapus filter yang terpasang →
   * tampilkan semua tanggal. Draft ikut dibersihkan (saat panel
   * dibuka lagi, draft diisi ulang dari rentang berlaku = kosong).
   * Disabled bila memang tidak ada filter aktif.
   */
  const reset = () => {
    setDari('')
    setSampai('')
    setErr(null)
    onChange({})
    setTerbuka(false)
    tombolRef.current?.focus()
  }

  // Escape menutup + fokus kembali; klik di luar menutup tanpa
  // memindahkan fokus (pointer memang di elemen lain).
  useEffect(() => {
    if (!terbuka) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTerbuka(false)
        tombolRef.current?.focus()
      }
    }
    const onDown = (e: MouseEvent) => {
      if (!wadahRef.current?.contains(e.target as Node)) setTerbuka(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
    }
  }, [terbuka])

  return (
    <div ref={wadahRef} className="relative">
      <button
        ref={tombolRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={terbuka}
        aria-label="Filter rentang tanggal"
        onClick={() => (terbuka ? setTerbuka(false) : buka())}
        className={[
          KELAS_TOMBOL,
          aktif
            ? 'bg-primary-soft text-primary'
            : 'text-ink-muted hover:bg-bg hover:text-ink',
        ].join(' ')}
      >
        {IKON_FILTER}
      </button>

      {terbuka && (
        <form
          onSubmit={terapkan}
          // Pesan validasi memakai inline error kami — jangan
          // ditimpa bubble native browser (pencegahan 25 Des 2026).
          noValidate
          role="dialog"
          aria-label="Filter rentang tanggal"
          className="absolute right-0 top-full z-20 mt-2 w-60 rounded-card border border-line bg-surface p-3 shadow-raised"
        >
          <div className="space-y-3">
            <Input
              autoFocus
              type="date"
              label="Dari"
              optional
              // Pencegahan (25 Des 2026): Dari dibatasi Sampai yang
              // sudah dipilih — picker tidak menawarkan tanggal
              // setelah Sampai; validasi live tetap menjaga ketika
              // diketik manual.
              max={sampai || undefined}
              value={dari}
              onChange={(e) => {
                setDari(e.target.value)
                setErr(errRentangTanggal(e.target.value, sampai))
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
                setErr(errRentangTanggal(dari, e.target.value))
              }}
            />
          </div>

          {err && (
            <p role="alert" className="mt-2 text-sm text-danger">
              {err}
            </p>
          )}

          <div className="mt-3 flex justify-end gap-2">
            {/* Reset (revisi 25 Des 2026): hapus filter → semua
                tanggal; disabled bila tidak ada filter aktif. */}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!aktif}
              onClick={reset}
            >
              Reset
            </Button>
            <Button type="submit" variant="secondary" size="sm">
              Terapkan
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}

export default RentangFilter
