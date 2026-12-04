import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In development the UI talks to FastAPI through this proxy, so there is no CORS to configure.
const API_TARGET = process.env.API_TARGET ?? "http://127.0.0.1:8001";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": { target: API_TARGET, changeOrigin: true, rewrite: (p) => p.replace(/^\/api/, "") },
      "/media": { target: API_TARGET, changeOrigin: true },
      "/openapi.json": { target: API_TARGET, changeOrigin: true },
    },
  },
});
