import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/integration/**/*.test.ts'],
    testTimeout: 20000,
  },
  resolve: {
    alias: {
      '@tracker/domain': path.resolve(__dirname, 'packages/domain/src/index.ts'),
    },
  },
});
