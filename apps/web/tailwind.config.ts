import type { Config } from 'tailwindcss';
import { afyattudeTailwindPreset } from '@afyattude/ui-tokens';

const config: Config = {
  presets: [afyattudeTailwindPreset as unknown as Partial<Config>],
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {},
  },
  plugins: [],
};

export default config;
