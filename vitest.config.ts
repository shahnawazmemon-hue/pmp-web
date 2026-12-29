import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    restoreMocks: true,
    // A page test takes well under a second, but many times that on a busy machine (a build, Docker, a
    // simulator). These limits are for a test that hangs, not for a slow one.
    testTimeout: 30_000,
  },
});
