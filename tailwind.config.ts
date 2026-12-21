import type { Config } from 'tailwindcss'

/**
 * Warna dipetakan ke CSS variable (TECH_SPEC §9.7, UI_UX §2.3).
 * Nilai token didefinisikan di src/index.css pada :root dan [data-theme='dark'].
 *
 * Catatan: modifier opacity (mis. bg-primary/50) tidak dipakai pada token ini
 * karena nilainya berupa var(). Gunakan varian soft yang tersedia
 * (--color-primary-soft, --color-danger-soft, dst.) sebagai gantinya.
 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  // Tanpa flag ini, default ring dihitung dengan withAlphaValue() yang gagal
  // mem-parse var() lalu jatuh ke biru bawaan Tailwind (#93c5fd80).
  future: {
    respectDefaultRingColorOpacity: true,
  },
  theme: {
    extend: {
      colors: {
        // Preflight Tailwind membaca theme('colors.gray.400') untuk warna
        // placeholder input. Tanpa ini ia memakai fallback hardcode #9ca3af
        // yang tidak berganti antar tema.
        gray: {
          400: 'var(--color-text-muted)',
        },
        bg: 'var(--color-bg)',
        surface: 'var(--color-surface)',
        'surface-raised': 'var(--color-surface-raised)',
        line: 'var(--color-border)',
        'line-strong': 'var(--color-border-strong)',
        ink: 'var(--color-text)',
        'ink-muted': 'var(--color-text-muted)',
        'ink-faint': 'var(--color-text-faint)',
        primary: 'var(--color-primary)',
        'on-primary': 'var(--color-on-primary)',
        'primary-hover': 'var(--color-primary-hover)',
        'primary-soft': 'var(--color-primary-soft)',
        success: 'var(--color-success)',
        danger: 'var(--color-danger)',
        'on-danger': 'var(--color-on-danger)',
        'danger-soft': 'var(--color-danger-soft)',
        warning: 'var(--color-warning)',
        'warning-soft': 'var(--color-warning-soft)',
        focus: 'var(--color-focus)',
        overlay: 'var(--color-overlay)',
        'chart-grid': 'var(--color-chart-grid)',
      },
      borderRadius: {
        control: '10px',
        card: '14px',
        sheet: '20px',
      },
      // Preflight Tailwind memakai gray-200 (#E5E7EB) sebagai border default,
      // yang tidak berganti antar tema. Petakan ke token agar ikut data-theme.
      borderColor: {
        DEFAULT: 'var(--color-border)',
      },
      // Sama untuk placeholder (gray-400 bawaan) dan nilai default ring.
      placeholderColor: {
        DEFAULT: 'var(--color-text-muted)',
      },
      ringColor: {
        DEFAULT: 'var(--color-focus)',
      },
      ringOffsetColor: {
        DEFAULT: 'var(--color-bg)',
      },
      boxShadow: {
        raised: '0 1px 2px rgba(15,23,42,.06)',
      },
      fontFamily: {
        sans: [
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
      },
      fontSize: {
        // Skala tipografi UI_UX §2.3: [ukuran, line-height]
        xs: ['12px', '16px'],
        sm: ['14px', '20px'],
        base: ['16px', '24px'],
        lg: ['18px', '28px'],
        xl: ['20px', '28px'],
        '2xl': ['24px', '32px'],
        '3xl': ['30px', '36px'],
      },
      spacing: {
        // Skala 4/8/12/16/24/32/48 (UI_UX §2.3)
        '18': '72px',
        '24': '96px',
      },
      minHeight: {
        touch: '44px',
      },
      minWidth: {
        touch: '44px',
      },
    },
  },
  plugins: [],
} satisfies Config
