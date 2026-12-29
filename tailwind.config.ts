import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        deep: '#070B19',
        navy: '#0F172A',
        crimson: '#E11D48',
        cyber: '#38BDF8',
      },
      fontFamily: {
        tajawal: ['Tajawal', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
