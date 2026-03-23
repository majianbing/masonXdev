/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Emerald brand (Phase 1 color from maturity doc: #1D9E75)
        brand: {
          DEFAULT: '#1D9E75',
          50:  '#e8faf4',
          100: '#c3f1e0',
          200: '#8ae3c5',
          300: '#50d4a9',
          400: '#28bf8e',
          500: '#1D9E75',
          600: '#17835f',
          700: '#136749',
          800: '#0e4d36',
          900: '#083324',
          950: '#041a12',
        },
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'Fira Code', 'ui-monospace', 'monospace'],
      },
      keyframes: {
        'pulse-slow': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.4' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      animation: {
        'pulse-slow': 'pulse-slow 2s ease-in-out infinite',
        shimmer: 'shimmer 1.5s infinite linear',
      },
    },
  },
  plugins: [],
};
