import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'node',
    include: ['packages/**/*.test.ts', 'src/**/*.test.{ts,js}', 'functions/src/**/*.test.ts'],
  },
  resolve: {
    alias: {
      '@tracker/contracts': path.resolve(__dirname, 'packages/contracts/src/index.ts'),
      '@tracker/domain': path.resolve(__dirname, 'packages/domain/src/index.ts'),
    },
  },
});
