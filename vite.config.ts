import { defineConfig } from "vite";
import { resolve } from "node:path";

// Root index.html is the games hub. The 2D Phaser game lives in space-attacker/.
// The 3D games are self-contained single-file pages in public/games/.
export default defineConfig({
  base: "./",
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        spaceAttacker: resolve(import.meta.dirname, "space-attacker/index.html"),
      },
    },
  },
});
