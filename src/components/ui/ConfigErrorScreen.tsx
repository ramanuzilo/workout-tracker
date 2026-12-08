import type { ReactNode } from 'react'

/**
 * Layar pesan gagal-muat (backlog T1-03).
 *
 * Dipakai dalam dua situasi:
 *   1. Environment `VITE_*` belum diisi — menampilkan daftar variabel hilang.
 *   2. Aplikasi gagal dimuat setelah env valid — tanpa variabel, karena
 *      penyebabnya bukan konfigurasi.
 *
 * Pesan selalu bisa ditindaklanjuti pengguna dan tidak pernah menampilkan
 * stack trace atau detail teknis mentah.
 */

type Props = {
  title: string
  description: ReactNode
  /** Nama variabel environment yang belum diisi; kosong bila bukan masalah env. */
  missing?: readonly string[]
  /** Langkah perbaikan. */
  hint: ReactNode
}

export default function ConfigErrorScreen({
  title,
  description,
  missing = [],
  hint,
}: Props) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-bg px-6 text-center">
      <h1 className="m-0 text-2xl font-bold text-ink">{title}</h1>

      <p className="m-0 max-w-prose text-base text-ink-muted">{description}</p>

      {missing.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {missing.map((name) => (
            <li
              key={name}
              className="rounded-control border border-line-strong bg-surface px-3 py-2 font-mono text-sm text-ink"
            >
              {name}
            </li>
          ))}
        </ul>
      )}

      <p className="m-0 max-w-prose text-sm text-ink-muted">{hint}</p>
    </main>
  )
}
