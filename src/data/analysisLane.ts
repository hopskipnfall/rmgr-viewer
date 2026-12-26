import type { ImportedGame } from "./importer";
import type { ReplayFileSource } from "./replayFileSource";

export interface AnalysisWork {
  ready(): Promise<void>;
  analyze(file: ReplayFileSource, indexOnly?: boolean): Promise<ImportedGame>;
  /** True once no further file may be started. */
  stopping?(): boolean;
}

/** What a worker outside this lane should be doing with a batch. */
export type Wanted = "run" | "hold" | "finish" | "cancel";

/** One bounded background job. A synchronous detector cannot service a pause
 * message, so entering playback terminates it and retries that file on return.
 * Do not cache a failure or mark the interrupted file as processed. */
export class AnalysisLane implements AnalysisWork {
  private worker?: Worker;
  private interrupt?: () => void;
  private blocked?: Promise<void>;
  private release?: () => void;
  private tail = Promise.resolve();

  constructor(
    private create = () =>
      new Worker(new URL("./analysisWorker.ts", import.meta.url), {
        type: "module",
      }),
  ) {}

  private generation = 0;
  /** Cancel only the current batch. A later scan gets a fresh generation. */
  cancel() {
    this.generation++;
    this.setPaused(false);
    this.dispose();
    this.tell();
  }
  private followers = new Set<() => void>();
  private tell() {
    for (const follower of this.followers) follower();
  }
  batch() {
    const current = this.generation;
    const check = () => {
      if (this.generation !== current)
        throw new DOMException("Stopped", "AbortError");
    };
    return {
      ready: async () => {
        check();
        await this.ready();
        check();
      },
      analyze: (file: ReplayFileSource, indexOnly?: boolean) =>
        this.analyze(file, indexOnly, check),
      stopping: () => this.stopRequested,
      /** Calls `listener` now and on every change. Returns the way to stop. */
      follow: (listener: (wanted: Wanted) => void) => {
        let last: Wanted | undefined;
        const update = () => {
          const wanted =
            this.generation !== current
              ? "cancel"
              : this.stopRequested
                ? "finish"
                : this.blocked
                  ? "hold"
                  : "run";
          if (wanted !== last) listener((last = wanted));
        };
        this.followers.add(update);
        update();
        return () => {
          this.followers.delete(update);
        };
      },
    };
  }
  private playing = false;
  private paused = false;
  setPlayback(active: boolean) {
    this.playing = active;
    this.updateGate();
  }
  setPaused(paused: boolean) {
    this.paused = paused;
    this.updateGate();
  }
  private stopRequested = false;
  /** A safe point before an update: the file being analyzed finishes, no other starts. */
  stop() {
    this.stopRequested = true;
    this.setPaused(false);
    this.tell();
  }
  resume() {
    this.stopRequested = false;
    this.tell();
  }
  private checkStop() {
    if (this.stopRequested) throw new DOMException("Stopped", "AbortError");
  }
  private updateGate() {
    const active = this.paused || this.playing;
    if (active && !this.blocked) {
      this.blocked = new Promise((resolve) => {
        this.release = resolve;
      });
      this.dispose();
    } else if (!active && this.blocked) {
      this.blocked = undefined;
      this.release?.();
      this.release = undefined;
    }
    this.tell();
  }

  async ready() {
    while (this.blocked) await this.blocked;
  }
  dispose() {
    this.worker?.terminate();
    this.worker = undefined;
    this.interrupt?.();
    this.interrupt = undefined;
  }
  analyze(file: ReplayFileSource, indexOnly = false, check = () => {}) {
    const next = this.tail.then(() => this.run(file, indexOnly, check));
    this.tail = next.then(
      () => {},
      () => {},
    );
    return next;
  }
  private async run(
    file: ReplayFileSource,
    indexOnly: boolean,
    check: () => void,
  ): Promise<ImportedGame> {
    for (;;) {
      await this.ready();
      this.checkStop();
      check();
      const bytes = await file.read();
      this.checkStop();
      check();
      if (this.blocked) continue;
      const worker = (this.worker ??= this.create());
      const game = await new Promise<ImportedGame | null>((resolve, reject) => {
        this.interrupt = () => resolve(null);
        worker.onmessage = ({
          data,
        }: MessageEvent<{ game?: ImportedGame; error?: string }>) => {
          if (data.game) resolve(data.game);
          else reject(new Error(data.error ?? "Invalid analysis response"));
        };
        worker.onerror = (event) => {
          event.preventDefault();
          reject(new Error(event.message || "Could not start replay analysis"));
          this.dispose();
        };
        worker.onmessageerror = () =>
          reject(new Error("Unreadable analysis response"));
        worker.postMessage(
          { name: file.name, meta: file.meta, bytes, indexOnly },
          [bytes.buffer],
        );
      }).finally(() => {
        worker.onmessage = worker.onerror = worker.onmessageerror = null;
        this.interrupt = undefined;
      });
      if (game) {
        game.summary.source = file;
        return game;
      }
    }
  }
}
