// ============================================================
// EVOLTRA — AppError dan pemetaan error (TECH_SPEC.md §6.7)
//
// Aturan UI: hanya `AppError.userMessage` yang ditampilkan ke pengguna.
// Detail teknis tidak pernah masuk `userMessage`; ia disimpan di
// `cause` dan dicatat lewat `console.error` hanya di development
// (TECH_SPEC.md §6.7, paragraf penutup).
// ============================================================

export type AppErrorCode =
  | 'auth'
  | 'forbidden'
  | 'not_found'
  | 'validation'
  | 'network'
  | 'unknown'

export class AppError extends Error {
  constructor(
    public code: AppErrorCode,
    public userMessage: string,
    public override cause?: unknown,
  ) {
    super(userMessage)
    this.name = 'AppError'
  }
}

/**
 * Memetakan error Supabase/PostgREST/Postgres menjadi `AppError`.
 *
 * Pesan hasil pemetaan selalu ramah dan berbahasa Indonesia; tidak ada
 * SQL, HTTP status, atau stack trace yang bocor ke `userMessage`.
 */
export function mapSupabaseError(error: unknown): AppError {
  const err = error as { code?: string; message?: string; details?: string }

  switch (err?.code) {
    case 'P0002':
      return new AppError('not_found', 'Sesi workout tidak ditemukan.', error)
    case 'PGRST116':
      return new AppError(
        'not_found',
        'Data tidak ditemukan atau bukan milik Anda.',
        error,
      )
    case 'P0001':
      return new AppError('validation', 'Data workout belum lengkap.', error)
    case 'P0003':
      return new AppError(
        'validation',
        'Tipe tracking tidak dapat diubah karena exercise sudah dipakai.',
        error,
      )
    case '42501':
      return new AppError('forbidden', 'Anda tidak memiliki akses ke data ini.', error)
    case '23505':
      return new AppError('validation', 'Data duplikat. Muat ulang lalu coba lagi.', error)
    case '23503':
      return new AppError(
        'validation',
        'Data terkait tidak ditemukan atau masih digunakan.',
        error,
      )
    case '22007':
    case '22008':
      return new AppError('validation', 'Tanggal tidak valid.', error)
    case '23514':
    case '23502':
    case '22P02':
      return new AppError('validation', 'Nilai yang dimasukkan tidak valid.', error)
    default:
      if (err?.code === 'PGRST301' || err?.message?.toLowerCase().includes('jwt')) {
        return new AppError(
          'auth',
          'Sesi Anda berakhir. Silakan login kembali.',
          error,
        )
      }
      if (err?.message?.toLowerCase().includes('failed to fetch')) {
        return new AppError(
          'network',
          'Koneksi bermasalah. Periksa internet lalu coba lagi.',
          error,
        )
      }
      // Error yang tidak dikenal: pesan umum untuk pengguna, detail
      // mentah hanya untuk developer dan hanya di development.
      if (import.meta.env.DEV) {
        console.error('[EVOLTRA] Error tidak dikenal (detail teknis):', err)
      }
      return new AppError('unknown', 'Terjadi kesalahan. Coba lagi.', error)
  }
}
