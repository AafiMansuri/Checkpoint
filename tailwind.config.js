/** @type {import('tailwindcss').Config} */
// Checkpoint palette: deep ink-violet "night" surfaces, volt lime for energy/progress,
// electric violet as the secondary, hot pink reserved for the alarm.
module.exports = {
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        void: '#0B0A12',
        deep: '#100E19',
        panel: '#16131F',
        raise: '#1F1B2B',
        edge: '#2E2840',
        ink: '#EEEAF6',
        mute: '#9A93AF',
        faint: '#625B77',
        volt: '#C6F135',
        plasma: '#8D7BFF',
        hot: '#FF3B6B',
        warn: '#FFC233'
      },
      fontFamily: {
        display: ['"Chakra Petch"', 'sans-serif'],
        sans: ['Barlow', '"Segoe UI"', 'system-ui', 'sans-serif']
      },
      boxShadow: {
        volt: '0 0 0 1px rgba(198,241,53,.5), 0 0 24px -4px rgba(198,241,53,.45)',
        plasma: '0 0 32px -8px rgba(141,123,255,.6)'
      }
    }
  },
  plugins: []
}
