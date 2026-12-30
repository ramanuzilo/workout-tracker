import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { checkEnv } from '@/lib/env'
import ConfigErrorScreen from '@/components/ui/ConfigErrorScreen'
import '@/index.css'

const container = document.getElementById('root')

if (!container) {
  throw new Error('Elemen #root tidak ditemukan pada index.html')
}

/**
 * Env divalidasi SEBELUM aplikasi dimuat (backlog T1-03).
 *
 * `@/App` diimpor secara dinamis agar modul `@/lib/supabase` — yang membuat
 * client saat dievaluasi — tidak sempat melempar error dan meninggalkan
 * layar putih. Bila env tidak lengkap, pengguna malah melihat pesan
 * konfigurasi yang bisa ditindaklanjuti.
 */
const env = checkEnv()

if (!env.ok) {
  createRoot(container).render(
    <StrictMode>
      <ConfigErrorScreen
        title="Konfigurasi belum lengkap"
        description="Aplikasi belum bisa terhubung ke Supabase karena variabel environment di bawah ini belum diisi:"
        missing={env.missing}
        hint={
          <>
            Salin <code className="text-ink">.env.example</code> menjadi{' '}
            <code className="text-ink">.env.local</code>, isi kedua nilainya
            dari dashboard Supabase, lalu jalankan ulang{' '}
            <code className="text-ink">npm run dev</code>.
          </>
        }
      />
    </StrictMode>,
  )
} else {
  // PWA (T5-11): daftarkan service worker HANYA di build produksi.
  // Dev tak perlu SW (memicu cache mengganggu HMR); kegagalan
  // registrasi tidak memblokir aplikasi.
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      /* offline shell bersifat bonus — app tetap jalan tanpanya */
    })
  }

  void import('@/App')
    .then(({ default: App }) => {
      createRoot(container).render(
        <StrictMode>
          <App />
        </StrictMode>,
      )
    })
    .catch(() => {
      // Env valid, jadi penyebabnya bukan konfigurasi — jangan menyalahkan
      // variabel yang sebenarnya sudah terisi.
      createRoot(container).render(
        <StrictMode>
          <ConfigErrorScreen
            title="Aplikasi gagal dimuat"
            description="Terjadi masalah saat memuat halaman. Muat ulang halaman; bila masih berlanjut, jalankan npm run dev dan periksa pesan di terminal."
            hint={
              <>
                Pastikan tidak ada perubahan pada{' '}
                <code className="text-ink">src/</code> yang belum selesai.
              </>
            }
          />
        </StrictMode>,
      )
    })
}
