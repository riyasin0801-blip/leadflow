/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        softLinen: '#FAFAF7',
        platinumSilver: '#E2E8F0',
        midnightOnyx: '#0C0F17',
        deepCharcoal: '#1A1F2C',
        deepEmerald: '#0F5132',
        deepImperialBlue: '#1A3B8A',
        steelGray: '#7F8C9D',
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', 'serif'],
        sans: ['Inter', 'sans-serif'],
      },
    },
  },
  plugins: [],
}

