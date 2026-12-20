/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#15231f',
        muted: '#64736d',
        forest: '#146b50',
        lime: '#c9ee78',
        paper: '#f6f7f3',
      },
      boxShadow: {
        card: '0 12px 35px rgba(21, 35, 31, .07)',
      },
    },
  },
  plugins: [],
}
