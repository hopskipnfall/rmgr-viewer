import { expect, it, vi } from "vitest";
import { AnalysisLane } from "./analysisLane";

function fixture() {
  const workers: {
    terminate: ReturnType<typeof vi.fn>;
    postMessage: ReturnType<typeof vi.fn>;
    onmessage: ((e: { data: unknown }) => void) | null;
  }[] = [];
  const lane = new AnalysisLane(() => {
    const worker = {
      terminate: vi.fn(),
      postMessage: vi.fn(),
      onmessage: null,
    };
    workers.push(worker);
    return worker as unknown as Worker;
  });
  const file = {
    name: "match.rmgr",
    meta: { sourcePath: "match.rmgr", size: 1, lastModified: 10 },
    read: vi.fn(async () => new Uint8Array([1])),
  };
  const finish = (n: number) =>
    workers[n]?.onmessage?.({ data: { game: { summary: { id: "match" } } } });
  return { lane, workers, file, finish };
}
it("interrupts an active analysis, parks queued reads, then retries in order", async () => {
  const { lane, workers, file, finish } = fixture();
  const first = lane.analyze(file);
  const second = lane.analyze(file);
  await vi.waitFor(() =>
    expect(workers[0]?.postMessage).toHaveBeenCalledOnce(),
  );
  lane.setPlayback(true);
  await new Promise((r) => setTimeout(r, 5));
  expect(workers[0]?.terminate).toHaveBeenCalledOnce();
  expect(file.read).toHaveBeenCalledOnce();
  lane.setPlayback(false);
  await vi.waitFor(() =>
    expect(workers[1]?.postMessage).toHaveBeenCalledOnce(),
  );
  finish(1);
  expect((await first).summary.source).toBe(file);
  await vi.waitFor(() =>
    expect(workers[1]?.postMessage).toHaveBeenCalledTimes(2),
  );
  finish(1);
  await second;
  expect(file.read).toHaveBeenCalledTimes(3);
});
it("does not start a worker when playback begins during disk I/O", async () => {
  const { lane, workers, file, finish } = fixture();
  file.read.mockImplementationOnce(async () => {
    lane.setPlayback(true);
    return new Uint8Array([1]);
  });
  const result = lane.analyze(file);
  await vi.waitFor(() => expect(file.read).toHaveBeenCalledOnce());
  expect(workers).toHaveLength(0);
  lane.setPlayback(false);
  await vi.waitFor(() => expect(workers).toHaveLength(1));
  finish(0);
  await result;
});

it("keeps a user pause independent of playback and can stop a paused batch", async () => {
  const { lane, workers, file, finish } = fixture();
  const batch = lane.batch();
  const pending = batch.analyze(file, true);
  await vi.waitFor(() =>
    expect(workers[0]?.postMessage).toHaveBeenCalledOnce(),
  );
  expect(workers[0]!.postMessage.mock.calls[0]![0].indexOnly).toBe(true);
  lane.setPaused(true);
  lane.setPlayback(true);
  lane.setPlayback(false);
  await new Promise((r) => setTimeout(r, 5));
  expect(file.read).toHaveBeenCalledOnce();
  lane.cancel();
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  await expect(batch.ready()).rejects.toMatchObject({ name: "AbortError" });
  const restarted = lane.batch().analyze(file);
  await vi.waitFor(() =>
    expect(workers[1]?.postMessage).toHaveBeenCalledOnce(),
  );
  finish(1);
  await restarted;
});
it("stops at a file boundary: the file in progress finishes, no other starts", async () => {
  const { lane, workers, file, finish } = fixture();
  const batch = lane.batch();
  const first = batch.analyze(file);
  const second = batch.analyze(file);
  const refused = expect(second).rejects.toMatchObject({ name: "AbortError" });
  await vi.waitFor(() =>
    expect(workers[0]?.postMessage).toHaveBeenCalledOnce(),
  );
  lane.stop();
  expect(batch.stopping?.()).toBe(true);
  expect(workers[0]?.terminate).not.toHaveBeenCalled();
  finish(0);
  expect((await first).summary.source).toBe(file);
  await refused;
  expect(workers[0]?.postMessage).toHaveBeenCalledOnce();

  lane.resume();
  const later = lane.batch().analyze(file);
  await vi.waitFor(() =>
    expect(workers[0]?.postMessage).toHaveBeenCalledTimes(2),
  );
  finish(0);
  await later;
});
it("releases a paused job when stopping, without restarting it", async () => {
  const { lane, workers, file } = fixture();
  const job = lane.analyze(file);
  const refused = expect(job).rejects.toMatchObject({ name: "AbortError" });
  await vi.waitFor(() =>
    expect(workers[0]?.postMessage).toHaveBeenCalledOnce(),
  );
  lane.setPaused(true);
  lane.stop();
  await refused;
  expect(workers).toHaveLength(1);
});

it("tells a follower what to do, and a user pause outlasts playback", () => {
  const { lane } = fixture();
  const seen: string[] = [];
  const unfollow = lane.batch().follow((wanted) => seen.push(wanted));
  lane.setPlayback(true);
  lane.setPaused(true);
  lane.setPlayback(false);
  lane.setPaused(false);
  lane.setPaused(true);
  lane.stop();
  lane.resume();
  lane.setPlayback(true);
  lane.cancel();
  expect(seen).toEqual([
    "run",
    "hold",
    "run",
    "hold",
    "finish",
    "run",
    "hold",
    "cancel",
  ]);
  unfollow();
  lane.setPlayback(false);
  expect(seen).toHaveLength(8);
});
