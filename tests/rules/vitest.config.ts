import { defineConfig } from "vitest/config";

// Firestore rules tests: run with `npm run test:rules` (starts the Firestore emulator around them).
export default defineConfig({
  test: { include: ["tests/rules/**/*.test.ts"], environment: "node", testTimeout: 30000, fileParallelism: false },
});
