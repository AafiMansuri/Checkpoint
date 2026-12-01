/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0e1116', panel: '#161b22', panel2: '#1d232c', line: '#2a323d',
        ink: '#e6edf3', dim: '#8b98a7', accent: '#4fd1c5', warn: '#f6ad55', danger: '#f56565', good: '#68d391'
      },
      fontFamily: { sans: ['"Segoe UI Variable"', '"Segoe UI"', 'system-ui', '-apple-system', 'sans-serif'] }
    }
  },
  plugins: []
}
