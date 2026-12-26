import type { GameSummary } from "../data/gameSummary";
import {
  isUsablePlayerName,
  namedPair,
  normalizeName,
  resolveIdentity,
  type Identity,
  type Perspective,
} from "../data/identity";
import type { Session } from "./model";

export type IdentityGroup = {
  games: GameSummary[];
  sessions: number;
  named: boolean;
};

export function identityGroups(
  sessions: readonly Session[],
  identity: Identity,
): IdentityGroup[] {
  const opponents = new Set<string>();
  for (const { entries } of sessions) {
    for (const { me, opp } of entries) {
      const name = normalizeName(opp.playerName);
      if (isUsablePlayerName(name) && normalizeName(me.playerName) !== name) {
        opponents.add(name);
      }
    }
  }

  const groups: IdentityGroup[] = [];
  const namedGroups = new Map<string, IdentityGroup>();
  for (const session of sessions) {
    const seenGroups = new Set<IdentityGroup>();
    for (const game of session.group.games) {
      if (
        game.ports.length !== 2 ||
        resolveIdentity(game, identity).kind !== "unknown"
      ) {
        continue;
      }
      const pair = namedPair(game);
      const key = pair ? JSON.stringify(pair.sort()) : null;
      const existing = key === null ? undefined : namedGroups.get(key);
      const group = existing ?? { games: [], sessions: 0, named: key !== null };
      if (!existing) {
        groups.push(group);
        if (key !== null) namedGroups.set(key, group);
      }

      group.games.push(game);
      if (!seenGroups.has(group)) group.sessions++;
      seenGroups.add(group);
    }
  }

  const newestFirst = (a: GameSummary, b: GameSummary) =>
    b.recordedAt.getTime() - a.recordedAt.getTime();
  for (const group of groups) group.games.sort(newestFirst);

  const priority = (game: GameSummary) =>
    game.ports.filter(({ playerName }) =>
      opponents.has(normalizeName(playerName)),
    ).length;
  return groups.sort(
    (a, b) =>
      priority(a.games[0]!) - priority(b.games[0]!) ||
      newestFirst(a.games[0]!, b.games[0]!),
  );
}

export function groupChanges(
  group: IdentityGroup,
  choice: Perspective,
): Map<string, Perspective> {
  const [game] = group.games;
  if (!game) return new Map();
  if (choice === "neither") {
    return new Map(group.games.map(({ id }) => [id, choice]));
  }

  const player = game.ports.find(({ port }) => port === choice);
  if (!player) return new Map();
  if (!group.named) return new Map([[game.id, choice]]);

  const name = normalizeName(player.playerName);
  const changes = new Map<string, Perspective>();
  for (const candidate of group.games) {
    const match = candidate.ports.find(
      ({ playerName }) => normalizeName(playerName) === name,
    );
    if (match) changes.set(candidate.id, match.port);
  }
  return changes;
}
