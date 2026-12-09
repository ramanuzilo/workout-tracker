// ============================================================
// EVOLTRA — Auth API (TECH_SPEC.md §8.3)
//
// Kontrak:
// - `signUp` mengirim `options.emailRedirectTo` ke BASE URL aplikasi
//   (`origin + import.meta.env.BASE_URL`), BUKAN `#/login` — HashRouter
//   membuat hash dipakai untuk route, jadi redirect email harus
//   menempel di root aplikasi (§8.3, §2.3).
// - Semua error dipetakan ke `AppError` dengan pesan ramah; detail
//   teknis tidak pernah masuk `userMessage` (§6.7).
// - Pesan error tidak boleh membocorkan apakah email terdaftar
//   (UI_UX §6.1 catatan, anti-enumerasi akun).
// ============================================================

import { supabase } from '@/lib/supabase'
import { AppError, mapSupabaseError } from '@/lib/errors'
import { clearDraftsForUser } from '@/lib/draft-storage'

/** Pesan saat email confirmation aktif (§8.3). */
export const EMAIL_VERIFICATION_NOTICE = 'Cek email untuk verifikasi'

export interface SignUpOutcome {
  /** true bila Supabase tidak langsung memberi session → tampilkan pesan verifikasi. */
  needsEmailVerification: boolean
}

/**
 * Base URL aplikasi untuk redirect email verifikasi (§8.3).
 *
 * `import.meta.env.BASE_URL` = `base` Vite (`/workout-tracker/`), sehingga
 * hasilnya `https://<host>/workout-tracker/` — bukan `#/login` yang akan
 * bertabrakan dengan hash route.
 */
export function getAppBaseUrl(): string {
  return window.location.origin + import.meta.env.BASE_URL
}

/**
 * Memetakan error Supabase Auth menjadi `AppError` dengan pesan ramah.
 *
 * Error auth punya kode sendiri (`invalid_credentials`, dst.) sehingga
 * dipetakan lebih dulu; sisanya diteruskan ke `mapSupabaseError` (§6.7)
 * agar pesan jaringan/tidak dikenal tetap konsisten.
 */
export function mapAuthError(error: unknown): AppError {
  const err = error as { code?: string; message?: string }
  const code = (err?.code ?? '').toLowerCase()
  const message = (err?.message ?? '').toLowerCase()

  // Kredensial salah — Supabase memakai pesan yang sama untuk email
  // tidak terdaftar dan password salah, jadi enumerasi tetap tertutup.
  if (
    code === 'invalid_credentials' ||
    code === 'user_not_found' ||
    message.includes('invalid login credentials')
  ) {
    return new AppError(
      'auth',
      'Email atau password tidak cocok. Periksa lalu coba lagi.',
      error,
    )
  }

  if (code === 'email_not_confirmed') {
    return new AppError(
      'auth',
      'Email Anda belum diverifikasi. Cek inbox lalu coba lagi.',
      error,
    )
  }

  if (code === 'weak_password') {
    return new AppError('validation', 'Password minimal 8 karakter.', error)
  }

  if (code === 'user_already_exists') {
    // Jangan mengonfirmasi bahwa email terdaftar (UI_UX §6.1).
    return new AppError('validation', 'Periksa email dan password lalu coba lagi.', error)
  }

  if (code === 'validation_failed' || code === 'email_invalid') {
    return new AppError('validation', 'Periksa email dan password lalu coba lagi.', error)
  }

  if (
    code === 'over_email_send_rate_limit' ||
    code === 'rate_limit_exceeded' ||
    message.includes('rate limit')
  ) {
    return new AppError(
      'validation',
      'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.',
      error,
    )
  }

  if (code === 'signup_disabled') {
    return new AppError('auth', 'Pendaftaran sementara nonaktif. Coba lagi nanti.', error)
  }

  if (
    code === 'invalid_grant' ||
    code === 'refresh_token_not_found' ||
    message.includes('refresh token')
  ) {
    return new AppError('auth', 'Sesi Anda berakhir. Silakan login kembali.', error)
  }

  // Jaringan & error tak dikenal: biarkan pemetaan pusat (§6.7) yang
  // menentukan pesan ramahnya.
  return mapSupabaseError(error)
}

/** Login email/password (§8.3). Melempar `AppError` bila gagal. */
export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw mapAuthError(error)
}

/**
 * Registrasi email/password (§8.3).
 *
 * `emailRedirectTo` menunjuk ke base URL aplikasi. Bila email
 * confirmation aktif, Supabase tidak mengembalikan session → hasil
 * `needsEmailVerification` dipakai provider untuk menampilkan pesan
 * "Cek email untuk verifikasi".
 */
export async function signUp(email: string, password: string): Promise<SignUpOutcome> {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: getAppBaseUrl() },
  })
  if (error) throw mapAuthError(error)

  return { needsEmailVerification: data.session === null }
}

/**
 * Logout (§8.3): ambil `user.id` lebih dulu, `supabase.auth.signOut()`,
 * lalu `clearDraftsForUser(userId)` — draft user lain tidak boleh
 * tersisa di perangkat bersama.
 *
 * Bila signOut gagal, error dilempar dan draft TIDAK dihapus: logout
 * belum terjadi, jadi draft pengguna yang masih login harus dipertahankan.
 */
export async function signOut(): Promise<void> {
  const { data } = await supabase.auth.getSession()
  const userId = data.session?.user?.id ?? null

  const { error } = await supabase.auth.signOut()
  if (error) throw mapAuthError(error)

  if (userId) clearDraftsForUser(userId)
}
