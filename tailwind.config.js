/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Times New Roman"', 'Times', 'Georgia', 'serif'],
        serif: ['"Times New Roman"', 'Times', 'Georgia', 'serif'],
        mono: ['"Times New Roman"', 'Times', 'Georgia', 'serif'],
      },
      colors: {
        navy: {
          50: '#f3f5f8',
          100: '#e2e7ef',
          200: '#c5cfe0',
          300: '#98aac7',
          400: '#6580a9',
          500: '#42608e',
          600: '#314b74',
          700: '#273c5e',
          800: '#1f304d',
          900: '#142033',
          950: '#0d1522',
        },
        paper: '#faf9f6',
      },
    },
  },
  plugins: [],
};
