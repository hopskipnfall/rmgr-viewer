// Only library-owned keys use this adapter. Appearance and playback preferences
// always remain device-wide. The development web library uses localStorage.
export const PLAYER_NAMES_KEY = "rmgr-player-names";

export type LibraryStorage = Pick<
  Storage,
  "length" | "key" | "getItem" | "setItem" | "removeItem"
>;
let active: LibraryStorage | undefined;
export function libraryStorage(): LibraryStorage {
  return active ?? localStorage;
}
export function useLibraryStorage(storage: LibraryStorage) {
  active = storage;
}

// Before folder selection and during standalone playback, never read from or
// write into the old webview library.
export function useTemporaryStorage() {
  const scratch = new Map<string, string>();
  useLibraryStorage({
    get length() {
      return scratch.size;
    },
    key: (i) => [...scratch.keys()][i] ?? null,
    getItem: (k) => scratch.get(k) ?? null,
    setItem: (k, v) => {
      scratch.set(k, v);
    },
    removeItem: (k) => {
      scratch.delete(k);
    },
  });
}
