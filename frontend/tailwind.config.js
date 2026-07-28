/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Paleta modo oscuro nativo
        ink: {
          950: '#0a0a0b',
          900: '#111114',
          850: '#17171c',
          800: '#1e1e24',
          700: '#2a2a32',
          600: '#3a3a44',
        },
        accent: {
          DEFAULT: '#7c3aed', // violeta eléctrico
          soft: '#a78bfa',
          glow: '#8b5cf6',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 24px -4px rgba(124, 58, 237, 0.45)',
      },
    },
  },
  plugins: [],
};
