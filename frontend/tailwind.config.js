/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#F4F6F9',
          100: '#E6EBF2',
          200: '#CBD5E1',
          300: '#94A3B8',
          400: '#64748B',
          500: '#2B3A4E',
          600: '#182230',
          700: '#101823',
          800: '#0B1119',
          900: '#06090E',
        },
        gold: {
          50: '#FBF7EE',
          100: '#F4EBD6',
          200: '#E6D4AD',
          300: '#D4B67B',
          400: '#C29A4E',
          500: '#B5893D',
          600: '#9A7029',
          700: '#7D591E',
        }
      },
      fontFamily: {
        sans: ['DM Sans', 'system-ui', '-apple-system', 'sans-serif'],
        serif: ['Playfair Display', 'Georgia', 'serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      }
    },
  },
  plugins: [],
}
