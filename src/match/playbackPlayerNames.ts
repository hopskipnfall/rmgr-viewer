import type { GameSummary } from "../data/gameSummary.js";
import type { LoadedReplay } from "../replaySource.js";

/** Projects the library's port labels onto the replay used for playback. */
export function withPlaybackPlayerNames(
  loaded: LoadedReplay,
  summary: Pick<GameSummary, "ports">,
): LoadedReplay {
  const { replay } = loaded;
  const { matchStart } = replay;
  const names = matchStart.playerNames;
  if (
    summary.ports.every(({ port, playerName }) => names[port] === playerName)
  ) {
    return loaded;
  }

  const playerNames: [string, string, string, string] = [...names];
  for (const { port, playerName } of summary.ports) {
    playerNames[port] = playerName;
  }

  return {
    ...loaded,
    replay: { ...replay, matchStart: { ...matchStart, playerNames } },
  };
}
