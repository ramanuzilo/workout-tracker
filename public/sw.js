// ============================================================
// EVOLTRA — service worker (T5-11, PWA installable).
//
// Kebijakan (sesuai PRD Asumsi #2 "tanpa offline mode"):
// - App SHELL di-cache → aplikasi terbuka walau offline, tetapi
//   DATA latihan selalu butuh koneksi (request API dilepas ke
//   jaringan, TIDAK pernah di-cache — data privat).
// - Aset ber-hash (assets/*.js|css) → cache-first (immutable).
// - Navigasi HTML → network-first, fallback ke shell.
// - Tanpa dependency eksternal; versi cache diganti manual di
//   CACHE bila perilaku berubah.
// ============================================================

const CACHE = 'evoltra-v1'
const SHELL_URL = new URL('./', self.location).href

self.addEventListener('install', (event) => {
  // Ambil shell sekali agar offline-first kunjungan berikutnya jalan.
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(SHELL_URL))
      .catch(() => {
        /* gagal precache tak memblokir instalasi */
      }),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)

  // Cross-origin (Supabase REST/Auth): jangan sentuh — biarkan
  // jaringan; respons data privat tidak boleh masuk cache.
  if (url.origin !== self.location.origin) return

  // Service worker sendiri: selalu dari jaringan agar update
  // terdeteksi browser (jangan di-cache).
  if (url.pathname.endsWith('sw.js')) return

  // Navigasi (HTML): network-first → fallback shell saat offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const salin = response.clone()
          caches.open(CACHE).then((cache) => cache.put(SHELL_URL, salin))
          return response
        })
        .catch(() => caches.match(SHELL_URL)),
    )
    return
  }

  // Aset same-origin (ber-hash & immutable): cache-first, isi cache
  // saat pertama diambil.
  event.respondWith(
    caches.match(request).then(
      (hit) =>
        hit ||
        fetch(request).then((response) => {
          if (response.ok) {
            const salin = response.clone()
            caches.open(CACHE).then((cache) => cache.put(request, salin))
          }
          return response
        }),
    ),
  )
})
