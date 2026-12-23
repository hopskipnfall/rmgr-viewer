import { libraryStorage } from "./data/libraryStorage";
import type { PortIndex } from "@hopskipnfall/rmgr";

const STORAGE_KEY_PREFIX = "rmgr-viewer-platform-v1-";
const PORTS: readonly PortIndex[] = [0, 1, 2, 3];

/** Where a player's logged choices under a side platform are kept, per game and port. */
export function practiceChoicesKey(gameId: string, port: PortIndex): string {
  return `${STORAGE_KEY_PREFIX}${gameId}-${port}`;
}

/**
 * Moves the choices logged under one game id to another (a v6 game re-recorded as v7 gets a new
 * id). Never overwrites: a port that already has choices under `toId` is left alone.
 */
export function migratePracticeChoices(fromId: string, toId: string): void {
  if (!fromId || !toId || fromId === toId) return;
  try {
    for (const port of PORTS) {
      const from = practiceChoicesKey(fromId, port);
      const to = practiceChoicesKey(toId, port);
      const choices = libraryStorage().getItem(from);
      if (choices === null || libraryStorage().getItem(to) !== null) continue;
      libraryStorage().setItem(to, choices);
      libraryStorage().removeItem(from);
    }
  } catch {
    // Ignore localStorage access errors
  }
}
