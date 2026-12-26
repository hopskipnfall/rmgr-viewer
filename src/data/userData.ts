import {
  libraryStorage,
  PLAYER_NAMES_KEY,
  type LibraryStorage,
} from "./libraryStorage";
import { normalizeName, type Identity, type Perspective } from "./identity.js";
import type { MatchNote } from "../notes.js";
import type { VideoLinkData } from "../video/youtubeSync.js";
import { buildProjectFile, type ProjectFile } from "./projectFile.js";
import {
  mergeName,
  parsePlayerNames,
  type PlayerNames,
} from "./playerNames.js";

/**
 * Maps the user-authored data kept in the library (notes, session/matchup comments, identity,
 * YouTube links, player names) to a ProjectFile. These key formats are owned by notes.ts,
 * sessionComments.ts, matchupComments.ts, identity.ts and youtubeSync.ts; they're mirrored here
 * so the whole set can be scanned without knowing which ids exist.
 */
const NOTES_PREFIX = "rmgr_notes_";
const SESSION_PREFIX = "rmgr_session_comment_";
const MATCHUP_PREFIX = "rmgr_matchup_comment_";
const VIDEO_PREFIX = "rmgr_yt_link_";
const IDENTITY_KEY = "rmgr-viewer-identity";

function keysOf(storage: LibraryStorage): string[] {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key) keys.push(key);
  }
  return keys;
}

function parseJson(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function readProjectPlayerNames(
  storage: LibraryStorage = libraryStorage(),
): PlayerNames | undefined {
  try {
    const raw = storage.getItem(PLAYER_NAMES_KEY);
    return raw === null ? undefined : parsePlayerNames(JSON.parse(raw));
  } catch {
    return undefined;
  }
}

/** Restore new name edits while keeping current edits to the same names or ports. */
export function importPlayerNames(
  file: ProjectFile,
  storage: LibraryStorage = libraryStorage(),
) {
  const incoming = file.playerNames;
  if (!incoming) return;
  const current = readProjectPlayerNames(storage);
  const currentNames = new Set(
    Object.keys(current?.aliases ?? {}).map(normalizeName),
  );
  const newAliases = Object.entries(incoming.aliases).filter(
    ([name]) => !currentNames.has(normalizeName(name)),
  );
  const overrides = { ...incoming.overrides, ...current?.overrides };
  if (current) {
    for (const [id, ports] of Object.entries(incoming.overrides)) {
      if (Object.hasOwn(current.overrides, id)) {
        overrides[id] = { ...ports, ...current.overrides[id] };
      }
    }
  }
  let merged: PlayerNames;
  try {
    merged = parsePlayerNames({
      aliases: { ...Object.fromEntries(newAliases), ...current?.aliases },
      overrides,
    });
  } catch {
    // Two valid profiles can introduce a cycle when combined. Keep existing
    // aliases and add the incoming aliases that can be applied safely.
    merged = { aliases: current?.aliases ?? {}, overrides };
    for (const [from, to] of newAliases) {
      try {
        merged = mergeName(merged, from, to);
      } catch {
        continue;
      }
    }
  }
  if (Object.keys(merged.aliases).length || Object.keys(overrides).length) {
    storage.setItem(PLAYER_NAMES_KEY, JSON.stringify(merged));
  }
}

/** Everything in scope, as a ProjectFile (no cached games; perspective overrides are passed in). */
export function collectUserData(
  storage: LibraryStorage,
  perspectiveOverrides: Readonly<Record<string, Perspective>> = {},
  identity?: Identity,
): ProjectFile {
  const notes: Record<string, MatchNote[]> = {};
  const sessionComments: Record<string, string> = {};
  const matchupComments: Record<string, string> = {};
  const videoLinks: Record<string, VideoLinkData> = {};
  for (const key of keysOf(storage)) {
    const raw = storage.getItem(key);
    if (key.startsWith(NOTES_PREFIX)) {
      const parsed = parseJson(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        notes[key.slice(NOTES_PREFIX.length)] = parsed as MatchNote[];
      }
    } else if (key.startsWith(SESSION_PREFIX)) {
      if (raw) sessionComments[key.slice(SESSION_PREFIX.length)] = raw;
    } else if (key.startsWith(MATCHUP_PREFIX)) {
      if (raw) matchupComments[key.slice(MATCHUP_PREFIX.length)] = raw;
    } else if (key.startsWith(VIDEO_PREFIX)) {
      const parsed = parseJson(raw) as Partial<VideoLinkData> | null;
      if (parsed && typeof parsed.videoId === "string") {
        videoLinks[key.slice(VIDEO_PREFIX.length)] = parsed as VideoLinkData;
      }
    }
  }
  const idRaw = parseJson(storage.getItem(IDENTITY_KEY)) as {
    displayName?: unknown;
    aliases?: unknown;
    notMe?: unknown;
  } | null;
  const aliases =
    idRaw && Array.isArray(idRaw.aliases)
      ? idRaw.aliases.filter((a): a is string => typeof a === "string")
      : [];
  const notMe = Array.isArray(idRaw?.notMe)
    ? idRaw.notMe.filter((name): name is string => typeof name === "string")
    : [];
  const displayName =
    idRaw && typeof idRaw.displayName === "string" ? idRaw.displayName : "";
  return buildProjectFile(
    [],
    identity ?? {
      displayName,
      aliases: new Set(aliases),
      notMe: new Set(notMe),
    },
    videoLinks,
    notes,
    sessionComments,
    matchupComments,
    perspectiveOverrides,
    readProjectPlayerNames(storage),
  );
}
