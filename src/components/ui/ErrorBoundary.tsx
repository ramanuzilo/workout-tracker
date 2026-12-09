// ============================================================
// EVOLTRA — Error boundary (TECH_SPEC.md §8.10,
// UI_UX_SPEC.md §11.1, §11.5)
//
// Aturan §8.10: menangkap error render; tampilkan FALLBACK + RELOAD,
// bukan layar putih.
//
// Catatan cakupan: error boundary hanya menangkap error saat
// render/mount — bukan error di event handler atau promise (standar
// React). Detail teknis hanya dicatat di development; fallback
// selalu menampilkan pesan ramah tanpa stack trace (§11.5).
// ============================================================

import { Component, type ErrorInfo, type ReactNode } from 'react'
import { ErrorState } from './ErrorState'

export interface ErrorBoundaryProps {
  children: ReactNode
  /** Fallback kustom; bila kosong memakai ErrorState + Muat ulang. */
  fallback?: ReactNode
  /** Untuk logging/monitoring — tidak pernah menampilkan detail ini ke UI. */
  onError?: (error: Error, info: ErrorInfo) => void
}

interface ErrorBoundaryState {
  error: Error | null
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // Detail teknis hanya untuk developer (konsisten T1-10 §6.7);
    // pengguna hanya melihat pesan ramah di fallback.
    if (import.meta.env.DEV) {
      console.error('[EVOLTRA] ErrorBoundary menangkap error render:', error, info.componentStack)
    }
    this.props.onError?.(error, info)
  }

  override render(): ReactNode {
    const { error } = this.state
    if (error === null) return this.props.children
    if (this.props.fallback) return this.props.fallback

    // Bukan layar putih: selalu ada jalan keluar (§11.1 #2).
    return (
      <ErrorState
        title="Halaman gagal dimuat"
        message="Terjadi kesalahan tak terduga. Muat ulang halaman; bila masalah berlanjut, coba lagi nanti."
        onRetry={() => window.location.reload()}
        retryLabel="Muat ulang"
      />
    )
  }
}
