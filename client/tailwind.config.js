/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      boxShadow: {
        soft: '0 14px 40px rgba(23, 77, 58, 0.08)',
      },
    },
  },
  plugins: [],
}

