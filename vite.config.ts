/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { execSync } from "node:child_process";

/** Shown in the footer, so a report can say which version it was about. */
function build() {
  let commit = "dev";
  try {
    commit = execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    /* not a git checkout */
  }
  return { date: new Date().toISOString().slice(0, 10), commit };
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: { __BUILD__: JSON.stringify(build()) },
  test: {
    include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
    environment: "node",
    // Never the live project: a test must not reach the readers' database, whatever .env.local says.
    env: { VITE_FIREBASE_API_KEY: "", VITE_FIREBASE_PROJECT_ID: "", VITE_RECAPTCHA_SITE_KEY: "" },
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
