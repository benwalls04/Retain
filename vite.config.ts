import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss(), cloudflare()],
  // Fail when the port is taken, so a check never runs against another checkout's app.
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});
