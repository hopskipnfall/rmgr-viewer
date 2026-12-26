import { libraryStorage, type LibraryStorage } from "../data/libraryStorage";

const prefix = "rmgr-viewer-pin-";
export const pinKey = (characterId: number) => prefix + characterId;

export function migratePins(storage: LibraryStorage = libraryStorage()) {
  const previous: { key: string; characterId: number }[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key?.startsWith(prefix + "[")) continue;
    try {
      const parts: unknown = JSON.parse(key.slice(prefix.length));
      if (
        Array.isArray(parts) &&
        parts.length === 3 &&
        typeof parts[0] === "boolean" &&
        typeof parts[1] === "string" &&
        typeof parts[2] === "number" &&
        Number.isInteger(parts[2])
      )
        previous.push({ key, characterId: parts[2] });
    } catch {
      // Leave unrecognized data untouched.
    }
  }
  for (const { key, characterId } of previous) {
    if (storage.getItem(key)) storage.setItem(pinKey(characterId), "1");
    storage.removeItem(key);
  }
}
