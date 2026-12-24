// Only library-owned keys use this adapter. Appearance and playback preferences
// always remain device-wide. Web and pre-migration desktop use localStorage.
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
