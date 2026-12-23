import { ANALYSIS_VERSION, INDEX_ONLY } from "../data/analysisVersion";
import type { GameSummary } from "../data/gameSummary";
import type { AnalysisLane } from "../data/analysisLane";
import type { ReplayFileSource } from "../data/replayFileSource";

export function pendingGames(games: readonly GameSummary[], upgrade: boolean) {
  return games.flatMap(({ source, analysisVersion, isBundledSample }) =>
    !isBundledSample &&
    source &&
    analysisVersion !== undefined &&
    (upgrade
      ? analysisVersion >= 0 && analysisVersion < ANALYSIS_VERSION
      : analysisVersion === INDEX_ONLY)
      ? [source]
      : [],
  );
}

/** Only explicit button presses may dispatch a detector pass. Never persist that consent. */
export function libraryControls(
  lane: AnalysisLane,
  games: () => readonly GameSummary[],
  start: (files: ReplayFileSource[]) => void,
) {
  const panel = document.getElementById("libraryWork")!;
  const button = (id: string) =>
    document.getElementById(id) as HTMLButtonElement;
  const analyze = button("analyzeNew"),
    upgrade = button("upgradeStats"),
    pause = button("pauseLibrary"),
    stop = button("stopLibrary");
  const label = document.getElementById("libraryWorkLabel")!;
  let busy = false,
    paused = false,
    stopped = false;
  let task = "";
  function render() {
    const pending = busy ? 0 : pendingGames(games(), false).length;
    const older = busy ? 0 : pendingGames(games(), true).length;
    panel.hidden = !busy && !pending && !older && !stopped;
    pause.hidden = stop.hidden = !busy;
    pause.disabled = stop.disabled = stopped;
    pause.textContent = paused ? "Resume" : "Pause";
    analyze.hidden = !pending;
    upgrade.hidden = !older;
    analyze.textContent = "Analyze new (" + pending + ")";
    upgrade.textContent = "Update older stats (" + older + ")";
    label.textContent = stopped
      ? "Stopped. Completed work is saved. Rescan to finish indexing."
      : busy
        ? (paused ? "Paused · " : "") + task
        : older
          ? "Earlier stats are available. Updating replaces them with version " +
            ANALYSIS_VERSION +
            "."
          : "Watch now or analyze games for Progress and review counts.";
  }
  pause.onclick = () => {
    paused = !paused;
    lane.setPaused(paused);
    render();
  };
  stop.onclick = () => {
    paused = false;
    stopped = true;
    lane.cancel();
    render();
  };
  analyze.onclick = () => start(pendingGames(games(), false));
  upgrade.onclick = () => start(pendingGames(games(), true));
  return {
    begin(description: string) {
      busy = true;
      stopped = false;
      task = description;
      render();
    },
    end() {
      busy = false;
      paused = false;
      lane.setPaused(false);
      render();
    },
    refresh: render,
  };
}
