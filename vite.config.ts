import { defineConfig } from "vite";

// Served from the root of a custom domain (replay.12cb.dev) via GitHub
// Pages, not the default username.github.io/rmgr-viewer/ subpath - so this
// is always "/", not conditional on CI the way it used to be.
const base = "/";

export default defineConfig({
  base,
  server: {
    port: 5183,
  },
});
