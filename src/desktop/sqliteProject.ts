import { collectUserData, importPlayerNames } from "../data/userData";
import type { ProjectFile } from "../data/projectFile";
import type { StoredGame } from "../data/libraryStore";
import type { Identity, Perspective } from "../data/identity";
import { PLAYER_NAMES_KEY, type LibraryStorage } from "../data/libraryStorage";
import { parsePlayerNames } from "../data/playerNames";
import type { Annotation, Change, Repository } from "./repository";

export const prefixes = {
  identity: "rmgr-viewer-identity",
  playerNames: PLAYER_NAMES_KEY,
  notes: "rmgr_notes_",
  sessionComments: "rmgr_session_comment_",
  matchupComments: "rmgr_matchup_comment_",
  videoLinks: "rmgr_yt_link_",
  practice: "rmgr-viewer-platform-v1-",
  pins: "rmgr-viewer-pin-",
};
export function parseKey(name: string) {
  for (const kind of Object.keys(prefixes) as (keyof typeof prefixes)[]) {
    const prefix = prefixes[kind];
    const isSingleton = kind === "identity" || kind === "playerNames";
    if (isSingleton ? name === prefix : name.startsWith(prefix))
      return { kind, key: name.slice(prefix.length) };
  }
}
export function decode(name: string, raw: string): Annotation {
  const info = parseKey(name);
  if (!info) throw new Error("Unknown library key");
  if (info.kind === "playerNames") {
    return {
      kind: info.kind,
      key: info.key,
      value: parsePlayerNames(JSON.parse(raw)),
    };
  }
  const value =
    info.kind === "pins"
      ? true
      : info.kind === "sessionComments" || info.kind === "matchupComments"
        ? raw
        : JSON.parse(raw);
  if (value == null) throw new Error("Empty annotation");
  return { ...info, value } as Annotation;
}

// Match the synchronous storage contract used by the player. Queue deltas in
// edit order and keep failed edits available for a retry before close.
export class SqliteProject implements LibraryStorage {
  readonly removed = new Map<string, string>();
  readonly archived = new Map<string, string>();
  async setRemoved(id: string, name: string | null) {
    await this.flush();
    await this.repo.editAnnotations([
      { kind: "removed", key: id, value: name },
    ]);
    if (name === null) this.removed.delete(id);
    else this.removed.set(id, name);
  }
  async trash(id: string, name: string, archive: boolean) {
    await this.flush();
    if (!(await this.repo.trashRecording(id, archive))) return false;
    (archive ? this.archived : this.removed).set(id, name);
    return true;
  }
  private keys?: string[];
  private values = new Map<string, string>();
  private perspectives = new Map<string, Perspective>();
  private perspectiveTail: Promise<unknown> = Promise.resolve();
  private pending: Change[] = [];
  private writing?: Promise<void>;
  constructor(
    private repo: Repository,
    items: Annotation[],
    private onFailure: () => void,
  ) {
    for (const item of items) {
      if (item.kind === "removed" || item.kind === "archived") {
        this[item.kind].set(item.key, item.value);
        continue;
      }
      if (item.kind === "perspectiveOverrides") {
        this.perspectives.set(item.key, item.value);
        continue;
      }
      this.values.set(
        prefixes[item.kind] + item.key,
        item.kind === "pins"
          ? "1"
          : typeof item.value === "string"
            ? item.value
            : JSON.stringify(item.value),
      );
    }
  }
  get length() {
    return this.values.size;
  }
  key(index: number) {
    return (this.keys ??= [...this.values.keys()])[index] ?? null;
  }
  getItem(name: string) {
    return this.values.get(name) ?? null;
  }
  setItem(name: string, raw: string) {
    if (this.values.get(name) === raw) return;
    const item = decode(name, raw);
    this.keys = undefined;
    this.values.set(name, raw);
    this.queue(item);
  }
  removeItem(name: string) {
    const info = parseKey(name);
    this.keys = undefined;
    if (info && this.values.delete(name)) this.queue({ ...info, value: null });
  }
  private queue(item: Change) {
    this.pending.push(item);
    if (!this.writing) void this.flushAnnotations().catch(this.onFailure);
  }
  async flush() {
    await this.perspectiveTail;
    await this.flushAnnotations();
  }
  private flushAnnotations(): Promise<void> {
    if (!this.pending.length) return Promise.resolve();
    if (!this.writing)
      this.writing = Promise.resolve().then(() => this.drain());
    return this.writing;
  }
  private async drain() {
    try {
      while (this.pending.length) {
        const batch = this.pending.slice();
        await this.repo.editAnnotations(batch);
        this.pending.splice(0, batch.length);
      }
    } finally {
      // Release the writer in the same turn as the final queue check. A later
      // promise callback could otherwise strand an edit queued in between.
      this.writing = undefined;
    }
  }
  exportProject(games: StoredGame[], identity?: Identity): ProjectFile {
    const pins: string[] = [];
    const practice: Record<string, Record<string, number>> = Object.create(
      null,
    );
    for (const [name, value] of this.values) {
      const info = parseKey(name);
      if (info?.kind === "pins") pins.push(info.key);
      if (info?.kind === "practice") practice[info.key] = JSON.parse(value);
    }
    return {
      ...collectUserData(this, Object.fromEntries(this.perspectives), identity),
      games,
      pins,
      practice,
    };
  }
  async importExtras(file: ProjectFile) {
    importPlayerNames(file, this);
    for (const key of file.pins ?? []) this.setItem(prefixes.pins + key, "1");
    for (const [key, marks] of Object.entries(file.practice ?? {}))
      this.setItem(prefixes.practice + key, JSON.stringify(marks));
    await this.withPerspectives(async () => {
      const overrides = new Map(Object.entries(file.perspectiveOverrides));
      for (const row of file.games) {
        if (
          row.manualPerspectivePort != null &&
          !overrides.has(row.id) &&
          !overrides.has(row.contentHash)
        ) {
          overrides.set(row.id, row.manualPerspectivePort);
        }
      }
      const edits = new Map<string, Perspective>();
      if (overrides.size) {
        for (const row of await this.repo.store.readSnapshot()) {
          const port = overrides.get(row.id) ?? overrides.get(row.contentHash);
          if (port === undefined) continue;
          edits.set(row.id, port);
          overrides.delete(row.id);
          overrides.delete(row.contentHash);
        }
      }
      for (const [key, value] of overrides) {
        this.perspectives.set(key, value);
        this.queue({ kind: "perspectiveOverrides", key, value });
      }
      await this.flushAnnotations();
      await this.persistPerspectives(edits);
    });
  }
  private withPerspectives<T>(work: () => Promise<T>): Promise<T> {
    const result = this.perspectiveTail.then(work);
    this.perspectiveTail = result.catch(() => {});
    return result;
  }
  private async persistPerspectives(
    changes: ReadonlyMap<string, Perspective | null>,
  ) {
    if (!changes.size) return;
    // Imported annotations may still be in the storage queue. Commit them first.
    await this.flushAnnotations();
    const removedHashes = await this.repo.setPerspectives(changes);
    for (const hash of removedHashes) this.perspectives.delete(hash);
    for (const [id, port] of changes) {
      if (port === null) this.perspectives.delete(id);
      else this.perspectives.set(id, port);
    }
  }
  setPerspectives(changes: ReadonlyMap<string, Perspective | null>) {
    const edits = new Map(changes);
    return this.withPerspectives(() => this.persistPerspectives(edits));
  }
  applyPerspectives() {
    return this.withPerspectives(async () => {
      const updates = new Map<string, Perspective>();
      const changed: { id: string; port: Perspective }[] = [];
      if (!this.perspectives.size) return changed;
      for (const row of await this.repo.store.readSnapshot()) {
        const legacy =
          row.contentHash !== row.id && this.perspectives.has(row.contentHash);
        const port =
          this.perspectives.get(row.id) ??
          this.perspectives.get(row.contentHash);
        if (port === undefined) continue;
        if (legacy || row.manualPerspectivePort !== port)
          updates.set(row.id, port);
        if (row.manualPerspectivePort !== port)
          changed.push({ id: row.id, port });
      }
      await this.persistPerspectives(updates);
      return changed;
    });
  }
}
