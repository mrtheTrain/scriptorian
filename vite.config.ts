/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
    environment: "node",
    testTimeout: 30000,
    coverage: { include: ["src/lib/**", "scripts/insights/**", "src/components/**", "src/pages/**"], reporter: ["text-summary", "text"] },
  },
  build: {
    rollupOptions: {
      output: {
        // React and Firebase change rarely, so returning readers reuse them from the cache.
        manualChunks(id: string) {
          if (/node_modules\/(react|react-dom|react-router|scheduler)\//.test(id)) return "react";
          // The study companion's SDKs load only when someone first asks a question.
          if (/node_modules\/(firebase\/(ai|app-check)|@firebase\/(ai|app-check))\//.test(id)) return "firebase-ai";
          if (/node_modules\/(firebase|@firebase)\//.test(id)) return "firebase";
        },
      },
    },
  },
});
