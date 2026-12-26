import type { LibraryStorage } from "./libraryStorage";
import type { Identity, Perspective } from "./identity.js";
import type { MatchNote } from "../notes.js";
import type { VideoLinkData } from "../video/youtubeSync.js";
import { buildProjectFile, type ProjectFile } from "./projectFile.js";

/**
 * Maps the user-authored data kept in the library (notes, session/matchup comments, identity,
 * YouTube links) to a ProjectFile. These key formats are owned by notes.ts,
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
  );
}
