import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0B0D12',
        surface: '#12151C',
        ink: '#E8E6E1',
        muted: '#8A8F9C',
        amber: { DEFAULT: '#F2B35E', soft: '#F2B35E22' },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      borderRadius: { card: '20px' },
    },
  },
  plugins: [],
};

export default config;
