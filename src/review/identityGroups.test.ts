import { expect, it } from "vitest";
import type { GameSummary } from "../data/gameSummary";
import { createDefaultIdentity } from "../data/identity";
import { groupChanges, identityGroups } from "./identityGroups";
import { sessionsFor } from "./model";

function game(id: number, first: string, second: string): GameSummary {
  return {
    id: String(id),
    source: null,
    sourceName: "",
    recordedAt: new Date(id * 3000),
    frameCount: 60,
    stageId: 6,
    isComplete: true,
    ports: [
      { port: 0, playerName: first, characterId: 1, finalStocks: 2 },
      { port: 1, playerName: second, characterId: 2, finalStocks: 0 },
    ],
    statsByPort: {},
  };
}

it("groups normalized pairs across sessions and translates the newest game's port choice", () => {
  const oldest = game(1, "Ada", "Sol");
  const sameSession = game(2, "Ada", "Sol");
  const newest = game(3000, " sol ", "ADA");
  const differentPair = game(3001, "Ada", "Ned");
  const identity = createDefaultIdentity();
  const sessions = sessionsFor(
    [oldest, sameSession, newest, differentPair],
    identity,
  );
  const groups = identityGroups(sessions.slice().reverse(), identity);

  expect(groups).toEqual([
    { games: [differentPair], sessions: 1, named: true },
    { games: [newest, sameSession, oldest], sessions: 2, named: true },
  ]);
  const group = groups[1]!;
  expect(groupChanges(group, 0)).toEqual(
    new Map([
      [newest.id, 0],
      [sameSession.id, 1],
      [oldest.id, 1],
    ]),
  );
  expect(groupChanges(group, "neither")).toEqual(
    new Map([
      [newest.id, "neither"],
      [sameSession.id, "neither"],
      [oldest.id, "neither"],
    ]),
  );
  expect(groupChanges(group, 2).size).toBe(0);
});

it("keeps placeholder and duplicate names in individual rows and excludes resolved or non-1v1 games", () => {
  const placeholder = game(1, "P1", "Sol");
  const otherPlaceholder = game(2, "P1", "Sol");
  const ambiguous = game(3, "Sol", " sol ");
  const otherAmbiguous = game(4, "sol ", "Sol");
  const identity = createDefaultIdentity("Me");
  const solo = game(8, "Ada", "Sol");
  solo.ports.pop();
  const sessions = sessionsFor(
    [
      placeholder,
      otherPlaceholder,
      ambiguous,
      otherAmbiguous,
      game(5, "Me", "Sol"),
      { ...game(6, "Ada", "Sol"), manualPerspectivePort: "neither" },
      { ...game(7, "Ada", "Sol"), lobbyNames: ["Ada", "Sol", "Me"] },
      solo,
    ],
    identity,
  );

  const groups = identityGroups(sessions, identity);
  expect(groups).toEqual(
    [otherPlaceholder, placeholder, otherAmbiguous, ambiguous].map((game) => ({
      games: [game],
      sessions: 1,
      named: false,
    })),
  );
  expect(groupChanges(groups[2]!, 1)).toEqual(
    new Map([[otherAmbiguous.id, 1]]),
  );
});
