import type { ImportedGame } from "./importer";
import type { ReplayFileSource } from "./replayFileSource";

export interface AnalysisWork {
  ready(): Promise<void>;
  analyze(file: ReplayFileSource): Promise<ImportedGame>;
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

  setPlayback(active: boolean) {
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
  analyze(file: ReplayFileSource) {
    const next = this.tail.then(() => this.run(file));
    this.tail = next.then(
      () => {},
      () => {},
    );
    return next;
  }
  private async run(file: ReplayFileSource): Promise<ImportedGame> {
    for (;;) {
      await this.ready();
      const bytes = await file.read();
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
        worker.postMessage({ name: file.name, meta: file.meta, bytes }, [
          bytes.buffer,
        ]);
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
