import { defineConfig } from 'vitest/config';

// Unit tests run in jsdom (DOMParser, document) with Node's Web Crypto and streams.
export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
    setupFiles: ['src/test/setup.ts'],
    // A test's first call often loads a whole engine (diagram layout, icons, templates): about a second
    // alone, but past vitest's 5s default on a busy machine or CI runner, a different test each run.
    // 20s leaves room for that and still stops a test that hangs.
    testTimeout: 20_000,
    // @likec4/icons uses extensionless ESM imports that only a bundler resolves
    server: { deps: { inline: [/@likec4\/icons/] } },
    // ...and bundled once per run, not transformed again in every worker: the cloud icon sets took
    // 2.6s of each test file that loads icons (about 23 do), and past 60s when the machine was busy
    deps: { optimizer: { client: { enabled: true, include: ['@likec4/icons/aws', '@likec4/icons/azure', '@likec4/icons/gcp', '@likec4/icons/tech/aws', '@likec4/icons/tech/microsoft-azure', '@likec4/icons/tech/google-cloud'] } } },
  },
});
