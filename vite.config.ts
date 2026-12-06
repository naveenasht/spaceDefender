import { defineConfig } from "vite";
import { resolve } from "node:path";

// index.html is the 3D game; classic.html is the original 2D Phaser version.
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        classic: resolve(import.meta.dirname, "classic.html"),
      },
    },
  },
});
