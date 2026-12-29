// ============================================================
// EVOLTRA — Halaman Auth (UI_UX_SPEC.md §6.1 P01, TECH_SPEC.md §8.1/§8.3)
//
// Aturan yang dipegang:
// - satu form dengan toggle Masuk/Daftar; field TIDAK di-reset saat
//   berganti mode (§6.1)
// - wordmark EVOLTRA + tagline hanya di halaman ini (§6.1 catatan)
// - validasi format saat blur, kelengkapan saat submit; error dihapus
//   saat diperbaiki; field pertama yang salah difokus (§7.3)
// - banner error di atas form, pesan ramah dari AppError.userMessage;
//   tidak pernah membocorkan apakah email terdaftar (§6.1)
// - password < 8 karakter ditolak client-side dengan pesan jelas
// - setelah login: ke tujuan asal yang AMAN, atau `/` (§8.1)
// - register + email confirmation → kartu "Cek email Anda" (§6.1);
//   register tanpa confirmation → Dashboard + toast "Akun berhasil dibuat."
// ============================================================

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/components/ui/Toast'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { track } from '@/lib/analytics'

type Mode = 'login' | 'register'

/** Minimum password — sama dengan pengaturan Supabase Auth (§8.3). */
const PASSWORD_MIN = 8

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Target redirect yang aman setelah login (§8.1: "kembali ke halaman
 * asal yang aman"). Hanya menerima path internal; nilai lain (URL
 * absolut, protocol-relative `//host`, backslash) jatuh ke `/`.
 */
export function sanitizeRedirectPath(from: unknown): string {
  const kandidat =
    typeof from === 'string'
      ? from
      : from !== null && typeof from === 'object' && 'pathname' in from
        ? String((from as { pathname: unknown }).pathname)
        : null

  if (kandidat === null) return '/'
  if (!kandidat.startsWith('/')) return '/'
  if (kandidat.startsWith('//')) return '/'
  if (kandidat.includes('\\')) return '/'
  return kandidat
}

function pesanEmail(value: string): string | undefined {
  const trimmed = value.trim()
  if (trimmed !== '' && EMAIL_RE.test(trimmed)) return undefined
  return 'Masukkan email yang valid.'
}

function pesanPassword(value: string): string | undefined {
  return value.length < PASSWORD_MIN ? 'Password minimal 8 karakter.' : undefined
}

const IKON_MATA = (
  <svg
    aria-hidden="true"
    className="h-5 w-5"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z" />
    <circle cx="12" cy="12" r="2.75" />
  </svg>
)

const IKON_MATA_TERTUTUP = (
  <svg
    aria-hidden="true"
    className="h-5 w-5"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3 3l18 18" />
    <path d="M10.6 6.1A9.9 9.9 0 0 1 12 6c6.5 0 10 6 10 6a17.7 17.7 0 0 1-3.4 4.1M6.4 6.5A17.4 17.4 0 0 0 2 12s3.5 6 10 6a9.7 9.7 0 0 0 3.4-.6" />
    <path d="M9.9 9.9a2.75 2.75 0 0 0 3.9 3.9" />
  </svg>
)

const IKON_AMPLOP = (
  <svg
    aria-hidden="true"
    className="mx-auto h-10 w-10"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <rect x="2.5" y="5" width="19" height="14" rx="2" />
    <path d="M3 6.5l9 6 9-6" />
  </svg>
)

export function AuthPage() {
  const { session, loading, signIn, signUp, verificationNotice } = useAuth()
  const { success } = useToast()
  const navigate = useNavigate()
  const location = useLocation()

  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [lihatPassword, setLihatPassword] = useState(false)
  const [errorEmail, setErrorEmail] = useState<string | undefined>(undefined)
  const [errorPassword, setErrorPassword] = useState<string | undefined>(undefined)
  const [banner, setBanner] = useState<string | null>(null)
  const [proses, setProses] = useState(false)
  const [kartuVerifikasi, setKartuVerifikasi] = useState(false)

  const refEmail = useRef<HTMLInputElement>(null)
  const refPassword = useRef<HTMLInputElement>(null)
  const refMode = useRef<Array<HTMLButtonElement | null>>([null, null])
  const sudahPindah = useRef(false)

  // Kartu "Cek email Anda" mengikuti notice dari useAuth (§8.3).
  useEffect(() => {
    setKartuVerifikasi(verificationNotice !== null)
  }, [verificationNotice])

  const state = location.state as { from?: unknown } | null
  const tujuan = sanitizeRedirectPath(state?.from)

  // Sudah login (mount) atau baru login → ke tujuan aman (§8.1).
  useEffect(() => {
    if (!session) {
      sudahPindah.current = false
      return
    }
    if (loading || sudahPindah.current) return
    sudahPindah.current = true
    if (mode === 'register') {
      success('Akun berhasil dibuat.')
      // Analytics (T4-08): sign_up dicatat SETELAH session aktif
      // (TECH_SPEC §11.1 catatan — sebelumnya auth.uid() belum ada).
      // Fire-and-forget: kegagalan tidak memblokir redirect.
      void track('sign_up')
    }
    navigate(tujuan, { replace: true })
  }, [session, loading, mode, tujuan, navigate, success])

  function gantiMode(modeBaru: Mode) {
    if (modeBaru === mode) return
    setMode(modeBaru)
    // Banner error lama tidak relevan untuk mode baru (§6.1).
    setBanner(null)
  }

  function padaArrowMode(event: KeyboardEvent<HTMLButtonElement>, indeks: number) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
    event.preventDefault()
    const target = indeks === 0 ? 1 : 0
    gantiMode(target === 0 ? 'login' : 'register')
    refMode.current[target]?.focus()
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (proses) return

    const errEmail = pesanEmail(email)
    const errPassword = pesanPassword(password)
    setErrorEmail(errEmail)
    setErrorPassword(errPassword)

    // Fokus ke field pertama yang salah (§7.3).
    if (errEmail) {
      refEmail.current?.focus()
      return
    }
    if (errPassword) {
      refPassword.current?.focus()
      return
    }

    setBanner(null)
    setProses(true)
    try {
      if (mode === 'login') {
        await signIn(email.trim(), password)
      } else {
        await signUp(email.trim(), password)
      }
    } catch (err) {
      // Hanya userMessage yang tampil; detail teknis tetap di konsol (§6.7).
      setBanner(
        (err as { userMessage?: string }).userMessage ?? 'Terjadi kesalahan. Coba lagi.',
      )
    } finally {
      setProses(false)
    }
  }

  const jumlahError = Number(Boolean(errorEmail)) + Number(Boolean(errorPassword))
  const labelSubmit = proses ? 'Memproses…' : mode === 'login' ? 'Masuk' : 'Daftar'

  const tombolLihat = (
    <button
      type="button"
      onClick={() => setLihatPassword((v) => !v)}
      aria-label={lihatPassword ? 'Sembunyikan password' : 'Tampilkan password'}
      className="flex h-full w-full items-center justify-center rounded-control text-ink-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset"
    >
      {lihatPassword ? IKON_MATA_TERTUTUP : IKON_MATA}
    </button>
  )

  const kelasSegmen = (aktif: boolean) =>
    [
      'min-h-touch rounded-control px-3 text-sm font-medium transition-colors',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset',
      aktif ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink',
    ].join(' ')

  return (
    <div className="flex min-h-screen flex-col justify-center px-4 py-8">
      <header className="mb-6 text-center">
        <h1 className="text-2xl font-extrabold tracking-[0.12em] text-ink">EVOLTRA</h1>
        <p className="mt-1 text-sm text-ink-muted">Evolution Through Action</p>
      </header>

      <div className="mx-auto w-full max-w-sm rounded-card border border-line bg-surface p-4 sm:p-6">
        {kartuVerifikasi ? (
          <section role="status" className="text-center">
            <span aria-hidden="true" className="mx-auto block text-primary">
              {IKON_AMPLOP}
            </span>
            <h2 className="mt-3 text-base font-semibold text-ink">Cek email Anda</h2>
            <p className="mt-1 break-words text-sm text-ink-muted">
              Kami mengirim tautan verifikasi ke {email.trim()}.
            </p>
            <Button
              variant="primary"
              size="lg"
              className="mt-4 w-full"
              onClick={() => {
                setKartuVerifikasi(false)
                gantiMode('login')
              }}
            >
              Kembali ke Masuk
            </Button>
          </section>
        ) : (
          <form noValidate onSubmit={onSubmit} className="space-y-4">
            {banner && (
              <div
                role="alert"
                className="rounded-control border border-line bg-danger-soft px-3 py-2 text-sm text-ink"
              >
                {banner}
              </div>
            )}

            <h2 className="text-base font-semibold text-ink">
              {mode === 'login' ? 'Masuk' : 'Daftar'}
            </h2>

            <div
              role="radiogroup"
              aria-label="Pilih mode"
              className="grid grid-cols-2 gap-1 rounded-control border border-line bg-bg p-1"
            >
              <button
                type="button"
                role="radio"
                aria-checked={mode === 'login'}
                ref={(el) => {
                  refMode.current[0] = el
                }}
                onClick={() => gantiMode('login')}
                onKeyDown={(e) => padaArrowMode(e, 0)}
                className={kelasSegmen(mode === 'login')}
              >
                Masuk
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={mode === 'register'}
                ref={(el) => {
                  refMode.current[1] = el
                }}
                onClick={() => gantiMode('register')}
                onKeyDown={(e) => padaArrowMode(e, 1)}
                className={kelasSegmen(mode === 'register')}
              >
                Daftar
              </button>
            </div>

            <div className="space-y-3">
              <Input
                ref={refEmail}
                label="Email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoFocus
                value={email}
                error={errorEmail}
                disabled={proses}
                placeholder="nama@email.com"
                onChange={(e) => {
                  setEmail(e.target.value)
                  setErrorEmail(undefined)
                }}
                onBlur={() => setErrorEmail(email === '' ? undefined : pesanEmail(email))}
              />

              <Input
                ref={refPassword}
                label="Password"
                type={lihatPassword ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                error={errorPassword}
                helper={mode === 'register' ? 'Minimal 8 karakter.' : undefined}
                disabled={proses}
                suffix={tombolLihat}
                onChange={(e) => {
                  setPassword(e.target.value)
                  setErrorPassword(undefined)
                }}
              />
            </div>

            {jumlahError > 1 && (
              <p role="alert" className="text-sm text-danger">
                Periksa kembali isian Anda.
              </p>
            )}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={proses}
              className="w-full"
            >
              {labelSubmit}
            </Button>

            <button
              type="button"
              onClick={() => gantiMode(mode === 'login' ? 'register' : 'login')}
              className="min-h-touch w-full rounded-control text-sm text-primary hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset"
            >
              {mode === 'login' ? 'Belum punya akun? Daftar' : 'Sudah punya akun? Masuk'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
