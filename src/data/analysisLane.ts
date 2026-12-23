import type { ImportedGame } from "./importer";
import type { ReplayFileSource } from "./replayFileSource";

export interface AnalysisWork {
  ready(): Promise<void>;
  analyze(file: ReplayFileSource, indexOnly?: boolean): Promise<ImportedGame>;
}

/** One bounded background job. A synchronous detector cannot service a pause
 * message, so entering playback terminates it and retries that file on return.
 * Do not cache a failure or mark the interrupted file as processed. */
export class AnalysisLane implements AnalysisWork {
  private worker?: Worker;
  private interrupt?: () => void;
  private blocked?: Promise<void>;
  private resume?: () => void;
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
  }
  batch(): AnalysisWork {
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
      analyze: (file, indexOnly) => this.analyze(file, indexOnly, check),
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
  private updateGate() {
    const active = this.paused || this.playing;
    if (active && !this.blocked) {
      this.blocked = new Promise((resolve) => {
        this.resume = resolve;
      });
      this.dispose();
    } else if (!active && this.blocked) {
      this.blocked = undefined;
      this.resume?.();
      this.resume = undefined;
    }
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
      check();
      const bytes = await file.read();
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
