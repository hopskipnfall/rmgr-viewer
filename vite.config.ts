import { defineConfig } from "vite";
import { resolve } from "node:path";

// Served from the root of a custom domain (replay.12cb.dev) via GitHub
// Pages, not the default username.github.io/rmgr-viewer/ subpath - so this
// is always "/", not conditional on CI the way it used to be.
const base = "/";

export default defineConfig({
  base,
  server: {
    port: 5183,
  },
  build: {
    rollupOptions: {
      // review.html is the self-hosted desync labelling queue (see
      // review-server/); it is a separate page and never touches index.html.
      input: {
        main: resolve(__dirname, "index.html"),
        review: resolve(__dirname, "review.html"),
      },
    },
  },
});
