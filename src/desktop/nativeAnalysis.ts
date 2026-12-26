import { Channel, invoke } from "@tauri-apps/api/core";
import type { AnalysisLane, Wanted } from "../data/analysisLane";
import { ANALYSIS_VERSION } from "../data/analysisVersion";
import type { GameSummary } from "../data/gameSummary";
import { summaryFromEntry } from "../data/libraryPersistence";
import type { Repository } from "./repository";

/** Mirrors `Event` in src-tauri/analysis. */
export type NativeEvent =
  | { type: "progress"; done: number; total: number; file: string }
  | { type: "changed"; ids: string[] }
  | {
      type: "done";
      failures: { file: string; error: string }[];
      /** Recordings Rust did not read. */
      skipped: string[];
      error: string | null;
    };
export type NativeResult = Extract<NativeEvent, { type: "done" }>;

/** Also cancels a job an earlier page left running. False means: analyze in TypeScript. */
export async function attachNativeAnalysis(): Promise<boolean> {
  try {
    return (await invoke<number>("analysis_attach")) === ANALYSIS_VERSION;
  } catch (error) {
    console.warn("Native analysis unavailable", error);
    return false;
  }
}

export interface NativeView {
  find(id: string): GameSummary | undefined;
  progress(done: number, total: number): void;
  publish(summaries: GameSummary[]): void;
  /** The TypeScript path, for the recordings Rust did not read. */
  fallback(
    games: GameSummary[],
    batch: ReturnType<AnalysisLane["batch"]>,
  ): Promise<{ fileName: string; error: string }[]>;
}

/** Runs one batch in Rust, steered by the lane, and brings its results back into the view.
 * Resolves once nothing more will be written. */
export async function runNativeAnalysis(
  lane: AnalysisLane,
  repo: Repository,
  games: readonly GameSummary[],
  view: NativeView,
): Promise<NativeResult> {
  const batch = lane.batch();
  await batch.ready();
  const ids = [...games]
    .sort(
      (a, b) =>
        (b.source?.meta.lastModified ?? 0) - (a.source?.meta.lastModified ?? 0),
    )
    .map((g) => g.id);

  async function refresh(changed: string[]) {
    const rows = await repo.reload(changed);
    view.publish(
      rows.flatMap((row) => {
        const old = view.find(row.id);
        if (!old || old.isBundledSample) return [];
        const fresh = summaryFromEntry(row, old.source);
        // The one on screen may be newer than the one saved.
        delete fresh.manualPerspectivePort;
        return [fresh];
      }),
    );
  }

  const release = repo.external();
  let unfollow = () => {};
  // Stop or an update asked for the batch to end, even if it was called off since.
  let halted = false;
  let done: NativeResult;
  try {
    let publishing = Promise.resolve();
    done = await new Promise<NativeResult>((resolve, reject) => {
      let wanted: Wanted = "run";
      let told: Wanted | undefined;
      let job: number | undefined;
      let seq = 0;
      let over = false;
      const tell = () => {
        if (job === undefined || over || wanted === told) return;
        told = wanted;
        void invoke("analysis_control", {
          job,
          seq: ++seq,
          state: wanted,
        }).catch((error) => console.warn("Could not steer analysis", error));
      };
      unfollow = batch.follow((next) => {
        wanted = next;
        halted ||= next === "finish" || next === "cancel";
        tell();
      });
      // An update is waiting to install. Start nothing.
      if (batch.stopping())
        return reject(new DOMException("Stopped", "AbortError"));

      // A channel per job: nothing from an earlier one can arrive here.
      const onEvent = new Channel<NativeEvent>();
      onEvent.onmessage = (event) => {
        if (over) return;
        if (event.type === "progress") view.progress(event.done, event.total);
        else if (event.type === "changed")
          publishing = publishing
            .then(async () => {
              // Redrawing the library can wait until playback ends, unless an update can't.
              if (!batch.stopping()) await lane.ready();
              await refresh(event.ids);
            })
            .catch((error) => console.warn("Could not show new stats", error));
        else {
          over = true;
          resolve(event);
        }
      };
      const state = wanted;
      told = state;
      invoke<number>("analysis_start", {
        library: repo.library,
        ids,
        state,
        onEvent,
      }).then((id) => {
        job = id;
        tell();
      }, reject);
    });
    await publishing;
  } catch (error) {
    unfollow();
    throw error;
  } finally {
    await release();
  }

  try {
    if (done.error !== null || !done.skipped.length) return done;
    // Waits out a pause or playback. Throws once stopped.
    await batch.ready();
    const left = done.skipped.flatMap((id) => {
      const game = view.find(id);
      return game?.source ? [game] : [];
    });
    if (halted || !left.length) return done;
    const errors = await view.fallback(left, batch);
    return {
      ...done,
      failures: [
        ...done.failures,
        ...errors.map((e) => ({ file: e.fileName, error: e.error })),
      ],
    };
  } catch (error) {
    // Stopped. What already failed is still worth reporting.
    if (error instanceof DOMException && error.name === "AbortError")
      return done;
    throw error;
  } finally {
    unfollow();
  }
}

/** What to tell the player once a batch ends. Empty if all went well. */
export function nativeResultMessage({ failures, error }: NativeResult): string {
  const messages: string[] = [];
  if (error) messages.push(`Analysis stopped: ${error}.`);
  if (failures.length) {
    const names = failures.slice(0, 3).map((f) => f.file);
    if (failures.length > names.length)
      names.push(`${failures.length - names.length} more`);
    messages.push(`Could not analyze ${names.join(", ")}. You can try again.`);
  }
  return messages.join(" ");
}
