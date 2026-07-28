/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        bgBase: '#F7F5FA',
        brandPrimary: '#3D1E6D',
        accentLavender: '#906BE3',
        surfaceCard: '#FFFFFF',
        colorBorder: '#E4DFF0',
        textPrimary: '#1F1533',
        textMuted: '#7A6F94',
        colorSuccess: '#1E9E6B',
        colorWarning: '#D98A2B',

        // Backward compatibility mappings with locked palette
        softLinen: '#F7F5FA',
        platinumSilver: '#E4DFF0',
        midnightOnyx: '#3D1E6D',
        deepCharcoal: '#2D1454',
        deepEmerald: '#3D1E6D',
        deepImperialBlue: '#906BE3',
        steelGray: '#7A6F94',
      },
      backgroundImage: {
        'brand-gradient': 'linear-gradient(90deg, #3D1E6D 0%, #906BE3 100%)',
        'dark-logo-gradient': 'linear-gradient(90deg, #FFFFFF 0%, #C9B6F5 100%)',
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
