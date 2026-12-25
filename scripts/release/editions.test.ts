import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { editionConfig, mergePatch } from "./editions";

const prod = editionConfig("prod");
const dev = editionConfig("dev");

describe("edition configs", () => {
  it("keeps the permanent prod identity", () => {
    expect(prod.productName).toBe("RMGR Viewer");
    expect(prod.identifier).toBe("dev.12cb.rmgr-viewer");
    expect(prod.bundle.fileAssociations).toHaveLength(1);
  });

  it("gives dev its own names and no .rmgr registration", () => {
    expect(dev.productName).toBe("RMGR Viewer Dev");
    expect(dev.mainBinaryName).toBe("rmgr-viewer-dev");
    expect(dev.identifier).toBe("dev.12cb.rmgr-viewer.dev");
    expect(dev.app.windows.map((window) => window.title)).toEqual([
      "RMGR Viewer Dev",
    ]);
    expect(dev.bundle).not.toHaveProperty("fileAssociations");
    expect(dev.bundle.linux.deb).not.toHaveProperty("files");
    expect(dev.bundle.linux.rpm).not.toHaveProperty("files");
    expect(JSON.stringify(dev)).not.toMatch(/mime|x-rmgr|RMGR\.Replay/i);
  });

  it("builds NSIS and no MSI on Windows", () => {
    for (const config of [prod, dev]) {
      expect(config.bundle.targets).toEqual([
        "nsis",
        "appimage",
        "deb",
        "rpm",
        "dmg",
      ]);
      expect(config.bundle).not.toHaveProperty("windows");
    }
    const mac = JSON.parse(
      readFileSync("src-tauri/tauri.macos.conf.json", "utf8"),
    );
    expect(mac.bundle.macOS.signingIdentity).toBe("-");
  });

  it("gives each edition its own updater public key entry", () => {
    expect(prod.plugins.updater.pubkey).toBeTruthy();
    expect(dev.plugins.updater.pubkey).toBeTruthy();
    expect(dev.plugins.updater.pubkey).not.toBe(prod.plugins.updater.pubkey);
    expect(prod.bundle).not.toHaveProperty("createUpdaterArtifacts");
  });
});

describe("mergePatch", () => {
  it("follows JSON merge patch", () => {
    expect(
      mergePatch({ a: { b: 1, c: [1, 2] }, d: 1 }, { a: { c: [3] }, d: null }),
    ).toEqual({ a: { b: 1, c: [3] } });
  });
});
