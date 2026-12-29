import { join } from "@tauri-apps/api/path";
import { open } from "@tauri-apps/plugin-dialog";
import { exists, readDir, readFile, stat, watch } from "@tauri-apps/plugin-fs";
import { Store } from "@tauri-apps/plugin-store";

/** Thin wrapper over the Tauri plugins; the single seam unit tests mock. */
export interface DirEntryInfo {
  name: string;
  isDirectory: boolean;
}

export type WatchEvent = {
  kind: "create" | "modify" | "remove" | "other";
  paths: string[];
};

export interface FsAdapter {
  join(...parts: string[]): Promise<string>;
  exists(path: string): Promise<boolean>;
  readDir(path: string): Promise<DirEntryInfo[]>;
  /** `mtime` is milliseconds since the epoch. */
  stat(path: string): Promise<{ size: number; mtime: number }>;
  readFile(path: string): Promise<Uint8Array>;
  watch(root: string, cb: (e: WatchEvent) => void): Promise<() => void>;
  pickDirectory(): Promise<string | null>;
  getSavedRoot(): Promise<string | null>;
  saveRoot(path: string): Promise<void>;
}

const STORE_FILE = "settings.json";
const ROOT_KEY = "libraryRoot";

function kindOf(type: unknown): WatchEvent["kind"] {
  if (typeof type === "object" && type !== null) {
    if ("create" in type) return "create";
    if ("modify" in type) return "modify";
    if ("remove" in type) return "remove";
  }
  return "other";
}

export const tauriFs: FsAdapter = {
  join: (...parts) => join(...parts),
  exists: (path) => exists(path),
  async readDir(path) {
    const entries = await readDir(path);
    return entries.map((e) => ({ name: e.name, isDirectory: e.isDirectory }));
  },
  async stat(path) {
    const s = await stat(path);
    return { size: s.size, mtime: s.mtime?.getTime() ?? 0 };
  },
  readFile: (path) => readFile(path),
  watch: (root, cb) =>
    watch(
      root,
      (event) => cb({ kind: kindOf(event.type), paths: event.paths }),
      { recursive: true, delayMs: 1000 },
    ),
  async pickDirectory() {
    // Without `recursive`, Tauri refuses to read any subfolder.
    const picked = await open({ directory: true, recursive: true });
    return typeof picked === "string" ? picked : null;
  },
  async getSavedRoot() {
    const store = await Store.load(STORE_FILE);
    return (await store.get<string>(ROOT_KEY)) ?? null;
  },
  async saveRoot(path) {
    const store = await Store.load(STORE_FILE);
    await store.set(ROOT_KEY, path);
    await store.save();
  },
};
