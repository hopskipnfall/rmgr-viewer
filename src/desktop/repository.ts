import { invoke } from "@tauri-apps/api/core";
import type { LibraryStore, StoredGame } from "../data/libraryStore";
import type { ProjectFile } from "../data/projectFile";

type Annotations = {
  identity: ProjectFile["identity"];
  notes: ProjectFile["notes"][string];
  sessionComments: string;
  matchupComments: string;
  videoLinks: ProjectFile["videoLinks"][string];
  perspectiveOverrides: ProjectFile["perspectiveOverrides"][string];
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
  const store: LibraryStore = {
    async getAll() {
      const all: StoredGame[] = [];
      for (;;) {
        const next = await page(all.at(-1)?.id);
        if (!next.length) return all;
        all.push(...next);
      }
    },
    putMany: (games) =>
      games.length ? call("put", { games }) : Promise.resolve(),
    delete: (id) => call("delete", { id }),
    clear: () => call("clear"),
  };

  return {
    store,
    create: () => call("create"),
    publish: (
      root: string,
      games: number,
      annotations: number,
      recovery: string,
    ) => call("publish", { root, games, annotations, recovery }),
    page,
    get: async (id: string) => (await call<StoredGame[]>("get", { id }))[0],
    byPath: (path: string) => call<StoredGame[]>("byPath", { path }),
    recovery: () => call<string>("readRecovery"),
    readAnnotations: () => call<Annotation[]>("readAnnotations"),
    editAnnotations: (changes: readonly Change[]) =>
      call("editAnnotations", { changes }),
    beginAnalysis: (game: StoredGame, version: number) =>
      call<string>("beginAnalysis", {
        id: game.id,
        hash: game.contentHash,
        version,
      }),
    cancelAnalysis: (ticket: string) => call("cancelAnalysis", { ticket }),
    finishAnalysis: (ticket: string, game: StoredGame) =>
      call("finishAnalysis", { ticket, game }),
  };
}

export type Repository = ReturnType<typeof desktopRepository>;
export function lookupLibrary(root: string) {
  return invoke<string | null>("lookup_library", { root });
}
