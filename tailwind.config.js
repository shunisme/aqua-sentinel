/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: '#14191B', 2: '#465055', 3: '#626C71' },
        line: '#DDE1E2',
        page: '#F3F5F5',
        raised: '#EAEDED',
        water: { DEFAULT: '#0B6B8F', deep: '#08526E', tint: '#E1EEF3' },
        wet: { DEFAULT: '#C2301C', tint: '#FBE9E6' },
        amber: { DEFAULT: '#8F5B00', tint: '#FAF0DB' },
        ok: { DEFAULT: '#1D7348', tint: '#E4F2EA' },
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
