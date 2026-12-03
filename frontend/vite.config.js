import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// `npm run build` writes the finished app into server/web, which FastAPI serves.
// `npm run dev` runs a dev server on :5173 that forwards API and WebSocket calls to FastAPI on :8000.
export default defineConfig({
  plugins: [react()],
  build: { outDir: "../server/web", emptyOutDir: true },
  server: {
    proxy: {
      "/api": "http://localhost:8000",
      "/ws": { target: "ws://localhost:8000", ws: true },
    },
  },
});
