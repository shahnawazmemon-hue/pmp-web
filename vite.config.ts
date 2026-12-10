import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// In development the console calls the API on its own origin (/v1/...) and Vite forwards it to
// PMP_API: no CORS, exactly as in production, where one host serves both.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const api = env.PMP_API ?? "http://localhost:8080";
  return {
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: true, // Keycloak only accepts redirects to this port
      proxy: {
        "/v1": { target: api, changeOrigin: true },
        "/dev": { target: api, changeOrigin: true },
        "/actuator/health": { target: api, changeOrigin: true },
      },
    },
    build: {
      sourcemap: true,
    },
  };
});
