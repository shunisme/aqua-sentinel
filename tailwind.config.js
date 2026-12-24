const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      // The values live in src/index.css, once for light and once for dark.
      colors: {
        ink: { DEFAULT: token('ink'), 2: token('ink-2'), 3: token('ink-3') },
        'on-ink': token('on-ink'),
        surface: token('surface'),
        line: token('line'),
        page: token('page'),
        raised: token('raised'),
        water: { DEFAULT: token('water'), deep: token('water-deep'), tint: token('water-tint') },
        wet: { DEFAULT: token('wet'), tint: token('wet-tint') },
        amber: { DEFAULT: token('amber') },
        ok: { DEFAULT: token('ok'), tint: token('ok-tint') },
      },
      fontFamily: {
        sans: ['"Archivo Variable"', 'system-ui', '-apple-system', '"Segoe UI"', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      borderRadius: { DEFAULT: '6px', md: '6px', lg: '8px', xl: '12px' },
    },
  },
  plugins: [],
};
