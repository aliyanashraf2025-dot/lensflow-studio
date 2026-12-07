/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      colors: {
        brand: { 50: '#eef2ff', 100: '#e0e7ff', 200: '#c7d2fe', 500: '#6366f1', 600: '#4f46e5', 700: '#4338ca', 900: '#312e81' },
      },
      keyframes: { fade: { from: { opacity: 0 } }, up: { from: { opacity: 0, transform: 'translateY(12px)' } } },
      animation: { fade: 'fade .15s ease-out', up: 'up .2s ease-out' },
    },
  },
  plugins: [],
};
