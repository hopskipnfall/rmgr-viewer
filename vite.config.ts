import { copyFileSync, cpSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

// Pages and Tauri have separate entry points. Never ship the desktop shell
// (or the sample recordings) as part of the public player.
export default defineConfig(({ mode }) =>
  mode === "pages"
    ? {
        root: "pages",
        base: "./",
        publicDir: "../public",
        build: {
          outDir: "../dist-pages",
          emptyOutDir: true,
          copyPublicDir: false,
          rollupOptions: {
            input: {
              home: resolve("pages/index.html"),
              embed: resolve("pages/embed.html"),
            },
          },
        },
        plugins: [
          {
            name: "replay-demo-assets",
            writeBundle() {
              for (const dir of ["characters", "fonts"])
                cpSync("public/" + dir, "dist-pages/" + dir, {
                  recursive: true,
                });
              copyFileSync("public/rewind.svg", "dist-pages/rewind.svg");
              copyFileSync(
                "public/replays/20260825-105731-George-Harold.rmgr",
                "dist-pages/demo.rmgr",
              );
            },
          },
        ],
      }
    : {
        base: "/",
        server: { port: 5183 },
        plugins: [
          {
            // Only tests use the sample recordings.
            name: "omit-sample-replays",
            apply: "build",
            writeBundle({ dir }) {
              rmSync(resolve(dir!, "replays"), {
                recursive: true,
                force: true,
              });
            },
          },
        ],
      },
);
