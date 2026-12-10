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
  // review.html is the self-hosted desync labelling queue (see
  // review-server/). It is only built when REVIEW_BUILD=1, so it never ships
  // with the public site or the desktop app.
  build:
    process.env.REVIEW_BUILD === "1"
      ? {
          rollupOptions: {
            input: {
              main: resolve(__dirname, "index.html"),
              review: resolve(__dirname, "review.html"),
            },
          },
        }
      : {},
});
