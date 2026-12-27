import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "./",
  resolve: {
    // Phase 0 keeps src/physics/*.js beside the Phase 1 *.ts solver.
    extensions: [".ts", ".tsx", ".mts", ".js", ".mjs", ".json"],
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
  server: {
    host: "0.0.0.0",
    port: 5173,
  },
  preview: {
    host: "0.0.0.0",
    port: 4173,
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
