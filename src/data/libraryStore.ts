import type { Perspective } from "./identity.js";
import type { SerializedGameSummary } from "./gameSummary.js";

/**
 * One imported game's cached analysis, persisted in IndexedDB so the
 * library survives a page refresh without re-reading any replay files.
 * Only derived data lives here - never the raw `.rmgr` bytes (see
 * docs/superpowers/specs/2026-09-15-persistent-library-design.md §2).
 */
export interface StoredGame {
  /**
   * `f_<fileId>` for v7 files, else `gameIdFor(recordedAtEpochMillis, frameCount)` (see
   * `replayIdFor()`). Stable across metadata edits, unlike `contentHash`.
   */
  id: string;
  /** SHA-256 hex of the file's bytes - detects a changed file behind a known id (a metadata edit). */
  contentHash: string;
  /** `replay.header.version`. */
  formatVersion: number;
  /**
   * `replay.header.recorderSchemaVersion` for v5 files, or `replay.header.familyVersion`
   * for v6+ (reused to avoid an IndexedDB schema bump; pair with `formatVersion` when
   * matching). Split out `familyVersion` and `clientName` on the next DB schema bump.
   */
  recorderSchemaVersion: number;
  /** The ANALYSIS_VERSION `summary` was computed with. */
  analysisVersion: number;
  /** Path relative to the imported folder (`webkitRelativePath`), or the bare filename. */
  sourcePath: string;
  size: number;
  lastModified: number;
  manualPerspectivePort: Perspective | null;
  summary: SerializedGameSummary;
}

export interface LibraryStore {
  getAll(): Promise<StoredGame[]>;
  /** Borrow immutable cached rows for import planning without copying every game's counters. */
  readSnapshot?(): Promise<readonly StoredGame[]>;
  /** Inserts or overwrites (by `id`) every entry in one transaction. */
  putMany(games: readonly StoredGame[]): Promise<void>;
  /** Updates only the manual perspective on matching rows in one transaction. */
  setPerspectives?(
    changes: ReadonlyMap<string, Perspective | null>,
  ): Promise<void>;
  /** Restores user-authored row fields alongside cached analysis, if stored separately. */
  restoreMany?(games: readonly StoredGame[]): Promise<void>;
  delete(id: string): Promise<void>;
  /** Deletes every cached game ("Clear local data"). */
  clear(): Promise<void>;
}

const DB_NAME = "rmgr-viewer";
const DB_VERSION = 1;
const GAMES = "games";

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function openLibraryStore(
  factory: IDBFactory = indexedDB,
  dbName: string = DB_NAME,
): Promise<LibraryStore> {
  const openRequest = factory.open(dbName, DB_VERSION);
  openRequest.onupgradeneeded = () => {
    const db = openRequest.result;
    if (!db.objectStoreNames.contains(GAMES)) {
      db.createObjectStore(GAMES, { keyPath: "id" });
    }
  };
  const db = await requestResult(openRequest);

  return {
    getAll() {
      const store = db.transaction(GAMES).objectStore(GAMES);
      return requestResult(store.getAll() as IDBRequest<StoredGame[]>);
    },
    async putMany(games) {
      if (games.length === 0) return;
      const tx = db.transaction(GAMES, "readwrite");
      const store = tx.objectStore(GAMES);
      for (const game of games) store.put(game);
      await transactionDone(tx);
    },
    async setPerspectives(changes) {
      if (changes.size === 0) return;
      const tx = db.transaction(GAMES, "readwrite");
      const done = transactionDone(tx);
      const store = tx.objectStore(GAMES);
      for (const [id, port] of changes) {
        const request = store.get(id) as IDBRequest<StoredGame | undefined>;
        request.onsuccess = () => {
          const game = request.result;
          if (game) store.put({ ...game, manualPerspectivePort: port });
        };
      }
      await done;
    },
    async delete(id) {
      const tx = db.transaction(GAMES, "readwrite");
      tx.objectStore(GAMES).delete(id);
      await transactionDone(tx);
    },
    async clear() {
      const tx = db.transaction(GAMES, "readwrite");
      tx.objectStore(GAMES).clear();
      await transactionDone(tx);
    },
  };
}
