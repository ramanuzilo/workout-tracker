// ============================================================
// EVOLTRA — HistoryPage (UI_UX_SPEC.md §6.7 P06, D11,
// TECH_SPEC.md §8.1, backlog T3-02)
//
// Tujuan §6.7: menemukan sesi lama dengan cepat — primary action
// membuka detail (tanpa tombol primary global).
//
// Yang dipegang (acceptance T3-02):
// - daftar terurut tanggal terbaru, dikelompokkan per bulan dengan
//   label (D11: "Desember 2026"; casing uppercase via CSS)
// - volume `N/A` bila tanpa external load (item `HistoryItem`)
// - pagination MENAMBAH data tanpa menghapus yang sudah ada —
//   halaman disimpan kumulatif di state lokal; offset = jumlah yang
//   sudah tampil sehingga gagal muat tidak melewatkan halaman
// - empty total: **"Belum ada riwayat"** + **Mulai Workout**
// - error memuat: banner + **Coba lagi** (§6.7 state); gagal saat
//   memuat lebih banyak: teks "Gagal memuat. Coba lagi." di bawah
//   daftar (§6.7 pagination)
// - skeleton awal 4 kartu (§11.3, gate 300 ms via SkeletonList)
// - tombol **Muat lebih banyak** bila `hasMore`; habis → teks
//   "Semua workout sudah ditampilkan."
//
// Filter tanggal (7/30/90/Kustom) adalah T3-03 — halaman ini
// berfungsi penuh tanpa filter (keputusan di backlog).
// ============================================================

import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Banner } from '@/components/ui/Banner'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { SkeletonList } from '@/components/ui/Skeleton'
import { useHistory } from '@/hooks/useHistory'
import { formatMonthID } from '@/lib/date'
import type { ListSessionsResult } from '@/features/history/api'
import type { SessionSummary } from '@/types/domain'
import { HistoryItem } from './components/HistoryItem'

/** Ukuran halaman — default §6.6 (30). */
const HAL = 30

interface GrupBulan {
  /** `YYYY-MM` — kunci stabil supaya halaman baru merge mulus. */
  key: string
  label: string
  items: SessionSummary[]
}

/**
 * Daftar terurut `workout_date` desc → kelompok per bulan (D11).
 * Karena data sudah terurut, cukup scan linear sekali jalan.
 */
function kelompokPerBulan(items: SessionSummary[]): GrupBulan[] {
  const grup: GrupBulan[] = []
  for (const s of items) {
    const key = s.workoutDate.slice(0, 7)
    const akhir = grup[grup.length - 1]
    if (akhir?.key === key) {
      akhir.items.push(s)
    } else {
      grup.push({ key, label: formatMonthID(s.workoutDate), items: [s] })
    }
  }
  return grup
}

export function HistoryPage() {
  const navigate = useNavigate()

  // Akumulasi halaman: halaman pertama mengganti, halaman
  // berikutnya menambah — tidak ada data yang hilang saat pagination.
  const [daftar, setDaftar] = useState<SessionSummary[]>([])
  const [offset, setOffset] = useState(0)

  const { data, loading, error, refetch } = useHistory({ limit: HAL, offset })

  // Terima objek data BARU saja (identitas berbeda dari yang sudah
  // diproses): render ulang dengan objek lama tidak menggandakan
  // baris, dan retry setelah gagal tetap menambah hasil baru.
  const dataDiproses = useRef<ListSessionsResult | null>(null)
  useEffect(() => {
    if (!data || dataDiproses.current === data) return
    dataDiproses.current = data
    setDaftar((prev) => {
      if (offset === 0) return data.items
      const sudah = new Set(prev.map((s) => s.id))
      return [...prev, ...data.items.filter((s) => !sudah.has(s.id))]
    })
  }, [data, offset])

  const memuatAwal = loading && daftar.length === 0
  const memuatLebih = loading && daftar.length > 0
  const errorAwal = error !== null && daftar.length === 0
  const errorLebih = error !== null && daftar.length > 0
  const hasMore = data?.hasMore ?? false
  const kosong = !memuatAwal && !errorAwal && daftar.length === 0

  // Offset = jumlah yang sudah tampil: fetch berikutnya melanjutkan
  // persis dari situ (gagal pun, klik ulang tidak melewatkan halaman).
  const muatLebih = () => setOffset(daftar.length)

  return (
    <>
      <header className="mb-4">
        <h1 className="text-xl font-bold text-ink">History</h1>
      </header>

      {/* Error memuat (§6.7 state): banner pesan ramah + Coba lagi. */}
      {errorAwal && error && (
        <div className="mb-4">
          <Banner action={{ label: 'Coba lagi', onClick: refetch }}>
            {error.userMessage}
          </Banner>
        </div>
      )}

      {/* Loading awal: 4 skeleton kartu (§11.3; filter skeleton
          menyusul bersama filter di T3-03). */}
      {memuatAwal && <SkeletonList loading={memuatAwal} count={4} />}

      {/* Empty total (§6.7 state): tanpa workout sama sekali. */}
      {kosong && (
        <EmptyState
          title="Belum ada riwayat"
          description="Workout yang Anda simpan akan muncul di sini."
          action={{
            label: 'Mulai Workout',
            onClick: () => navigate('/workout/new'),
          }}
        />
      )}

      {daftar.length > 0 && (
        <div className="space-y-6">
          {kelompokPerBulan(daftar).map((grup) => (
            <section key={grup.key} aria-label={grup.label}>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                {grup.label}
              </h2>
              <ul className="space-y-3">
                {grup.items.map((s) => (
                  <HistoryItem key={s.id} session={s} />
                ))}
              </ul>
            </section>
          ))}

          {/* Pagination §6.7: gagal → teks + Coba lagi; masih ada →
              tombol (disabled + "Memuat…" saat proses); habis →
              teks kecil tanpa tombol. */}
          <div className="pb-2 text-center">
            {errorLebih ? (
              <p className="text-sm text-ink-muted">
                Gagal memuat.{' '}
                <Button variant="ghost" size="sm" onClick={refetch}>
                  Coba lagi
                </Button>
              </p>
            ) : hasMore ? (
              <Button
                variant="secondary"
                size="lg"
                className="w-full sm:w-auto"
                loading={memuatLebih}
                onClick={muatLebih}
              >
                {memuatLebih ? 'Memuat…' : 'Muat lebih banyak'}
              </Button>
            ) : (
              <p className="text-sm text-ink-muted">
                Semua workout sudah ditampilkan.
              </p>
            )}
          </div>
        </div>
      )}
    </>
  )
}

export default HistoryPage
