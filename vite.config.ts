import { copyFileSync, cpSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

// Pages and Tauri have separate entry points. Never ship the desktop shell
// (or the sample library) as part of the public player.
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
                "public/replays/20260822-222803-Harold-George-23.rmgr",
                "dist-pages/demo.rmgr",
              );
            },
          },
        ],
      }
    : {
        base: "/",
        server: { port: 5183 },
      },
);
