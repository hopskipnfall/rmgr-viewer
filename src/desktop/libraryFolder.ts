import type { ReplayFileSource } from "../data/replayFileSource.js";
import type { DirEntryInfo, FsAdapter } from "./fsAdapter.js";

const isReplayName = (name: string): boolean =>
  name.toLowerCase().endsWith(".rmgr");

const MAX_STABILITY_SAMPLES = 60;

export function fromLibraryPath(
  fs: FsAdapter,
  root: string,
  relPath: string,
  stat: { size: number; mtime: number },
): ReplayFileSource {
  return {
    meta: { sourcePath: relPath, size: stat.size, lastModified: stat.mtime },
    name: relPath.split("/").pop() ?? relPath,
    read: async () => fs.readFile(await fs.join(root, ...relPath.split("/"))),
  };
}

export type RootState =
  | { kind: "unconfigured"; root: "" }
  | { kind: "ok"; root: string }
  | { kind: "missing"; root: string };

export async function resolveRoot(fs: FsAdapter): Promise<RootState> {
  const saved = await fs.getSavedRoot();
  if (saved) {
    return (await fs.exists(saved))
      ? { kind: "ok", root: saved }
      : { kind: "missing", root: saved };
  }
  return { kind: "unconfigured", root: "" };
}

/**
 * Recursively lists `*.rmgr` under `root` as lazy sources; reads no file bytes.
 * A subfolder that cannot be read goes to `onUnreadable` and does not stop the scan.
 */
export async function scanLibrary(
  fs: FsAdapter,
  root: string,
  ready?: () => Promise<void>,
  onUnreadable?: (relPath: string, error: unknown) => void,
): Promise<ReplayFileSource[]> {
  const sources: ReplayFileSource[] = [];
  async function walk(rel: string): Promise<void> {
    await ready?.();
    const dir = rel ? await fs.join(root, ...rel.split("/")) : root;
    let entries: DirEntryInfo[];
    try {
      entries = await fs.readDir(dir);
    } catch (err) {
      if (!rel) throw err;
      onUnreadable?.(rel, err);
      return;
    }
    for (const entry of entries) {
      // Hidden entries belong to sync tools and the like, and Tauri refuses to read them.
      if (entry.name.startsWith(".")) continue;
      await ready?.();
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory) {
        await walk(childRel);
      } else if (isReplayName(entry.name)) {
        const abs = await fs.join(root, ...childRel.split("/"));
        await ready?.();
        try {
          const info = await fs.stat(abs);
          if (info.size > 0)
            sources.push(fromLibraryPath(fs, root, childRel, info));
        } catch (err) {
          // Recorders sometimes rename a file between listing and stat.
          // Keep scanning sibling files, but surface real filesystem errors.
          if (await fs.exists(abs)) throw err;
        }
      }
    }
  }
  await walk("");
  return sources;
}

export interface LibraryWatcherHandlers {
  /** Import one stable file; rejects on parse failure. */
  onSource(source: ReplayFileSource): Promise<void>;
  onRemove(sourcePath: string): void;
  /** Called after the single retry also fails. */
  onError(sourcePath: string, error: unknown): void;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Watches `root` and feeds stable new/changed `*.rmgr` files to
 * `handlers.onSource`. Events for a path already being processed are
 * coalesced into that run. Returns a stop function.
 */
export async function startWatcher(
  fs: FsAdapter,
  root: string,
  handlers: LibraryWatcherHandlers,
  opts: { stabilityMs?: number; ready?: () => Promise<void> } = {},
): Promise<() => void> {
  const stabilityMs = opts.stabilityMs ?? 1000;
  const prefix = root.replace(/[\\/]+$/, "");
  let stopped = false;
  // Coalesce events during stabilization. A write during import, however,
  // requires a fresh sample after the current bytes have been processed.
  const inFlight = new Map<string, boolean>();

  const relOf = (abs: string): string | null => {
    const norm = abs.replace(/\\/g, "/");
    const p = prefix.replace(/\\/g, "/") + "/";
    return norm.startsWith(p) ? norm.slice(p.length) : null;
  };

  /** Two stats `stabilityMs` apart with equal size; null if the file vanished. */
  async function waitStable(
    abs: string,
  ): Promise<{ size: number; mtime: number } | null> {
    try {
      await opts.ready?.();
      if (stopped) return null;
      let prev = await fs.stat(abs);
      for (let i = 0; i < MAX_STABILITY_SAMPLES; i++) {
        await sleep(stabilityMs);
        await opts.ready?.();
        if (stopped) return null;
        const next = await fs.stat(abs);
        if (next.size === prev.size && next.mtime === prev.mtime) return next;
        prev = next;
      }
    } catch {
      return null;
    }
    return null;
  }

  async function process(rel: string): Promise<void> {
    await opts.ready?.();
    if (stopped) return;
    const abs = await fs.join(root, ...rel.split("/"));
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      const stat = await waitStable(abs);
      if (!stat || !stat.size || stopped) return;
      try {
        inFlight.set(rel, false);
        await handlers.onSource(fromLibraryPath(fs, root, rel, stat));
        return;
      } catch (err) {
        lastError = err;
      }
    }
    handlers.onError(rel, lastError);
  }

  async function processChanges(rel: string) {
    try {
      do {
        inFlight.set(rel, false);
        await process(rel);
      } while (!stopped && inFlight.get(rel));
    } catch (err) {
      handlers.onError(rel, err);
    } finally {
      inFlight.delete(rel);
    }
  }

  const unwatch = await fs.watch(root, (event) => {
    if (stopped) return;
    for (const abs of event.paths) {
      const rel = relOf(abs);
      if (rel === null || !isReplayName(rel)) continue;
      if (event.kind === "remove") {
        handlers.onRemove(rel);
      } else if (event.kind === "create" || event.kind === "modify") {
        if (inFlight.has(rel)) inFlight.set(rel, true);
        else void processChanges(rel);
      }
    }
  });

  return () => {
    stopped = true;
    unwatch();
  };
}
