import { defineConfig } from "vite";
import { resolve } from "node:path";
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        kiosk: resolve(import.meta.dirname, "index.html"),
        display: resolve(import.meta.dirname, "display.html"),
        staff: resolve(import.meta.dirname, "staff.html"),
      },
    },
  },
});
