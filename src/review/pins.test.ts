import { expect, it } from "vitest";
import type { LibraryStorage } from "../data/libraryStorage";
import { migratePins, pinKey } from "./pins";

it("keeps pins under every former display name and migrates each character once", () => {
  const oldFox = 'rmgr-viewer-pin-[false,"Old Tag",1]';
  const oldPikachu = 'rmgr-viewer-pin-[false,"Another Tag",2]';
  const malformed = "rmgr-viewer-pin-[other data]";
  const keys = new Map([
    [oldFox, "1"],
    [oldPikachu, "1"],
    [pinKey(2), "1"],
    [malformed, "1"],
  ]);
  const storage: LibraryStorage = {
    get length() {
      return keys.size;
    },
    key: (i) => [...keys.keys()][i] ?? null,
    getItem: (key) => keys.get(key) ?? null,
    setItem: (key, value) => {
      keys.set(key, value);
    },
    removeItem: (key) => {
      keys.delete(key);
    },
  };
  migratePins(storage);
  const expected = [
    [pinKey(2), "1"],
    [malformed, "1"],
    [pinKey(1), "1"],
  ];
  expect([...keys]).toEqual(expected);
  keys.delete(pinKey(1));
  migratePins(storage);
  expect([...keys]).toEqual(expected.slice(0, 2));
});
