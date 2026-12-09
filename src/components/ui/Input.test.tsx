import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Input, Textarea } from './Input'

describe('Input — label §7.3', () => {
  it('label terlihat dan terhubung ke input (bukan placeholder)', () => {
    render(<Input label="Nama workout" placeholder="Push Day" />)

    const input = screen.getByLabelText('Nama workout')
    expect(input.tagName).toBe('INPUT')
    // Placeholder hanya contoh, bukan pengganti label.
    expect(input.getAttribute('placeholder')).toBe('Push Day')
  })

  it('klik label memfokuskan input', async () => {
    const user = userEvent.setup()
    render(<Input label="Nama workout" />)

    await user.click(screen.getByText('Nama workout'))

    expect(document.activeElement).toBe(screen.getByLabelText('Nama workout'))
  })

  it('field wajib ditandai required + asterisk, opsional ditandai "(opsional)"', () => {
    render(
      <>
        <Input label="Nama workout" required />
        <Input label="Notes" optional />
      </>,
    )

    // Regex karena label ikut memuat penanda "*" / "(opsional)".
    const wajib = screen.getByRole('textbox', { name: /Nama workout/ }) as HTMLInputElement
    expect(wajib.required).toBe(true)
    expect(screen.getByText('*')).toBeTruthy()

    const opsional = screen.getByRole('textbox', { name: /Notes/ }) as HTMLInputElement
    expect(opsional.required).toBe(false)
    expect(screen.getByText('(opsional)')).toBeTruthy()
  })
})

describe('Input — helper & error §7.3', () => {
  it('helper muncul di bawah input dan masuk aria-describedby', () => {
    render(<Input label="Password" helper="Minimal 8 karakter." />)

    const input = screen.getByLabelText('Password')
    const helper = screen.getByText('Minimal 8 karakter.')

    expect(input.getAttribute('aria-describedby')).toBe(helper.id)
    expect(input.getAttribute('aria-invalid')).toBeNull()
  })

  it('error menggantikan helper, memakai role alert, aria-invalid, dan aria-describedby', () => {
    render(<Input label="Email" helper="Contoh: nama@domain.com" error="Masukkan email yang valid." />)

    const input = screen.getByLabelText('Email')
    const alert = screen.getByRole('alert')

    expect(alert.textContent).toContain('Masukkan email yang valid.')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(input.getAttribute('aria-describedby')).toBe(alert.id)
    // Maksimum satu pesan per field (§7.3).
    expect(screen.queryByText('Contoh: nama@domain.com')).toBeNull()
  })

  it('error memakai warna token danger, bukan warna hardcode', () => {
    render(<Input label="Reps" error="Reps harus lebih dari 0." />)
    expect(screen.getByRole('alert').className).toContain('text-danger')
  })
})

describe('Input — atribut teknis §9.3 diteruskan ke call site', () => {
  it('meneruskan inputMode, pattern, maxLength, type, autoComplete', () => {
    render(
      <Input
        label="Reps"
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={100}
        autoComplete="off"
      />,
    )

    const input = screen.getByLabelText('Reps')
    expect(input.getAttribute('inputmode')).toBe('numeric')
    expect(input.getAttribute('pattern')).toBe('[0-9]*')
    expect(input.getAttribute('maxlength')).toBe('100')
    expect(input.getAttribute('autocomplete')).toBe('off')
    expect(input.getAttribute('type')).toBe('text')
  })

  it('meneruskan type="date" untuk field tanggal', () => {
    render(<Input label="Tanggal" type="date" />)
    expect(screen.getByLabelText('Tanggal').getAttribute('type')).toBe('date')
  })
})

describe('Input — anti-overflow §9.2', () => {
  it('input selalu w-full + box-border', () => {
    render(<Input label="Nama workout" />)
    const className = screen.getByLabelText('Nama workout').className
    expect(className).toContain('w-full')
    expect(className).toContain('box-border')
  })

  it('kontainer memakai min-w-0 agar tidak meluber di flex 360 px', () => {
    const { container } = render(<Input label="Nama workout" />)
    expect(container.firstElementChild?.className).toContain('min-w-0')
  })
})

describe('Textarea', () => {
  it('label terhubung dan memakai elemen textarea', () => {
    render(<Textarea label="Notes" optional />)
    const textarea = screen.getByRole('textbox', { name: /Notes/ })
    expect(textarea.tagName).toBe('TEXTAREA')
    expect(screen.getByText('(opsional)')).toBeTruthy()
  })

  it('error pada textarea juga terhubung lewat aria-describedby', () => {
    render(<Textarea label="Notes" error="Terlalu panjang." />)
    const textarea = screen.getByLabelText('Notes')
    expect(textarea.getAttribute('aria-invalid')).toBe('true')
    expect(textarea.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id)
  })
})
