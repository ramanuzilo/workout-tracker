// ============================================================
// EVOLTRA — ExerciseListPage / Exercise Library
// (UI_UX_SPEC.md §6.12 P10, TECH_SPEC.md §8.1, backlog T2-03)
//
// Satu tempat melihat seluruh gerakan (bawaan + milik sendiri).
//
// Aturan §6.12 yang dipegang:
// - header SELALU menyebut total & jumlah milik saya; filter hanya
//   memengaruhi daftar, bukan angka header → dua query terpisah
//   (hitungan tanpa filter, daftar dengan filter)
// - h1 = "Exercise" (wireframe + tabel elemen §6.12)
// - back → `/profile` (tujuan aman)
// - autofocus pencarian hanya di desktop; mobile tidak dipaksa
//   membuka keyboard
// - built-in TIDAK punya menu aksi; badge "Bawaan" + helper yang
//   menjelaskan (bukan tombol yang gagal)
// - error memuat = BANNER "Daftar exercise gagal dimuat." + Coba
//   lagi (bukan kartu ErrorState, §6.12 state)
//
// Tombol **Tambah Exercise** sudah dirender sejak T2-03 dalam
// keadaan disabled + helper jujur: form O07 baru ada di T2-05
// (keputusan user) — tidak ada CTA yang menjanjikan hal yang belum
// ada.
// ============================================================

import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Banner } from '@/components/ui/Banner'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Input'
import { Skeleton, SkeletonList } from '@/components/ui/Skeleton'
import { useExercises } from '@/hooks/useExercises'
import type { ExerciseOwnership } from './api'
import { ExerciseListItem } from './components/ExerciseListItem'

/** Chip filter kepemilikan — satu aktif (§6.12). */
const FILTER: ReadonlyArray<{ value: ExerciseOwnership; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'builtin', label: 'Bawaan' },
  { value: 'custom', label: 'Milik saya' },
]

// Helper tombol Tambah: satu per tampilan (mobile / desktop) agar
// tidak ada id ganda; keduanya menampilkan teks yang sama.
const HELPER_TAMBAH = 'Form tambah exercise belum tersedia.'
const HELPER_MOBILE = 'tambah-exercise-helper'
const HELPER_DESKTOP = 'tambah-exercise-helper-desktop'
/** Empty state memakai keduanya — hanya satu yang terlihat per breakpoint. */
const DESKRIPSI_TAMBAH = `${HELPER_MOBILE} ${HELPER_DESKTOP}`

const IKON_KEMBALI = (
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
    <path d="M19 12H5M12 19l-7-7 7-7" />
  </svg>
)

const CHIP_CLASSES = [
  'shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-medium transition-colors',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
].join(' ')

export function ExerciseListPage() {
  const [search, setSearch] = useState('')
  const [ownership, setOwnership] = useState<ExerciseOwnership>('all')
  const searchRef = useRef<HTMLInputElement>(null)

  // Hitungan SELURUH data (tanpa filter) — header tidak boleh
  // berubah saat pencarian/filter berubah (§6.12).
  const hitung = useExercises()
  // Daftar sesuai pencarian + filter kepemilikan.
  const daftar = useExercises({ search: search || undefined, ownership })

  // Autofocus hanya di desktop (min-width 768 px); di jsdom/mobile
  // matchMedia tidak ada → tidak ada pemaksaan keyboard (§6.12).
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    if (window.matchMedia('(min-width: 768px)').matches) searchRef.current?.focus()
  }, [])

  const error = daftar.error ?? hitung.error
  const refetchBersama = () => {
    hitung.refetch()
    daftar.refetch()
  }

  const resetFilter = () => {
    setSearch('')
    setOwnership('all')
  }

  /** Area daftar: loading → skeleton; kosong → empty state; ada → list. */
  const isiDaftar = () => {
    if (daftar.data === null) {
      // Error sudah diwakili banner di atas; jangan tampilkan
      // skeleton yang tidak akan pernah selesai.
      if (daftar.error) return null
      return <SkeletonList loading={daftar.loading} count={5} />
    }

    if (daftar.data.length === 0) {
      // "Milik saya" kosong (tanpa pencarian) → ajakan menambah (§6.12).
      if (ownership === 'custom' && search.trim() === '') {
        return (
          <EmptyState
            title="Belum ada exercise milik Anda"
            description="Tambahkan gerakan yang tidak ada di katalog bawaan."
            action={{
              label: 'Tambah Exercise',
              onClick: () => undefined,
              disabled: true,
              describedBy: DESKRIPSI_TAMBAH,
            }}
          />
        )
      }

      // Kombinasi pencarian/filter aktif → jelaskan + jalan keluar.
      return (
        <EmptyState
          title="Exercise tidak ditemukan"
          description="Coba kata kunci lain atau ubah filter."
          action={{ label: 'Reset filter', onClick: resetFilter }}
        />
      )
    }

    const adaBawaan = daftar.data.some((exercise) => !exercise.isCustom)
    return (
      <>
        <ul
          aria-label="Daftar exercise"
          className="overflow-hidden rounded-card border border-line bg-surface"
        >
          {daftar.data.map((exercise) => (
            <ExerciseListItem key={exercise.id} exercise={exercise} />
          ))}
        </ul>

        {adaBawaan && (
          <p className="mt-3 text-xs text-ink-muted">
            Exercise bawaan tidak dapat diubah atau dihapus.
          </p>
        )}
      </>
    )
  }

  return (
    <>
      <header className="mb-4">
        <div className="flex items-start gap-2">
          <Link
            to="/profile"
            aria-label="Kembali"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-ink transition-colors hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
          >
            {IKON_KEMBALI}
          </Link>

          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold text-ink">Exercise</h1>
            {hitung.data !== null ? (
              <p className="text-sm text-ink-muted">
                {hitung.data.length} exercise ·{' '}
                {hitung.data.filter((exercise) => exercise.isCustom).length} milik saya
              </p>
            ) : hitung.error ? null : (
              <Skeleton className="mt-1 h-4 w-40 rounded-full" />
            )}
          </div>

          {/* Tambah — desktop: tombol di header (§6.12). */}
          <div className="hidden shrink-0 flex-col items-end gap-1 md:flex">
            <Button disabled aria-describedby={HELPER_DESKTOP}>
              Tambah Exercise
            </Button>
            <p id={HELPER_DESKTOP} className="text-xs text-ink-muted">
              {HELPER_TAMBAH}
            </p>
          </div>
        </div>
      </header>

      {/* Pencarian + filter dalam satu baris di bawah header (§6.12
          desktop); menumpuk di mobile. */}
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end">
        <div className="min-w-0 flex-1">
          <Input
            ref={searchRef}
            label="Cari exercise"
            type="search"
            placeholder="Cari exercise..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            autoComplete="off"
          />
        </div>

        <div
          role="group"
          aria-label="Filter kepemilikan"
          className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 md:mx-0 md:shrink-0 md:pb-0"
        >
          {FILTER.map((filter) => {
            const aktif = ownership === filter.value
            return (
              <button
                key={filter.value}
                type="button"
                aria-pressed={aktif}
                onClick={() => setOwnership(filter.value)}
                className={[CHIP_CLASSES, aktif ? 'border-primary bg-primary-soft text-ink' : 'border-line bg-surface text-ink-muted hover:text-ink'].join(' ')}
              >
                {filter.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Tambah — mobile: full width di bawah chip (§6.12). */}
      <div className="mb-4 md:hidden">
        <Button disabled aria-describedby={HELPER_MOBILE} className="w-full">
          Tambah Exercise
        </Button>
        <p id={HELPER_MOBILE} className="mt-1 text-xs text-ink-muted">
          {HELPER_TAMBAH}
        </p>
      </div>

      {/* Error memuat = banner + Coba lagi (§6.12 state), bukan kartu. */}
      {error && (
        <div className="mb-4">
          <Banner action={{ label: 'Coba lagi', onClick: refetchBersama }}>
            Daftar exercise gagal dimuat.
          </Banner>
        </div>
      )}

      {isiDaftar()}
    </>
  )
}

export default ExerciseListPage
