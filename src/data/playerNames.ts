import type { GamePortSummary, GameSummary } from "./gameSummary.js";
import {
  isUsablePlayerName,
  normalizeName,
  type Identity,
} from "./identity.js";

export type PlayerNames = {
  aliases: Record<string, string>;
  overrides: Record<string, Record<string, string>>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object") return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isValidName(value: unknown): value is string {
  return (
    typeof value === "string" &&
    isUsablePlayerName(value) &&
    !/\p{Cc}/u.test(value.trim())
  );
}

function aliasLookup(aliases: Record<string, string>): Map<string, string> {
  const links = new Map<string, string>();
  for (const [from, to] of Object.entries(aliases)) {
    if (!isValidName(from) || !isValidName(to)) {
      throw new Error("Enter a valid player name");
    }
    const key = normalizeName(from);
    const target = to.trim();
    if (links.has(key) && links.get(key) !== target) {
      throw new Error(`Conflicting aliases for ${from}`);
    }
    links.set(key, target);
  }

  const canonical = new Map<string, string>();
  for (const [key, target] of links) {
    const targetKey = normalizeName(target);
    if (
      key === targetKey ||
      (!links.has(targetKey) && !canonical.has(targetKey))
    ) {
      canonical.set(targetKey, target);
    }
  }

  for (const key of links.keys()) {
    const path = new Set<string>();
    let current = key;
    let name = canonical.get(current);
    while (name === undefined) {
      if (path.has(current)) throw new Error("Player aliases form a cycle");
      path.add(current);
      current = normalizeName(links.get(current)!);
      name = canonical.get(current);
    }
    for (const visited of path) canonical.set(visited, name);
  }
  return canonical;
}

function flattenAliases(
  aliases: Record<string, string>,
): Record<string, string> {
  const canonical = aliasLookup(aliases);
  return Object.fromEntries(
    Object.keys(aliases).map((from) => [
      from,
      canonical.get(normalizeName(from))!,
    ]),
  );
}

export function parsePlayerNames(value: unknown): PlayerNames {
  if (
    !isRecord(value) ||
    !isRecord(value.aliases) ||
    !isRecord(value.overrides)
  ) {
    throw new Error("Invalid player name settings");
  }
  const aliases = Object.fromEntries(
    Object.entries(value.aliases).map(([from, to]) => {
      if (!isValidName(from) || !isValidName(to)) {
        throw new Error("Invalid player alias");
      }
      return [from, to];
    }),
  );
  const overrides = Object.fromEntries(
    Object.entries(value.overrides).map(([gameId, ports]) => {
      if (!gameId.trim() || !isRecord(ports)) {
        throw new Error("Invalid game name overrides");
      }
      return [
        gameId,
        Object.fromEntries(
          Object.entries(ports).map(([port, name]) => {
            if (!/^(?:lobby:)?[0-3]$/.test(port) || !isValidName(name)) {
              throw new Error("Invalid player name override");
            }
            return [port, name.trim()];
          }),
        ),
      ];
    }),
  );
  return { aliases: flattenAliases(aliases), overrides };
}

export function mergeName(
  names: PlayerNames,
  from: string,
  to: string,
): PlayerNames {
  if (!isValidName(from) || !isValidName(to)) {
    throw new Error("Enter a valid player name");
  }
  const source = normalizeName(from);
  const entries = Object.entries(names.aliases).filter(
    ([name]) => normalizeName(name) !== source,
  );
  entries.push([from.trim(), to.trim()]);
  return {
    aliases: flattenAliases(Object.fromEntries(entries)),
    overrides: names.overrides,
  };
}

// The projected objects carry the link to the recorded values across resolver
// instances. Replacing the arrays with a fresh scan starts from its raw data.
const originalPorts = new WeakMap<GamePortSummary, string>();
const originalLobbies = new WeakMap<string[], string[]>();

function recordedName(port: GamePortSummary): string {
  return originalPorts.get(port) ?? port.playerName;
}

function rawLobby(lobby: string[]): string[] {
  return originalLobbies.get(lobby) ?? lobby;
}

export function recordedLobby(game: GameSummary): string[] {
  const original = game.lobbyNames && rawLobby(game.lobbyNames);
  if (original?.length) return original;
  return game.ports.map((port) => recordedName(port) || `P${port.port + 1}`);
}

export class NameResolver {
  private readonly canonical: Map<string, string>;

  constructor(private readonly names: PlayerNames) {
    this.canonical = aliasLookup(names.aliases);
  }

  resolve(raw: string): string {
    return this.canonical.get(normalizeName(raw)) ?? raw;
  }

  original(game: GameSummary, port: number): string {
    const player = game.ports.find((seat) => seat.port === port);
    return player ? recordedName(player) : "";
  }

  identity(profile: Identity): Identity {
    const aliases = new Set(
      [...profile.aliases].map((name) => this.resolve(name)),
    );
    const notMe =
      profile.notMe &&
      new Set([...profile.notMe].map((name) => this.resolve(name)));
    return { ...profile, aliases, ...(notMe ? { notMe } : {}) };
  }

  apply(game: GameSummary): void {
    const overrides = Object.hasOwn(this.names.overrides, game.id)
      ? this.names.overrides[game.id]
      : undefined;
    const originalPortsForGame = game.ports;
    const ports = originalPortsForGame.map((port) => {
      const raw = recordedName(port);
      const playerName = this.resolve(overrides?.[port.port] ?? raw);
      if (playerName === port.playerName) return port;
      const projected = { ...port, playerName };
      originalPorts.set(projected, raw);
      return projected;
    });
    if (ports.some((port, index) => port !== originalPortsForGame[index])) {
      game.ports = ports;
    }

    if (!game.lobbyNames) return;
    const raw = rawLobby(game.lobbyNames);
    const lobby = raw.map((name, index) => {
      if (!overrides) return this.resolve(name);
      const explicit = overrides[`lobby:${index}`];
      if (explicit !== undefined) return this.resolve(explicit);
      // The lobby drops empty entries, so a seat number is not a lobby index.
      const key = normalizeName(name);
      const seats = originalPortsForGame.filter(
        (port) => normalizeName(recordedName(port)) === key,
      );
      const soleSeat = seats.length === 1 ? seats[0] : undefined;
      const replacement = soleSeat && overrides[soleSeat.port];
      if (
        replacement !== undefined &&
        raw.filter((tag) => normalizeName(tag) === key).length === 1
      ) {
        return this.resolve(replacement);
      }
      return this.resolve(name);
    });
    if (lobby.some((name, index) => name !== game.lobbyNames?.[index])) {
      originalLobbies.set(lobby, raw);
      game.lobbyNames = lobby;
    }
  }
}
