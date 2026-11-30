import { sportsappTailwindPreset } from '@sportsapp/ui-tokens/tailwind';

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  presets: [sportsappTailwindPreset],
  theme: {
    extend: {},
  },
  plugins: [],
};
