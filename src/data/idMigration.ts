import { migrateMatchNotes } from "../notes.js";
import { migratePracticeChoices } from "../practiceChoices.js";
import { migrateVideoLink } from "../video/youtubeSync.js";
import type { PersistImportResult } from "./libraryPersistence.js";

/**
 * Moves per-game user data (localStorage, keyed by game id) onto the ids a library import just
 * assigned: video links from the pre-persistence filename-based id, and video links, notes and
 * practice choices from the id a game had before it was re-recorded as a v7 file (see `previousId`).
 */
export function migrateUserDataIds(
  newIds: PersistImportResult["newIds"],
): void {
  for (const { id, legacyId, previousId } of newIds) {
    migrateVideoLink(legacyId, id);
    if (previousId) {
      migrateVideoLink(previousId, id);
      migrateMatchNotes(previousId, id);
      migratePracticeChoices(previousId, id);
    }
  }
}
