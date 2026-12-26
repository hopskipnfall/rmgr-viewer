import { libraryStorage, type LibraryStorage } from "../data/libraryStorage";
import type { PortIndex } from "@hopskipnfall/rmgr";
import type { GameSummary } from "./gameSummary.js";

export interface Identity {
  displayName: string;
  aliases: Set<string>;
  notMe?: Set<string>;
}

export type Perspective = PortIndex | "neither";

export type ResolvedIdentity =
  | { kind: "me"; port: PortIndex }
  | { kind: "neither" }
  | { kind: "satOut" }
  | { kind: "unknown" };

const STORAGE_KEY = "rmgr-viewer-identity";

/**
 * Creates a default identity structure.
 */
export function createDefaultIdentity(initialName = ""): Identity {
  const aliases = new Set<string>();
  if (initialName) {
    aliases.add(initialName);
  }
  return {
    displayName: initialName || "",
    aliases,
  };
}

export function parseIdentity(raw: string): Identity {
  const value = JSON.parse(raw);
  if (typeof value?.displayName !== "string" || !Array.isArray(value.aliases))
    throw new Error("Invalid player profile");
  const names = (items: unknown[]) =>
    new Set(items.filter((a): a is string => typeof a === "string"));
  return {
    displayName: value.displayName,
    aliases: names(value.aliases),
    ...(Array.isArray(value.notMe) ? { notMe: names(value.notMe) } : {}),
  };
}

export function serializeIdentity(identity: Identity) {
  return {
    displayName: identity.displayName,
    aliases: [...identity.aliases],
    notMe: identity.notMe ? [...identity.notMe] : undefined,
  };
}

export function loadIdentity(storage?: LibraryStorage): Identity {
  try {
    const raw = (storage ?? libraryStorage()).getItem(STORAGE_KEY);
    if (raw) return parseIdentity(raw);
  } catch {
    // Older or unreadable library settings must not block playback.
  }
  return createDefaultIdentity();
}

export function saveIdentity(
  identity: Identity,
  storage: LibraryStorage = libraryStorage(),
): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(serializeIdentity(identity)));
}

export function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

export function isUsablePlayerName(name: string): boolean {
  const key = normalizeName(name);
  return (
    key.length > 0 && !/^(?:(?:p|player)\s*[1-4]|cpu(?:\s*[1-4])?)$/.test(key)
  );
}

function matchesName(name: string, names: ReadonlySet<string>): boolean {
  const key = normalizeName(name);
  for (const candidate of names) {
    if (normalizeName(candidate) === key) return true;
  }
  return false;
}

/** Checks if the recorded tag matches one of your saved names. */
export function matchesAlias(name: string, identity: Identity): boolean {
  return normalizeName(name).length > 0 && matchesName(name, identity.aliases);
}

/** Returns the two distinct, usable name keys for a 1v1. */
export function namedPair(summary: GameSummary): [string, string] | null {
  const [first, second] = summary.ports;
  if (
    summary.ports.length !== 2 ||
    !first ||
    !second ||
    !isUsablePlayerName(first.playerName) ||
    !isUsablePlayerName(second.playerName)
  ) {
    return null;
  }
  const firstName = normalizeName(first.playerName);
  const secondName = normalizeName(second.playerName);
  return firstName === secondName ? null : [firstName, secondName];
}

export function resolveIdentity(
  summary: GameSummary,
  identity: Identity,
): ResolvedIdentity {
  const override = summary.manualPerspectivePort;
  if (override === "neither") return { kind: "neither" };
  if (override != null && summary.ports.some(({ port }) => port === override)) {
    return { kind: "me", port: override };
  }

  const seated = summary.ports.filter(({ playerName }) =>
    matchesAlias(playerName, identity),
  );
  if (seated.length === 1 && seated[0])
    return { kind: "me", port: seated[0].port };

  const pair = namedPair(summary);
  if (seated.length === 0 && pair) {
    const lobbyMatches = summary.lobbyNames?.filter(
      (name) => isUsablePlayerName(name) && matchesAlias(name, identity),
    );
    if (
      lobbyMatches?.length === 1 &&
      pair.every((key) =>
        summary.lobbyNames?.some((name) => normalizeName(name) === key),
      )
    )
      return { kind: "satOut" };

    const notMe = identity.notMe;
    if (notMe && pair.every((name) => matchesName(name, notMe))) {
      return { kind: "neither" };
    }
  }

  return { kind: "unknown" };
}

/** Resolves which port is yours when the caller only needs a seat. */
export function resolvePerspectivePort(
  summary: GameSummary,
  identity: Identity,
): PortIndex | null {
  const resolution = resolveIdentity(summary, identity);
  return resolution.kind === "me" ? resolution.port : null;
}

/** Corrects the selected game and other games in the session with usable matching names. */
export function sessionCorrections(
  games: readonly GameSummary[],
  game: GameSummary,
  choice: Perspective,
): Map<string, Perspective> {
  const corrections = new Map<string, Perspective>();
  if (game.ports.length !== 2) return corrections;
  if (choice !== "neither" && !game.ports.some(({ port }) => port === choice)) {
    return corrections;
  }

  corrections.set(game.id, choice);
  const pair = namedPair(game);
  if (!pair) return corrections;

  const chosenPlayer = game.ports.find(({ port }) => port === choice);
  const chosenName = chosenPlayer
    ? normalizeName(chosenPlayer.playerName)
    : null;
  for (const candidate of games) {
    if (candidate.id === game.id || candidate.manualPerspectivePort != null)
      continue;
    const candidatePair = namedPair(candidate);
    if (!candidatePair) continue;
    if (choice === "neither") {
      if (pair.every((name) => candidatePair.includes(name))) {
        corrections.set(candidate.id, choice);
      }
    } else {
      const player = candidate.ports.find(
        ({ playerName }) => normalizeName(playerName) === chosenName,
      );
      if (player) corrections.set(candidate.id, player.port);
    }
  }
  return corrections;
}

/**
 * Returns the opponent port for a 2-player match given your port.
 */
export function resolveOpponentPort(
  summary: GameSummary,
  yourPort: PortIndex,
): PortIndex | null {
  if (summary.ports.length !== 2) return null;
  const opp = summary.ports.find((p) => p.port !== yourPort);
  return opp ? opp.port : null;
}

/**
 * Extracts and tallies all unique player names across all imported games,
 * ordered by frequency (descending). Empty names are excluded.
 */
export function extractAllPlayerNames(
  summaries: GameSummary[],
): { name: string; count: number }[] {
  const counts = new Map<string, { name: string; count: number }>();

  for (const summary of summaries) {
    if (summary.ports.length !== 2) continue;
    const seen = new Set<string>();
    for (const port of summary.ports) {
      const name = port.playerName.trim();
      const key = normalizeName(name);
      if (!isUsablePlayerName(name) || seen.has(key)) continue;
      seen.add(key);
      const entry = counts.get(key);
      if (entry) entry.count++;
      else counts.set(key, { name, count: 1 });
    }
  }

  const result = [...counts.values()];
  result.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return result;
}
