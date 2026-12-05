/** VerumVine website – colours match the app. */
module.exports = {
  content: ['./*.html', './js/*.js'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      colors: {
        vine: { navy: '#0A2463', blue: '#1E5BB8', sky: '#8FD3FF', gold: '#E0A93B', bg: '#EEF5FF' },
      },
    },
  },
  plugins: [],
};
