// ============================================================
// EVOLTRA — CopyPreviousModal / O02 (UI_UX_SPEC.md §6.5,
// TECH_SPEC.md §6.5 RPC, §8.5, backlog T2-20)
//
// Kontrak:
// - `Modal variant="modal"` (§7.6): full-width sheet di mobile,
//   centered `max-w-md` di desktop (tabel §1818) — fokus-trap, Esc,
//   backdrop, tombol ✕ ditangani Modal.
// - Konten = **seluruh set dari sesi terakhir** exercise yang sama
//   (RPC `get_previous_sets` via `usePreviousSets`, keputusan D9),
//   dengan tanggal sumber selalu terlihat ("Terakhir: {tanggal}").
// - Tombol utama berlabel **Salin {n} set** (label final §6.5 —
//   bukan "Gunakan set ini"). `onSalin(sets)` mengirim preview
//   apa adanya; **mengganti seluruh set aktif** + toast +
//   penutupan modal adalah tanggung jawab pemilik (editor §8.5).
// - Peringatan **"Set saat ini akan diganti."** (D9) hanya bila
//   set aktif sudah berisi nilai.
// - State (§6.5): loading → skeleton "Mencari riwayat…"; kosong →
//   "Belum ada riwayat untuk exercise ini." + **Tutup**; error →
//   "Riwayat gagal dimuat." + **Coba lagi** / **Tutup** (retry TIDAK
//   menutup modal — editor tetap terbuka di belakang, §T2-20).
// - `bodyweight`: kolom beban menampilkan `—` (penyimpanan `0`
//   sudah dijalankan reducer `copySets`, §8.5); `weighted_bodyweight`
//   mempertahankan beban tambahan.
// ============================================================

import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { Modal } from '@/components/ui/Modal'
import { SkeletonList } from '@/components/ui/Skeleton'
import { usePreviousSets } from '@/hooks/usePreviousSets'
import { formatDateID } from '@/lib/date'
import type { Exercise, PreviousSet } from '@/types/domain'

/** Ikon riwayat kosong (EmptyState). */
const IKON_RIWAYAT = (
  <svg
    aria-hidden="true"
    className="h-10 w-10"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
    <path d="M12 7v5l3 2" />
  </svg>
)

/** Ikon peringatan D9 (kotak seru kecil). */
const IKON_PERINGATAN = (
  <svg
    aria-hidden="true"
    className="mt-0.5 h-4 w-4 shrink-0"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M12 9v4" />
    <path d="M12 17h.01" />
    <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
  </svg>
)

const KELAS_HEADER = 'border-b border-line px-3 py-2 text-sm font-medium text-ink-muted'
const KELAS_SEL = 'px-3 py-2 text-sm text-ink'

export interface CopyPreviousModalProps {
  open: boolean
  /** Exercise pada kartu yang memicu — null saat modal tertutup. */
  exercise: Exercise | null
  /** Set aktif sudah berisi nilai → tampilkan peringatan D9. */
  adaNilaiAktif: boolean
  /** Salin seluruh set hasil preview (mengganti set aktif, D9). */
  onSalin: (sets: PreviousSet[]) => void
  /** Tutup tanpa menyalin (Batal/Esc/backdrop/✕ — §7.6). */
  onClose: () => void
}

export function CopyPreviousModal({
  open,
  exercise,
  adaNilaiAktif,
  onSalin,
  onClose,
}: CopyPreviousModalProps) {
  // Fetch hanya saat modal terbuka (§8.4: dipanggil saat dibuka).
  const riwayat = usePreviousSets(open && exercise ? exercise.id : null)
  const sets = riwayat.data ?? []
  const adaData = sets.length > 0
  const tanggal = sets[0]?.workoutDate
  const bodyweight = exercise?.trackingType === 'bodyweight'

  const isi = () => {
    if (riwayat.loading) {
      return (
        <div aria-busy="true">
          <p className="mb-3 text-sm text-ink-muted">Mencari riwayat…</p>
          <SkeletonList loading count={3} />
        </div>
      )
    }

    if (riwayat.error) {
      return (
        <ErrorState
          title="Riwayat gagal dimuat."
          message={riwayat.error.userMessage}
          onRetry={riwayat.refetch}
          retryLabel="Coba lagi"
          action={{ label: 'Tutup', onClick: onClose }}
        />
      )
    }

    if (!adaData) {
      return (
        <EmptyState
          icon={IKON_RIWAYAT}
          title="Belum ada riwayat untuk exercise ini"
          description="Catat set pertama Anda secara manual."
          action={{ label: 'Tutup', onClick: onClose }}
        />
      )
    }

    return (
      <>
        <p className="mb-1 text-sm font-medium text-ink">{exercise?.name}</p>
        <p className="mb-3 text-sm text-ink-muted">
          Terakhir: {tanggal ? formatDateID(tanggal) : ''}
        </p>

        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th scope="col" className={`${KELAS_HEADER} w-14 text-center`}>
                Set
              </th>
              <th scope="col" className={KELAS_HEADER}>
                Reps
              </th>
              <th scope="col" className={KELAS_HEADER}>
                Beban (kg)
              </th>
            </tr>
          </thead>
          <tbody>
            {sets.map((set) => (
              <tr key={set.setNumber} className="border-b border-line last:border-0">
                <td className={`${KELAS_SEL} text-center`}>{set.setNumber}</td>
                <td className={KELAS_SEL}>{set.reps}</td>
                <td className={KELAS_SEL}>{bodyweight ? '—' : set.weight}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Peringatan D9 — hanya bila set aktif sudah berisi nilai
            (pengguna bisa kehilangan input tanpa sengaja). */}
        {adaNilaiAktif && (
          <p className="mt-3 flex items-start gap-2 rounded-control border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-ink">
            {IKON_PERINGATAN}
            <span>Set saat ini akan diganti.</span>
          </p>
        )}
      </>
    )
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Salin dari sesi sebelumnya"
      variant="modal"
      // Saat kosong/error aksi sudah ada di konten (Tutup / Coba
      // lagi); footer Salin hanya relevan bila ada preview.
      footer={
        adaData && !riwayat.loading && !riwayat.error ? (
          <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
            <Button variant="secondary" onClick={onClose} className="w-full md:w-auto">
              Batal
            </Button>
            <Button
              variant="primary"
              onClick={() => onSalin(sets)}
              className="w-full md:w-auto"
            >
              Salin {sets.length} set
            </Button>
          </div>
        ) : null
      }
    >
      {isi()}
    </Modal>
  )
}

export default CopyPreviousModal
