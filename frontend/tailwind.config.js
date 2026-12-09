/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        cc: {
          silver: '#DDE3E8',
          aubergine: '#3A0F34',
          marigold: '#EAAA00',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        nav: ['Manrope', 'sans-serif'],
        heading: ['Outfit', 'sans-serif'],
      },
      boxShadow: {
        glass: '0 16px 40px -16px rgba(58, 15, 52, 0.2)',
        marigold: '0 10px 26px -8px rgba(234, 170, 0, 0.45)',
      },
    },
  },
  plugins: [],
};
