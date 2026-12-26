import type { VideoLinkData } from "../video/youtubeSync.js";
import type { MatchNote } from "../notes.js";
import {
  ANALYSIS_VERSION,
  isStale,
  isKnownBadEncoding,
  KNOWN_BAD_VERSIONS,
  type VersionMatcher,
} from "./analysisVersion.js";
import type { Identity, Perspective } from "./identity.js";
import type { LibraryStore, StoredGame } from "./libraryStore.js";
import { parsePlayerNames, type PlayerNames } from "./playerNames.js";

/** Marker so an unrelated JSON file can't be imported by accident. */
const KIND = "rmgr-viewer-project";
/** This file format's own version, independent of ANALYSIS_VERSION. */
export const FILE_VERSION = 3;

/**
 * An exported project: everything the app knows about a library except the
 * replay bytes themselves. Importing it on another machine (or another
 * browser) restores the library; the user then re-adds the replay folder to
 * watch or search, exactly as after a page refresh.
 */
export interface ProjectFile {
  readonly kind: typeof KIND;
  readonly fileVersion: number;
  readonly analysisVersion: number;
  readonly exportedAt: string;
  /**
   * The library rows as stored. Whole rows rather than just their summaries:
   * they also carry manualPerspectivePort (set by hand, must survive) and
   * contentHash/sourcePath/size, which let re-adding the folder match these
   * entries by the existing fast path instead of re-analyzing every file.
   */
  readonly games: readonly StoredGame[];
  readonly identity: SerializedIdentity;
  /** Keyed by replay id, as stored in localStorage by youtubeSync.ts. */
  readonly videoLinks: Readonly<Record<string, VideoLinkData>>;
  /** Keyed by replay id, as stored in localStorage by notes.ts. */
  readonly notes: Readonly<Record<string, readonly MatchNote[]>>;
  /** Keyed by session id (SessionGroup.id, from data/session.ts), as stored in localStorage by
   * sessionComments.ts. */
  readonly sessionComments: Readonly<Record<string, string>>;
  /** Keyed by "myChar_oppChar" (a directed character-id pair, from router.ts's matchup route),
   * as stored in localStorage by matchupComments.ts. */
  readonly matchupComments: Readonly<Record<string, string>>;
  /**
   * Hand-set player identity overrides, keyed by the game's stable id (`f_<fileId>` for v7
   * replays, else the timestamp+frames id), so renaming, moving or metadata-editing a file never
   * orphans one. FILE_VERSION 1 files keyed these by content hash instead; they are still read
   * and re-keyed by id as matching games are seen. Version 3 adds "neither" and rejected names.
   */
  readonly perspectiveOverrides: Readonly<Record<string, Perspective>>;
  readonly playerNames?: PlayerNames;
  /** Optional extra fields carried by desktop SQLite exports. */
  readonly pins?: readonly string[];
  readonly practice?: Readonly<Record<string, Record<string, number>>>;
}

/**
 * The file stores name sets as arrays. Converted back to sets by `identityOf()`.
 */
export interface SerializedIdentity {
  readonly displayName: string;
  readonly aliases: readonly string[];
  readonly notMe?: readonly string[];
}

/** The usable Identity for a parsed project file. */
export function identityOf(file: ProjectFile): Identity {
  return {
    displayName: file.identity?.displayName ?? "",
    aliases: new Set(
      (file.identity?.aliases ?? []).filter((a) => typeof a === "string"),
    ),
    ...(file.identity?.notMe && { notMe: new Set(file.identity.notMe) }),
  };
}

/** A file that isn't a usable project export (wrong kind, newer format, not JSON). */
export class ProjectFileError extends Error {}

/** A project file written by a newer app version than this one understands. */
export class ProjectFileTooNewError extends ProjectFileError {}

export interface ImportProjectResult {
  /** Entries actually stored - everything except known-bad encodings (see isKnownBadEncoding()). */
  readonly imported: number;
  /**
   * Of the imported entries, how many are on an older analysis version - they're shown using
   * their cached stats right away (see libraryPersistence.ts's loadPersistedLibrary()) and get
   * recomputed automatically once the user reconnects the original replay folder.
   */
  readonly pendingRecompute: number;
}

export function buildProjectFile(
  games: readonly StoredGame[],
  identity: Identity,
  videoLinks: Readonly<Record<string, VideoLinkData>>,
  notes: Readonly<Record<string, readonly MatchNote[]>> = {},
  sessionComments: Readonly<Record<string, string>> = {},
  matchupComments: Readonly<Record<string, string>> = {},
  perspectiveOverrides: Readonly<Record<string, Perspective>> = {},
  playerNames?: PlayerNames,
): ProjectFile {
  return {
    kind: KIND,
    fileVersion: FILE_VERSION,
    analysisVersion: ANALYSIS_VERSION,
    exportedAt: new Date().toISOString(),
    games: [...games],
    identity: {
      displayName: identity.displayName,
      aliases: [...identity.aliases],
      ...(identity.notMe?.size && { notMe: [...identity.notMe] }),
    },
    videoLinks,
    notes,
    sessionComments,
    matchupComments,
    perspectiveOverrides,
    ...(playerNames && { playerNames }),
  };
}

/**
 * Valid JSON, laid out one record per line: each game and each video link
 * gets its own line, and the records themselves stay compact. Fully
 * pretty-printing would bloat the file (thousands of lines per game's stats);
 * a single line would make a diff unreadable. This way a project file kept in
 * git shows one changed line per changed game.
 */
export function serializeProjectFile(file: ProjectFile): Blob {
  const j = (value: unknown): string => JSON.stringify(value);
  const listLines = (items: readonly string[]): string =>
    items
      .map((line, i) => `    ${line}${i < items.length - 1 ? "," : ""}`)
      .join("\n");

  const games = listLines(file.games.map((g) => j(g)));
  const videoLinks = listLines(
    Object.entries(file.videoLinks).map(([id, link]) => `${j(id)}: ${j(link)}`),
  );
  const notes = listLines(
    Object.entries(file.notes).map(([id, list]) => `${j(id)}: ${j(list)}`),
  );
  const sessionComments = listLines(
    Object.entries(file.sessionComments).map(
      ([id, comment]) => `${j(id)}: ${j(comment)}`,
    ),
  );
  const matchupComments = listLines(
    Object.entries(file.matchupComments).map(
      ([id, comment]) => `${j(id)}: ${j(comment)}`,
    ),
  );

  const perspectiveOverrides = listLines(
    Object.entries(file.perspectiveOverrides).map(
      ([key, perspective]) => `${j(key)}: ${j(perspective)}`,
    ),
  );

  const text = [
    "{",
    `  "kind": ${j(file.kind)},`,
    `  "fileVersion": ${j(file.fileVersion)},`,
    `  "analysisVersion": ${j(file.analysisVersion)},`,
    `  "exportedAt": ${j(file.exportedAt)},`,
    `  "identity": ${j(file.identity)},`,
    `  "games": [`,
    games,
    `  ],`,
    `  "videoLinks": {`,
    videoLinks,
    `  },`,
    `  "notes": {`,
    notes,
    `  },`,
    `  "sessionComments": {`,
    sessionComments,
    `  },`,
    `  "matchupComments": {`,
    matchupComments,
    `  },`,
    ...(file.pins ? [`  "pins": ${j(file.pins)},`] : []),
    ...(file.practice ? [`  "practice": ${j(file.practice)},`] : []),
    ...(file.playerNames ? [`  "playerNames": ${j(file.playerNames)},`] : []),
    `  "perspectiveOverrides": {`,
    perspectiveOverrides,
    `  }`,
    "}",
    "",
  ]
    // Drop the empty line an empty games/videoLinks/notes/sessionComments/matchupComments list
    // would leave behind.
    .filter((line) => line !== "")
    .join("\n")
    .concat("\n");

  return new Blob([text], { type: "application/json" });
}

export function parseProjectFile(text: string): ProjectFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ProjectFileError("not valid JSON");
  }
  const file = raw as Partial<ProjectFile> | null;
  if (file?.kind !== KIND) {
    throw new ProjectFileError("not an rmgr-viewer project file");
  }
  if (typeof file.fileVersion !== "number") {
    throw new ProjectFileError("unsupported project file version");
  }
  if (file.fileVersion > FILE_VERSION) {
    throw new ProjectFileTooNewError("project file is from a newer version");
  }
  let playerNames: PlayerNames | undefined;
  if (file.playerNames !== undefined) {
    try {
      playerNames = parsePlayerNames(file.playerNames);
    } catch {
      throw new ProjectFileError("invalid player names");
    }
  }
  return {
    kind: KIND,
    fileVersion: file.fileVersion,
    analysisVersion: file.analysisVersion ?? 0,
    exportedAt: file.exportedAt ?? "",
    games: file.games ?? [],
    identity: {
      displayName:
        typeof file.identity?.displayName === "string"
          ? file.identity.displayName
          : "",
      aliases: Array.isArray(file.identity?.aliases)
        ? file.identity.aliases
        : [],
      ...(Array.isArray(file.identity?.notMe) && {
        notMe: file.identity.notMe.filter((name) => typeof name === "string"),
      }),
    },
    videoLinks: file.videoLinks ?? {},
    notes: file.notes ?? {},
    sessionComments: file.sessionComments ?? {},
    matchupComments: file.matchupComments ?? {},
    perspectiveOverrides: Object.fromEntries(
      Object.entries(file.perspectiveOverrides ?? {}).filter(
        ([, value]) =>
          value === "neither" ||
          value === 0 ||
          value === 1 ||
          value === 2 ||
          value === 3,
      ),
    ),
    ...(Array.isArray(file.pins)
      ? { pins: file.pins.filter((key) => typeof key === "string") }
      : {}),
    ...(file.practice && typeof file.practice === "object"
      ? { practice: file.practice }
      : {}),
    ...(playerNames && { playerNames }),
  };
}

/**
 * Merges an imported project into the local library. Never clears: an import
 * adds to what's already there. Only entries with a genuinely broken encoding
 * (isKnownBadEncoding()) are dropped - an older analysis version alone isn't a
 * reason to discard a game, since the user importing a project file often
 * doesn't have the original replay handy to trigger a recompute (that's the
 * point of exporting a portable project file in the first place). Those
 * entries are still imported and shown with their cached stats; they get
 * recomputed automatically once the replay folder is re-added.
 */
export async function mergeProjectFile(
  file: ProjectFile,
  store: LibraryStore,
  knownBad: readonly VersionMatcher[] = KNOWN_BAD_VERSIONS,
): Promise<ImportProjectResult> {
  // StoredGame already carries analysisVersion/formatVersion/
  // recorderSchemaVersion - exactly isKnownBadEncoding()'s VersionedEntry shape.
  const usable = file.games.filter((g) => !isKnownBadEncoding(g, knownBad));
  const writes = new Map(usable.map((game) => [game.id, game]));
  const overrides = new Map(Object.entries(file.perspectiveOverrides));
  if (overrides.size) {
    const existing = await (store.readSnapshot?.() ?? store.getAll());
    for (const game of [...existing, ...usable]) {
      const row = writes.get(game.id) ?? game;
      const perspective =
        overrides.get(row.id) ?? overrides.get(row.contentHash);
      if (
        perspective !== undefined &&
        perspective !== row.manualPerspectivePort
      ) {
        writes.set(row.id, { ...row, manualPerspectivePort: perspective });
      }
    }
  }
  if (writes.size) {
    const games = [...writes.values()];
    if (store.restoreMany) await store.restoreMany(games);
    else await store.putMany(games);
  }
  return {
    imported: usable.length,
    pendingRecompute: usable.filter((g) => isStale(g, knownBad)).length,
  };
}
