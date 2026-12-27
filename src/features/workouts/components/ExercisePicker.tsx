// ============================================================
// EVOLTRA — ExercisePicker / O01 (UI_UX_SPEC.md §6.4,
// TECH_SPEC.md §3.1 pohon file, §8.4 useExercises)
//
// Kontrak:
// - sheet mobile (drag handle) / modal desktop max-w-lg 80vh lewat
//   `Modal variant="sheet"` — fokus-trap, Esc, backdrop, tombol ✕,
//   swipe-down, dan fokus kembali ke pemicu ditangani Modal (§7.6).
// - daftar = exercise bawaan + custom milik pengguna; visibilitas
//   dibatasi RLS di lapis data (T2-01), bukan di sini.
// - pilih → tutup + panggil `onSelect`. Penambahan ke draft, toast
//   "X ditambahkan", dan pindah fokus ke input reps adalah tanggung
//   jawab editor workout (T2-10/T2-12, §6.4 "Interaksi tambah").
// - Tidak ada form create/edit di dalam picker; pengelolaan ada di
//   Exercise Library `/exercises` yang ditautkan di bawah daftar
//   (§6.4). Tautan membuka tab baru (`rel="noopener"`); bila tab
//   baru diblokir → navigasi tab yang sama — draft tetap dipulihkan
//   oleh draft storage saat kembali (T2-14).
// - Pencarian di-debounce 300 ms oleh useExercises (§8.4); perubahan
//   chip kategori langsung memicu fetch ulang.
// - Dipakai ulang halaman Progress (T3-07, §6.8) dengan
//   `title="Pilih exercise"` — isi daftar & perilaku sama, hanya
//   judul dialog yang berbeda.
// ============================================================

import { useEffect, useId, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import { useHref, useNavigate } from 'react-router-dom'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { SkeletonList } from '@/components/ui/Skeleton'
import { useExercises } from '@/hooks/useExercises'
import type { Exercise, ExerciseCategory } from '@/types/domain'
import { LABEL_KATEGORI, LABEL_TRACKING } from '@/features/exercises/labels'

type KategoriPilihan = 'all' | ExerciseCategory

/** Chip filter kategori — hanya satu aktif (§6.4). */
const FILTER: ReadonlyArray<{ value: KategoriPilihan; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'weight_training', label: LABEL_KATEGORI.weight_training },
  { value: 'calisthenics', label: LABEL_KATEGORI.calisthenics },
]

const IKON_CARI = (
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
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
)

const IKON_TAMBAH = (
  <svg
    aria-hidden="true"
    className="h-5 w-5"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
  >
    <path d="M12 5v14M5 12h14" />
  </svg>
)

export interface ExercisePickerProps {
  open: boolean
  onClose: () => void
  /** Satu exercise dipilih — picker sudah menutup diri sebelumnya. */
  onSelect: (exercise: Exercise) => void
  /**
   * Judul dialog (§7.6 — juga accessible name). Default "Tambah
   * Exercise" (O01 editor); Progress memakai "Pilih exercise"
   * (§6.8) tanpa mengubah isi daftar.
   */
  title?: string
  /** id exercise yang sudah ada di sesi → catatan halus (§6.4). */
  usedExerciseIds?: string[]
  /**
   * Picker akan pindah route di tab yang sama (fallback saat tab
   * baru diblokir). Pemilik (editor) boleh menunda aksi lewat
   * guard O05 bila ada perubahan belum disimpan (T2-15, §8.9
   * "memilih item navigasi"). Tanpa prop → navigasi langsung.
   */
  onMintaNavigasi?: (lakukan: () => void) => void
  /**
   * Pemisahan dua kelompok (revisi T4-12 #7, §6.8 — hanya
   * Progress): set ID exercise yang PERNAH dilakukan. Bila diisi
   * DAN hasil filter terbagi dua kelompok → daftar tampil dua
   * seksi berlabel "Pernah dilakukan" / "Belum pernah dilakukan".
   * Selainnya (tanpa prop — O01 editor; semua pernah; semua
   * belum) → daftar tunggal A–Z seperti biasa.
   */
  kelompokPernah?: ReadonlySet<string> | null
}

export function ExercisePicker({
  open,
  onClose,
  onSelect,
  title = 'Tambah Exercise',
  usedExerciseIds = [],
  onMintaNavigasi,
  kelompokPernah = null,
}: ExercisePickerProps) {
  const navigate = useNavigate()
  const hrefExercise = useHref('/exercises')
  // Label seksi kelompok (revisi T4-12 #7) — useId di level
  // komponen (rules hooks: tidak boleh di dalam percabangan).
  const idPernah = useId()
  const idBelum = useId()

  const [search, setSearch] = useState('')
  const [kategori, setKategori] = useState<KategoriPilihan>('all')
  const searchRef = useRef<HTMLInputElement>(null)

  const { data, loading, error, refetch } = useExercises({
    search: search || undefined,
    category: kategori === 'all' ? undefined : kategori,
  })

  // Picker dimulai bersih setiap dibuka: pencarian & filter lama
  // tidak ikut membawa state dari sesi sebelumnya.
  useEffect(() => {
    if (!open) return
    setSearch('')
    setKategori('all')
  }, [open])

  /**
   * Buka `/exercises` di tab baru. `noopener` lewat properti `opener`
   * (bukan fitur string): Chrome mengembalikan `null` dari `window.open`
   * saat `noopener` diminta, sehingga deteksi "tab diblokir" jadi salah.
   */
  const bukaExercise = (): void => {
    const tab = window.open(hrefExercise, '_blank')
    if (tab) {
      tab.opener = null
      return
    }
    // Tab diblokir → tetap di tab yang sama (draft dipulihkan
    // T2-14); guard O05 bila ada perubahan (T2-15).
    const pindah = () => navigate('/exercises')
    if (onMintaNavigasi) onMintaNavigasi(pindah)
    else pindah()
  }

  const onKelolaClick = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    // Klik dengan modifier/mouse tengah → biarkan perilaku bawaan
    // anchor (sudah tab baru + rel noopener).
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return
    }
    event.preventDefault()
    bukaExercise()
  }

  const pilih = (exercise: Exercise): void => {
    onSelect(exercise)
    onClose()
  }

  const isiDaftar = () => {
    // Error lebih dulu: pengguna selalu diberi jalan keluar "Coba lagi"
    // (§11.1 #2, §11.5).
    if (error) {
      return (
        <ErrorState
          title="Daftar exercise gagal dimuat."
          message={error.userMessage}
          onRetry={refetch}
          retryLabel="Coba lagi"
        />
      )
    }

    // Skeleton 5 baris (§6.4 "Loading awal"); data lama (bila ada)
    // tetap ditampilkan agar tidak berkedip (§11.3).
    if (loading && (!data || data.length === 0)) {
      return <SkeletonList loading count={5} />
    }

    if (data && data.length === 0) {
      const deskripsi =
        kategori === 'all'
          ? 'Coba kata kunci lain atau ubah filter.'
          : `Tidak ada hasil pada filter ${LABEL_KATEGORI[kategori]}. Coba kata kunci lain atau ubah filter.`
      return (
        <EmptyState
          icon={IKON_CARI}
          title="Exercise tidak ditemukan"
          description={deskripsi}
          action={{ label: 'Tambah exercise baru', onClick: bukaExercise }}
        />
      )
    }

    const usedSet = new Set(usedExerciseIds)
    const daftar = data ?? []

    const renderItem = (exercise: Exercise) => {
      const sudahAda = usedSet.has(exercise.id)
      return (
        <li key={exercise.id}>
          <button
            type="button"
            onClick={() => pilih(exercise)}
            className={[
              'flex w-full items-center gap-3 rounded-card border border-line bg-surface px-3 py-3',
              'text-left transition-colors hover:bg-primary-soft',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
            ].join(' ')}
          >
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-semibold text-ink">{exercise.name}</span>
                {exercise.isCustom && (
                  <span className="rounded-full border border-line bg-primary-soft px-2 py-0.5 text-xs font-medium text-ink">
                    Milik saya
                  </span>
                )}
              </span>
              <span className="mt-1 block text-sm text-ink-muted">
                {LABEL_KATEGORI[exercise.category]} · {LABEL_TRACKING[exercise.trackingType]}
              </span>
              {sudahAda && (
                <span className="mt-1 block text-xs text-ink-muted">
                  Sudah ada di sesi ini
                </span>
              )}
            </span>
            {/* Ikon + dekoratif: seluruh baris adalah satu tombol
                yang sama (menambah & menutup, §6.4). */}
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary"
            >
              {IKON_TAMBAH}
            </span>
          </button>
        </li>
      )
    }

    // Revisi T4-12 #7 (§6.8, keputusan user): dua seksi berlabel
    // HANYA bila prop dikirim DAN hasil terbagi dua kelompok —
    // semua pernah / semua belum (mis. pengguna baru) → daftar
    // tunggal tanpa label (label penuh atas daftar seragam = noise).
    // Urutan dalam kelompok mengikuti data (A–Z, §6.3).
    const pernah = kelompokPernah ? daftar.filter((e) => kelompokPernah.has(e.id)) : []
    const belum = kelompokPernah ? daftar.filter((e) => !kelompokPernah.has(e.id)) : []

    if (pernah.length === 0 || belum.length === 0) {
      return (
        <ul className="space-y-2" aria-label="Daftar exercise">
          {daftar.map(renderItem)}
        </ul>
      )
    }

    return (
      <div className="space-y-4">
        <section aria-labelledby={idPernah}>
          <h3 id={idPernah} className="mb-2 text-sm font-semibold text-ink-muted">
            Pernah dilakukan
          </h3>
          <ul className="space-y-2" aria-labelledby={idPernah}>
            {pernah.map(renderItem)}
          </ul>
        </section>
        <section aria-labelledby={idBelum}>
          <h3 id={idBelum} className="mb-2 text-sm font-semibold text-ink-muted">
            Belum pernah dilakukan
          </h3>
          <ul className="space-y-2" aria-labelledby={idBelum}>
            {belum.map(renderItem)}
          </ul>
        </section>
      </div>
    )
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      variant="sheet"
      initialFocusRef={searchRef}
      // Desktop: modal max-w-lg, tinggi maksimal 80vh (§6.4).
      desktopWidth="lg"
      className="md:max-h-[80dvh]"
      footer={
        <a
          href={hrefExercise}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onKelolaClick}
          className={[
            'inline-flex min-h-touch items-center justify-center gap-2 rounded-control px-4 text-sm font-medium',
            'text-primary transition-colors hover:bg-primary-soft active:bg-primary-soft',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
          ].join(' ')}
        >
          Kelola exercise →
        </a>
      }
    >
      <div className="flex flex-col gap-3">
        <Input
          ref={searchRef}
          label="Cari exercise"
          type="search"
          placeholder="Cari exercise..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          autoComplete="off"
        />

        <div
          role="group"
          aria-label="Filter kategori"
          className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
        >
          {FILTER.map((filter) => {
            const aktif = kategori === filter.value
            return (
              <button
                key={filter.value}
                type="button"
                aria-pressed={aktif}
                onClick={() => setKategori(filter.value)}
                className={[
                  'shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-medium transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
                  aktif
                    ? 'border-primary bg-primary-soft text-ink'
                    : 'border-line bg-surface text-ink-muted hover:text-ink',
                ].join(' ')}
              >
                {filter.label}
              </button>
            )
          })}
        </div>

        {isiDaftar()}
      </div>
    </Modal>
  )
}

export default ExercisePicker
