// NativeWind / Tailwind theme for Rally. Mirrors src/theme/tokens.ts.
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./App.{js,jsx,ts,tsx}', './app/**/*.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'media',
  theme: {
    extend: {
      colors: {
        teal: { 50: '#E6F6F4', 100: '#C5ECE7', 300: '#5FD0C4', 400: '#2FBFB0', 500: '#19B5A5', 600: '#0F9D8F', 700: '#0B7F74', 800: '#086B62', 900: '#06433D', 950: '#032B27' },
        coral: { 400: '#FF8A75', 500: '#FF6F59', 600: '#E85A45', 700: '#C94733' },
        slate: { 50: '#F8FAFC', 100: '#F1F5F9', 300: '#CBD5E1', 500: '#64748B', 700: '#334155', 900: '#1E293B' },
        cream: '#FBF7F0',
        success: '#16A34A',
        warning: '#D97706',
        danger: '#DC2626',
      },
      borderRadius: { card: '24px', button: '16px', chip: '999px', input: '14px', sheet: '28px' },
      fontFamily: { display: ['BarlowCondensed_700Bold'], body: ['Barlow_500Medium'], 'body-semi': ['Barlow_600SemiBold'] },
      fontSize: { hero: ['40px', '42px'], h1: ['32px', '36px'], h2: ['24px', '28px'], title: ['18px', '24px'], body: ['16px', '24px'], label: ['14px', '20px'], caption: ['12px', '16px'] },
      transitionDuration: { press: '120ms', fast: '180ms', base: '240ms', slow: '360ms' },
    },
  },
  plugins: [],
};
