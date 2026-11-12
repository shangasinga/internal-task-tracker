import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['tests/rules/**/*.test.js'],
    testTimeout: 30000,
    hookTimeout: 30000,
  },
  resolve: {
    alias: {
      '@tracker/contracts': path.resolve(__dirname, 'packages/contracts/src/index.ts'),
      '@tracker/domain': path.resolve(__dirname, 'packages/domain/src/index.ts'),
    },
  },
});
