/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        bgBase: '#F5F3FF',
        brandPrimary: '#5B21B6',
        accentLavender: '#7C3AED',
        surfaceCard: '#FFFFFF',
        colorBorder: '#DDD6FE',
        textPrimary: '#1E1B4B',
        textMuted: '#6D28D9',
        colorSuccess: '#1E9E6B',
        colorWarning: '#D98A2B',

        // Backward compatibility mappings with locked palette
        softLinen: '#F5F3FF',
        platinumSilver: '#DDD6FE',
        midnightOnyx: '#1E1B4B',
        deepCharcoal: '#3B0764',
        deepEmerald: '#5B21B6',
        deepImperialBlue: '#7C3AED',
        steelGray: '#6D28D9',
      },
      backgroundImage: {
        'brand-gradient': 'linear-gradient(90deg, #5B21B6 0%, #7C3AED 100%)',
        'dark-logo-gradient': 'linear-gradient(90deg, #FFFFFF 0%, #C4B5FD 100%)',
      },
      fontFamily: {
        serif: ['"Space Grotesk"', 'sans-serif'],
        sans: ['Inter', 'sans-serif'],
        jakarta: ['"Plus Jakarta Sans"', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
