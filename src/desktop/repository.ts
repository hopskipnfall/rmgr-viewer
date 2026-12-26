import { invoke } from "@tauri-apps/api/core";
import type { LibraryStore, StoredGame } from "../data/libraryStore";
import type { Perspective } from "../data/identity";
import type { ProjectFile } from "../data/projectFile";
import type { PlayerNames } from "../data/playerNames";

type Annotations = {
  identity: ProjectFile["identity"];
  playerNames: PlayerNames;
  notes: ProjectFile["notes"][string];
  sessionComments: string;
  matchupComments: string;
  videoLinks: ProjectFile["videoLinks"][string];
  perspectiveOverrides: ProjectFile["perspectiveOverrides"][string];
  removed: string;
  archived: string;
  pins: boolean;
  practice: Record<string, number>;
};
export type Annotation = {
  [K in keyof Annotations]: {
    kind: K;
    key: string;
    value: Annotations[K];
  };
}[keyof Annotations];
export type Change =
  Annotation | { kind: keyof Annotations; key: string; value: null };

/** Bind every call to an immutable library ID, including late worker results.
 * Creation is explicit. A missing database must never become an empty library.
 */
export function desktopRepository(library: string) {
  const call = <T = void>(op: string, fields: Record<string, unknown> = {}) =>
    invoke<T>("library_request", { library, request: { op, ...fields } });
  const page = (after?: string) => call<StoredGame[]>("page", { after });
  let snapshot: Map<string, StoredGame> | undefined;
  // Serialize cache fills with catalog mutations, including failed operations.
  let tail: Promise<unknown> = Promise.resolve();
  // How many writers outside this module are at work, committing past the cache.
  let outside = 0;
  function queued<T>(work: () => Promise<T>): Promise<T> {
    const result = tail.then(work);
    tail = result.catch(() => {});
    return result;
  }
  const writing = new Set<Promise<unknown>>();
  let failed = 0;
  function write<T>(result: Promise<T>): Promise<T> {
    writing.add(result);
    void result.then(
      () => writing.delete(result),
      () => {
        failed++;
        writing.delete(result);
      },
    );
    return result;
  }
  async function settle() {
    await tail;
    while (writing.size) await Promise.allSettled([...writing]);
  }
  function mutate<T>(work: () => Promise<T>, update?: () => void): Promise<T> {
    return write(applied(work, update));
  }
  function applied<T>(work: () => Promise<T>, update?: () => void): Promise<T> {
    return queued(async () => {
      try {
        const result = await work();
        if (update) update();
        else snapshot = undefined;
        return result;
      } catch (error) {
        snapshot = undefined;
        throw error;
      }
    });
  }
  function readSnapshot() {
    return queued(async () => {
      if (!snapshot || outside) {
        const loaded = new Map<string, StoredGame>();
        let after: string | undefined;
        for (;;) {
          const next = await page(after);
          if (!next.length) break;
          for (const row of next) loaded.set(row.id, row);
          after = next.at(-1)!.id;
        }
        snapshot = loaded;
      }
      return [...snapshot.values()];
    });
  }
  function putMany(
    games: readonly StoredGame[],
    preservePerspectives: boolean,
  ) {
    if (!games.length) return Promise.resolve();
    const rows = structuredClone(games);
    return mutate(
      () => call("put", { games: rows, preservePerspectives }),
      () => {
        if (!snapshot) return;
        for (const row of rows) {
          const previous = snapshot.get(row.id);
          if (previous && preservePerspectives) {
            row.manualPerspectivePort = previous.manualPerspectivePort ?? null;
          }
          snapshot.set(row.id, row);
        }
      },
    );
  }
  const store = {
    readSnapshot,
    async getAll() {
      const rows = await readSnapshot();
      return structuredClone(
        rows.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
      );
    },
    putMany: (games) => putMany(games, true),
    restoreMany: (games) => putMany(games, false),
    delete: (id) =>
      mutate(
        () => call("delete", { id }),
        () => {
          snapshot?.delete(id);
        },
      ),
    clear: () => mutate(() => call("clear")),
  } satisfies LibraryStore;

  return {
    library,
    store,
    page,
    /** Rust is about to write. Serve nothing cached until the returned call. */
    external() {
      outside++;
      return () =>
        queued(async () => {
          outside--;
          snapshot = undefined;
        });
    },
    /** The current rows, after writes this module did not make. */
    reload: (ids: readonly string[]) =>
      queued(async () => {
        snapshot = undefined;
        const rows = await Promise.all(
          ids.map((id) => call<StoredGame[]>("get", { id })),
        );
        return rows.flat();
      }),
    /** Resolves once every write made so far has finished, well or not. */
    settle,
    /** How many writes have failed. */
    failures: () => failed,
    get: async (id: string) => (await call<StoredGame[]>("get", { id }))[0],
    byPath: (path: string) => call<StoredGame[]>("byPath", { path }),
    trashRecording: (id: string, archive: boolean) =>
      write(invoke<boolean>("trash_recording", { library, id, archive })),
    readAnnotations: () => call<Annotation[]>("readAnnotations"),
    editAnnotations: (changes: readonly Change[]) =>
      write(call("editAnnotations", { changes })),
    setPerspectives: (changes: ReadonlyMap<string, Perspective | null>) =>
      mutate(() =>
        call<string[]>("setPerspectives", { changes: [...changes] }),
      ),
    beginAnalysis: (game: StoredGame, version: number) =>
      write(
        call<string>("beginAnalysis", {
          id: game.id,
          hash: game.contentHash,
          version,
        }),
      ),
    cancelAnalysis: (ticket: string) =>
      write(call("cancelAnalysis", { ticket })),
    finishAnalysis: (ticket: string, game: StoredGame) =>
      mutate(() => call("finishAnalysis", { ticket, game })),
  };
}

export type Repository = ReturnType<typeof desktopRepository>;
export async function openDesktopRepository(root: string) {
  const id = await invoke<string>("open_library", { root });
  return desktopRepository(id);
}
