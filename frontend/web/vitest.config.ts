import { defineConfig } from 'vitest/config';

// Unit tests run in jsdom (DOMParser, document) with Node's Web Crypto and streams.
export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
    setupFiles: ['src/test/setup.ts'],
    // @likec4/icons uses extensionless ESM imports that only a bundler resolves
    server: { deps: { inline: [/@likec4\/icons/] } },
  },
});
