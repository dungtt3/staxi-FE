import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['packages/**/src/**/*.test.{ts,tsx}', 'apps/**/src/**/*.test.{ts,tsx}'],
    setupFiles: ['packages/basis/src/test/setup.ts'],
    css: false,
    /** Page tests render the whole antd tree; under a full parallel run they can exceed the 5 s default. */
    testTimeout: 20000,
  },
});
