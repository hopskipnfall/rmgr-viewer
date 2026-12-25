// The Tauri config each edition builds with. Dev is a merge patch over prod,
// exactly as `tauri build --config` applies it.
import { readFileSync } from "node:fs";
import type { Edition } from "./version";

export const CONFIG_FILES: Record<Edition, string> = {
  prod: "src-tauri/tauri.conf.json",
  dev: "src-tauri/tauri.dev.conf.json",
};

interface Config {
  productName: string;
  mainBinaryName?: string;
  identifier: string;
  app: { windows: { title: string }[] };
  bundle: {
    targets: string[];
    fileAssociations?: unknown[];
    linux: Record<"deb" | "rpm", { files?: Record<string, string> }>;
  };
  plugins: { updater: { pubkey: string } };
}

export function mergePatch(target: unknown, patch: unknown): unknown {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return patch;
  const result: Record<string, unknown> =
    target && typeof target === "object" && !Array.isArray(target)
      ? { ...target }
      : {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete result[key];
    else result[key] = mergePatch(result[key], value);
  }
  return result;
}

export function editionConfig(edition: Edition): Config {
  const read = (file: string): unknown =>
    JSON.parse(readFileSync(file, "utf8"));
  const base = read(CONFIG_FILES.prod);
  return (
    edition === "prod" ? base : mergePatch(base, read(CONFIG_FILES.dev))
  ) as Config;
}
