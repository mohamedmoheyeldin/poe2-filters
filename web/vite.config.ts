import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";

// The React pages build into the Worker's static assets (cloud/public/app). The Worker serves
// app/index.html for the React routes (see cloud/src/index.ts).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: "/app/",
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@filter": fileURLToPath(new URL("../cloud/src/filter", import.meta.url)),
      "@shared": fileURLToPath(new URL("../cloud/src/shared", import.meta.url)),
    },
  },
  // While watching (local dev) keep the folder, so wrangler dev keeps serving it; one-off builds clean it.
  // Watch builds (local dev) also use fixed file names: wrangler dev keeps serving the same paths.
  build: {
    outDir: "../cloud/public/app",
    emptyOutDir: !process.argv.includes("--watch"),
    rollupOptions: process.argv.includes("--watch")
      ? { output: { entryFileNames: "assets/[name].js", chunkFileNames: "assets/[name].js", assetFileNames: "assets/[name][extname]" } }
      : {},
  },
  server: { port: 5173, proxy: { "/api": "http://localhost:8788", "/download": "http://localhost:8788", "/oauth": "http://localhost:8788" } },
});
