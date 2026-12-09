// ============================================================
// EVOLTRA — AuthProvider & useAuth (TECH_SPEC.md §8.3)
//
// Perilaku §8.3:
// - Mount: `getSession()` lebih dulu (sisa session dari localStorage),
//   lalu berlangganan `onAuthStateChange` untuk perubahan sesudahnya.
// - `loading` true selama pemeriksaan sesi awal berlangsung; `true`
//   berarti proteksi route menampilkan skeleton, bukan flash-redirect.
// - `signUp` menampilkan pesan "Cek email untuk verifikasi" bila email
//   confirmation aktif (kriteria T1-14).
// - `signOut` membersihkan state auth lewat event `SIGNED_OUT` dan
//   menghapus draft pengguna (§8.3, §8.6).
//
// Catatan kontrak: `verificationNotice` adalah tambahan di luar
// interface minimal §8.3 — dibutuhkan agar halaman Auth (T1-15) bisa
// menampilkan pesan verifikasi tanpa state duplikat di setiap caller.
// ============================================================

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import {
  EMAIL_VERIFICATION_NOTICE,
  signIn as apiSignIn,
  signOut as apiSignOut,
  signUp as apiSignUp,
} from '@/features/auth/api'

export interface AuthState {
  session: Session | null
  loading: boolean
  signIn(email: string, password: string): Promise<void>
  signUp(email: string, password: string): Promise<void>
  signOut(): Promise<void>
  /** Pesan "Cek email untuk verifikasi" setelah signUp dengan confirmation aktif. */
  verificationNotice: string | null
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null)

  useEffect(() => {
    // Flag pembatalan: efek StrictMode/batal tidak boleh menulis state.
    let aktif = true

    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!aktif) return
        setSession(data.session ?? null)
        setLoading(false)
      })
      .catch((err: unknown) => {
        // getSession membaca storage lokal; kegagalan di sini tidak boleh
        // mengunci aplikasi pada layar loading selamanya.
        if (!aktif) return
        if (import.meta.env.DEV) {
          console.error('[EVOLTRA] getSession gagal saat mount:', err)
        }
        setSession(null)
        setLoading(false)
      })

    const { data: subscription } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!aktif) return
      setSession(nextSession ?? null)
      setLoading(false)
      // Sesi baru (login/register langsung) atau logout: pesan verifikasi
      // lama tidak boleh tertinggal.
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
        setVerificationNotice(null)
      }
    })

    return () => {
      aktif = false
      subscription.subscription.unsubscribe()
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string): Promise<void> => {
    setVerificationNotice(null)
    await apiSignIn(email, password)
  }, [])

  const signUp = useCallback(async (email: string, password: string): Promise<void> => {
    setVerificationNotice(null)
    const { needsEmailVerification } = await apiSignUp(email, password)
    if (needsEmailVerification) {
      setVerificationNotice(EMAIL_VERIFICATION_NOTICE)
    }
  }, [])

  const signOut = useCallback(async (): Promise<void> => {
    setVerificationNotice(null)
    // Session state dibersihkan oleh event SIGNED_OUT dari Supabase.
    await apiSignOut()
  }, [])

  const value = useMemo<AuthState>(
    () => ({ session, loading, signIn, signUp, signOut, verificationNotice }),
    [session, loading, signIn, signUp, signOut, verificationNotice],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

/** Akses state auth. Wajib berada di dalam `<AuthProvider>`. */
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (ctx === null) {
    throw new Error('useAuth harus dipakai di dalam <AuthProvider>.')
  }
  return ctx
}
