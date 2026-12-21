import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// En développement, l'API tourne à côté (python -m kaman.dev) : même origine grâce au relais.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: { "/api": { target: "http://127.0.0.1:8000" } },
  },
  build: {
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    // Aucune police ni image en data: : la politique de sécurité n'accepte que des fichiers servis par nous.
    assetsInlineLimit: 0,
  },
});
