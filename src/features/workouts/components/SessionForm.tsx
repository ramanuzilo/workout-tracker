// ============================================================
// EVOLTRA — SessionForm (UI_UX_SPEC.md §6.3 "Info sesi" +
// "Default & asumsi" + "Validasi & error", TECH_SPEC.md §9.3,
// §8.8, backlog T2-11)
//
// Bagian header editor: nama sesi (`maxLength` 100), tanggal
// (`type="date"`), catatan opsional di balik disclosure
// `▸ Tambah catatan (opsional)` (textarea 3 baris, §6.3).
//
// Kontrak yang dipegang:
// - nama & tanggal WAJIB, catatan opsional (§6.3); validasi memakai
//   `validateSessionName`/`validateWorkoutDate` (T2-08, satu
//   sumber pesan) — "Tanggal tidak valid." menolak tanggal mustahil
//   maupun kosong (acceptance T2-11).
// - Error inline di bawah field lewat `Input`/`Textarea`
//   (`role="alert"`, `aria-invalid`, `aria-describedby`, §9.3);
//   label selalu terhubung (`htmlFor`).
// - Timing §7.3: format divalidasi saat **blur**, kelengkapan saat
//   **submit**; error hilang saat pengguna memperbaiki.
// - Submit salah → fokus + `scrollIntoView` ke field pertama yang
//   salah (§8.8 "Nama kosong → fokus ke nama"); input TIDAK
//   dihapus saat gagal (§8.8).
// - Submit benar → `onValidSubmit` (T2-16 menyimpan workout).
//   Form punya `id="session-form"` agar tombol simpan di header/
//   sticky bar (di luar form) dapat memakai atribut `form`.
// - `noValidate` — validasi selalu milik aplikasi, bukan browser.
// ============================================================

import { useRef, useState, type FormEvent, type FocusEvent } from 'react'
import { Input, Textarea } from '@/components/ui/Input'
import { MAX_NAME, validateSessionName, validateWorkoutDate } from '@/lib/validation'

/** Patch parsial — halaman meneruskannya ke reducer editor (§8.5). */
export interface SessionFormPatch {
  name?: string
  workoutDate?: string
  notes?: string
}

export interface SessionFormProps {
  name: string
  workoutDate: string
  notes: string
  onChange: (patch: SessionFormPatch) => void
  /** Dipanggil saat seluruh field valid — T2-16 menyimpan workout. */
  onValidSubmit?: () => void
}

type ErrState = { name: string | null; workoutDate: string | null }

const IKON_CHEVRON = (
  <svg
    aria-hidden="true"
    className="h-4 w-4 shrink-0"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M9 6l6 6-6 6" />
  </svg>
)

export function SessionForm({
  name,
  workoutDate,
  notes,
  onChange,
  onValidSubmit,
}: SessionFormProps) {
  const [err, setErr] = useState<ErrState>({ name: null, workoutDate: null })
  // 'auto': disclosure terbuka otomatis bila catatan sudah terisi
  // (draft dipulihkan T2-14 / data edit T2-17); tombol tetap bisa
  // menutup ('tutup') atau membuka ('buka') secara eksplisit.
  const [stateCatatan, setStateCatatan] = useState<'auto' | 'buka' | 'tutup'>('auto')

  const namaRef = useRef<HTMLInputElement>(null)
  const tanggalRef = useRef<HTMLInputElement>(null)

  const catatanTerbuka =
    stateCatatan === 'auto' ? notes.trim() !== '' : stateCatatan === 'buka'

  const fokusPertamaSalah = (field: 'name' | 'workoutDate') => {
    const el = field === 'name' ? namaRef.current : tanggalRef.current
    el?.focus()
    // §7.3: scroll into view (opsional di jsdom → optional call).
    el?.scrollIntoView?.({ block: 'center' })
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const errName = validateSessionName(name)
    const errTanggal = validateWorkoutDate(workoutDate)
    setErr({ name: errName, workoutDate: errTanggal })

    // Fokus ke field pertama yang salah (§8.8); urut nama → tanggal.
    if (errName) {
      fokusPertamaSalah('name')
      return
    }
    if (errTanggal) {
      fokusPertamaSalah('workoutDate')
      return
    }
    onValidSubmit?.()
  }

  // Blur = sudah disentuh → validasi format (nilai non-kosong saja;
  // kelengkapan menunggu submit, §7.3).
  const blurNama = (event: FocusEvent<HTMLInputElement>) => {
    if (event.target.value === '') return
    setErr((prev) => ({ ...prev, name: validateSessionName(event.target.value) }))
  }
  const blurTanggal = (event: FocusEvent<HTMLInputElement>) => {
    if (event.target.value === '') return
    setErr((prev) => ({ ...prev, workoutDate: validateWorkoutDate(event.target.value) }))
  }

  const ketikNama = (value: string) => {
    onChange({ name: value })
    // Error hilang saat pengguna memperbaiki (§7.3).
    if (err.name) setErr((prev) => ({ ...prev, name: validateSessionName(value) }))
  }
  const ketikTanggal = (value: string) => {
    onChange({ workoutDate: value })
    if (err.workoutDate) {
      setErr((prev) => ({ ...prev, workoutDate: validateWorkoutDate(value) }))
    }
  }

  const toggleCatatan = () => {
    setStateCatatan(catatanTerbuka ? 'tutup' : 'buka')
  }

  return (
    <form
      id="session-form"
      noValidate
      onSubmit={submit}
      className="mb-4 rounded-card border border-line bg-surface p-4"
    >
      {/* Desktop: nama & tanggal sejajar (wireframe §6.3); mobile menumpuk. */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Input
          ref={namaRef}
          label="Nama workout"
          // Revisi T4-12 #4: klarifikasi istilah — peserta test
          // mengira 1 workout = 1 exercise sehingga membuat 3 workout.
          helper="Satu workout = satu sesi latihan (mis. Push Day) yang bisa memuat banyak exercise."
          value={name}
          onChange={(event) => ketikNama(event.target.value)}
          onBlur={blurNama}
          error={err.name ?? undefined}
          maxLength={MAX_NAME}
          autoComplete="off"
        />
        <Input
          ref={tanggalRef}
          label="Tanggal"
          type="date"
          value={workoutDate}
          onChange={(event) => ketikTanggal(event.target.value)}
          onBlur={blurTanggal}
          error={err.workoutDate ?? undefined}
        />
      </div>

      {/* Catatan — disclosure ▸ agar form tidak terasa panjang (§6.3). */}
      <div className="mt-3">
        <button
          type="button"
          onClick={toggleCatatan}
          aria-expanded={catatanTerbuka}
          aria-controls="session-form-catatan"
          className={[
            // min-h-touch: toggle catatan → target sentuh ≥44 px
            // (spec §12.1, audit T4-05; sebelumnya 36 px).
            'flex min-h-touch items-center gap-1 rounded-control px-1 py-2 text-sm font-medium text-ink-muted',
            'transition-colors hover:text-ink',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
          ].join(' ')}
        >
          <span
            className={`transition-transform ${catatanTerbuka ? 'rotate-90' : ''}`}
            aria-hidden="true"
          >
            {IKON_CHEVRON}
          </span>
          Tambah catatan (opsional)
        </button>

        {catatanTerbuka && (
          <div id="session-form-catatan" className="mt-1">
            <Textarea
              label="Catatan"
              optional
              rows={3}
              value={notes}
              onChange={(event) => onChange({ notes: event.target.value })}
              placeholder="Mis. cardio ringan, PR squat, dll."
            />
          </div>
        )}
      </div>
    </form>
  )
}

export default SessionForm
