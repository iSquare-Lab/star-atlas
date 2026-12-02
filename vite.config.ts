import { defineConfig } from 'vitest/config';

export default defineConfig({
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    // The layout tests read the stylesheet as text.
    css: { include: [/\/src\/styles\.css(\?|$)/] },
  },
});
