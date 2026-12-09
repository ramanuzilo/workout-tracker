import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ErrorBoundary } from './ErrorBoundary'

/** Child yang melempar error saat render (verifikasi §8.10). */
function Bomb({ shouldThrow = true, message = 'detail internal yang tidak boleh bocor' }) {
  if (shouldThrow) throw new Error(message)
  return <p>Konten normal</p>
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('ErrorBoundary — fallback, bukan layar putih §8.10', () => {
  it('menangkap error render child dan menampilkan fallback', () => {
    // React mencatat error boundary ke console; bisukan agar output bersih.
    vi.spyOn(console, 'error').mockImplementation(() => {})

    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    )

    expect(screen.getByRole('heading', { name: 'Halaman gagal dimuat' })).toBeTruthy()
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(screen.queryByText('Konten normal')).toBeNull()
  })

  it('fallback selalu punya jalan keluar: tombol Muat ulang', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})

    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    )

    expect(screen.getByRole('button', { name: 'Muat ulang' })).toBeTruthy()
  })

  it('TIDAK membocorkan pesan error mentah / stack trace ke UI', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})

    render(
      <ErrorBoundary>
        <Bomb message="TypeError: x is not defined at Object.render (/app/src/secret.ts:10:5)" />
      </ErrorBoundary>,
    )

    const alert = screen.getByRole('alert')
    expect(alert.textContent).not.toContain('TypeError')
    expect(alert.textContent).not.toContain('secret.ts')
    expect(alert.textContent).not.toContain('at Object')
  })

  it('memanggil onError dengan error dan info (untuk logging)', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const onError = vi.fn()

    render(
      <ErrorBoundary onError={onError}>
        <Bomb message="gagal spesifik" />
      </ErrorBoundary>,
    )

    expect(onError).toHaveBeenCalledTimes(1)
    const [error, info] = onError.mock.calls[0]
    expect(error).toBeInstanceOf(Error)
    expect(error.message).toBe('gagal spesifik')
    expect(info).toHaveProperty('componentStack')
  })

  it('mencatat detail teknis di development untuk developer', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})

    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    )

    // Mode test = development: detail teknis tercatat untuk developer.
    const tercatat = spy.mock.calls.some((args) =>
      String(args[0]).includes('ErrorBoundary'),
    )
    expect(tercatat).toBe(true)
    // ...tapi tidak pernah masuk DOM.
    expect(document.body.textContent).not.toContain('secret')
  })
})

describe('ErrorBoundary — perilaku', () => {
  it('children normal tampil tanpa fallback', () => {
    render(
      <ErrorBoundary>
        <Bomb shouldThrow={false} />
      </ErrorBoundary>,
    )

    expect(screen.getByText('Konten normal')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('fallback kustom dihormati', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})

    render(
      <ErrorBoundary fallback={<p>Fallback kustom</p>}>
        <Bomb />
      </ErrorBoundary>,
    )

    expect(screen.getByText('Fallback kustom')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
