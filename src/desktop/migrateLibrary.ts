import { sha256Hex } from "../data/importer";
import { parseProjectFile } from "../data/projectFile";
import type { StoredGame } from "../data/libraryStore";
import { isKnownBadEncoding } from "../data/analysisVersion";
import type { FsAdapter } from "./fsAdapter";
import { scanLibrary } from "./libraryFolder";
import { PROJECT_FILE_NAME } from "./projectSync";
import { decode, parseKey } from "./sqliteProject";
import type { Annotation, Repository } from "./repository";

export async function legacySnapshot(
  fs: FsAdapter,
  root: string,
  storage: Storage,
  rows: StoredGame[],
) {
  const files: Record<string, string> = {};
  for (const suffix of ["", ".bak.1", ".bak.2", ".bak.3"]) {
    const name = PROJECT_FILE_NAME + suffix;
    const file = await fs.join(root, name);
    if (await fs.exists(file))
      files[name] = new TextDecoder("utf-8", { fatal: true }).decode(
        await fs.readFile(file),
      );
  }
  const local: Record<string, string> = {};
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key && parseKey(key)) local[key] = storage.getItem(key)!;
  }
  const project =
    files[PROJECT_FILE_NAME] === undefined
      ? undefined
      : parseProjectFile(files[PROJECT_FILE_NAME]);
  return { root, rows, files, local, project };
}
type Snapshot = Awaited<ReturnType<typeof legacySnapshot>>;

// The old IndexedDB has no root column. Only bytes from the enumerated
// directory can establish a match. Never open a path supplied by a cache.
export async function matchRecordings(
  fs: FsAdapter,
  snapshot: Snapshot,
  signal: AbortSignal,
  progress: (n: number, total: number) => void,
) {
  const sources = await scanLibrary(fs, snapshot.root, async () =>
    signal.throwIfAborted(),
  );
  const known = new Map<string, StoredGame>();
  const sizes = new Set<number>();
  for (const row of [...(snapshot.project?.games ?? []), ...snapshot.rows]) {
    if (!isKnownBadEncoding(row)) {
      known.set(row.contentHash, row);
      sizes.add(row.size);
    }
  }
  const matched = new Map<string, StoredGame>();
  const conflicts = new Set<string>();
  for (const [i, source] of sources.entries()) {
    signal.throwIfAborted();
    progress(i + 1, sources.length);
    if (!sizes.has(source.meta.size)) continue;
    const row = known.get(await sha256Hex(await source.read()));
    if (!row || conflicts.has(row.id)) continue;
    const previous = matched.get(row.id);
    if (previous && previous.contentHash !== row.contentHash) {
      conflicts.add(row.id);
      matched.delete(row.id);
      continue;
    }
    matched.set(row.id, {
      ...row,
      ...source.meta,
      summary: { ...row.summary, sourceName: source.name },
    });
  }
  signal.throwIfAborted();
  return [...matched.values()];
}

export function migrationAnnotations(snapshot: Snapshot, games: StoredGame[]) {
  const items = new Map<string, Annotation>();
  const add = (entry: Annotation) =>
    items.set(JSON.stringify([entry.kind, entry.key]), entry);
  const ids = new Set(games.map((g) => g.id));
  const hashes = new Map(games.map((g) => [g.contentHash, g.id]));
  for (const g of games) {
    if (g.manualPerspectivePort != null)
      add({
        kind: "perspectiveOverrides",
        key: g.id,
        value: g.manualPerspectivePort,
      });
  }
  for (const [name, raw] of Object.entries(snapshot.local)) {
    const info = parseKey(name);
    if (!info) continue;
    const gameKey =
      info.kind === "practice" ? info.key.replace(/-[0-3]$/, "") : info.key;
    if (
      info.kind === "notes" ||
      info.kind === "videoLinks" ||
      info.kind === "practice"
    ) {
      if (!ids.has(gameKey)) continue;
    } else if (info.kind === "pins") {
      // Pins include the player's name. Keep unrelated identities in recovery.
      try {
        if (JSON.parse(info.key)[1] !== snapshot.project?.identity.displayName)
          continue;
      } catch {
        continue;
      }
    } else continue;
    try {
      add(decode(name, raw));
    } catch {
      /* Retain undecodable legacy entries in recovery. */
    }
  }
  const project = snapshot.project;
  if (project) {
    add({ kind: "identity", key: "", value: project.identity });
    for (const kind of [
      "notes",
      "videoLinks",
      "matchupComments",
      "sessionComments",
    ] as const) {
      for (const [key, value] of Object.entries(project[kind])) {
        if (value == null) throw new Error("Invalid project annotation");
        add({ kind, key, value } as Annotation);
      }
    }
    for (const key of project.pins ?? [])
      add({ kind: "pins", key, value: true });
    for (const [key, value] of Object.entries(project.practice ?? {}))
      add({ kind: "practice", key, value });
    // Stable ID overrides take precedence over the legacy content hash.
    const overrides = project.perspectiveOverrides;
    for (const [key, value] of Object.entries(overrides)) {
      const id = hashes.get(key) ?? key;
      add({
        kind: "perspectiveOverrides",
        key: id,
        value: overrides[id] ?? value,
      });
    }
  }
  return [...items.values()];
}

// SQLite reconstructs rows with a different object key order.
function canonical(value: unknown): string {
  return JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
}
export async function stageLibrary(
  repo: Repository,
  snapshot: Snapshot,
  games: StoredGame[],
  items: Annotation[],
  signal: AbortSignal,
  beforePublish = () => {},
) {
  signal.throwIfAborted();
  await repo.create();
  for (let i = 0; i < games.length; i += 64) {
    signal.throwIfAborted();
    await repo.store.putMany(games.slice(i, i + 64));
  }
  await repo.editAnnotations(items);
  const expected = new Map(games.map((game) => [game.id, game]));
  let cursor: string | undefined;
  for (;;) {
    signal.throwIfAborted();
    const page = await repo.page(cursor);
    if (!page.length) break;
    for (const row of page) {
      if (canonical(row) !== canonical(expected.get(row.id)))
        throw new Error("Recording verification failed");
      expected.delete(row.id);
      cursor = row.id;
    }
  }
  const order = (a: Annotation, b: Annotation) =>
    canonical(a).localeCompare(canonical(b));
  if (
    expected.size ||
    canonical((await repo.readAnnotations()).sort(order)) !==
      canonical([...items].sort(order))
  )
    throw new Error("Library verification failed");
  signal.throwIfAborted();
  const { files, local, rows, root } = snapshot;
  beforePublish();
  await repo.publish(
    root,
    games.length,
    items.length,
    JSON.stringify({ root, files, local, rows }),
  );
}
