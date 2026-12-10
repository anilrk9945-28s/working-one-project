/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        cc: {
          black: '#0A0A0A',
          blue: '#007BA7',
          rose: '#FF2D95',
          muted: '#B0B0B0',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        nav: ['Manrope', 'sans-serif'],
        heading: ['Outfit', 'sans-serif'],
      },
      boxShadow: {
        glass: '0 20px 48px -18px rgba(0, 0, 0, 0.85)',
        blueGlow: '0 10px 28px -8px rgba(0, 123, 167, 0.55)',
        roseGlow: '0 10px 28px -8px rgba(255, 45, 149, 0.48)',
      },
    },
  },
  plugins: [],
};
