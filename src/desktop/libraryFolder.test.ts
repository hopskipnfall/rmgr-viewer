import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReplayFileSource } from "../data/replayFileSource.js";
import type { FsAdapter, WatchEvent } from "./fsAdapter.js";
import {
  fromLibraryPath,
  resolveRoot,
  scanLibrary,
  startWatcher,
} from "./libraryFolder.js";

interface FakeFile {
  size: number;
  mtime: number;
  bytes: Uint8Array;
}

function fakeFs(
  files: Record<string, FakeFile> = {},
  dirs: string[] = [],
  saved: string | null = null,
) {
  const dirSet = new Set(dirs);
  let listener: ((e: WatchEvent) => void) | null = null;
  const fs = {
    files,
    dirSet,
    emit: (e: WatchEvent) => listener?.(e),
    join: async (...p: string[]) => p.join("/"),
    exists: vi.fn(async (p: string) => dirSet.has(p) || p in files),
    readDir: vi.fn(async (p: string) => {
      const prefix = p + "/";
      const seen = new Map<string, boolean>();
      for (const f of Object.keys(files)) {
        if (!f.startsWith(prefix)) continue;
        const rest = f.slice(prefix.length);
        const [head, ...tail] = rest.split("/");
        seen.set(head!, tail.length > 0);
      }
      return [...seen].map(([name, isDirectory]) => ({ name, isDirectory }));
    }),
    stat: vi.fn(async (p: string) => {
      const f = files[p];
      if (!f) throw new Error("ENOENT");
      return { size: f.size, mtime: f.mtime };
    }),
    readFile: vi.fn(async (p: string) => files[p]!.bytes),
    watch: vi.fn(async (_root: string, cb: (e: WatchEvent) => void) => {
      listener = cb;
      return () => {
        listener = null;
      };
    }),
    pickDirectory: async () => null,
    getSavedRoot: async () => saved,
    saveRoot: async () => {},
  };
  return fs satisfies FsAdapter & Record<string, unknown>;
}

const file = (size: number, mtime = 1): FakeFile => ({
  size,
  mtime,
  bytes: new Uint8Array(size),
});

describe("fromLibraryPath", () => {
  it("builds meta from stat and reads bytes lazily", async () => {
    const fs = fakeFs({ "/r/sub/a.rmgr": file(3) });
    const s = fromLibraryPath(fs, "/r", "sub/a.rmgr", { size: 3, mtime: 9 });
    expect(s.name).toBe("a.rmgr");
    expect(s.meta).toEqual({
      sourcePath: "sub/a.rmgr",
      size: 3,
      lastModified: 9,
    });
    expect(fs.readFile).not.toHaveBeenCalled();
    expect((await s.read()).byteLength).toBe(3);
    expect(fs.readFile).toHaveBeenCalledWith("/r/sub/a.rmgr");
  });
});

describe("resolveRoot", () => {
  it("requires a choice on first run and leaves Documents untouched", async () => {
    const fs = fakeFs({ "/docs/Replays/rmgr-viewer-project.json": file(10) });
    expect(await resolveRoot(fs)).toEqual({
      kind: "unconfigured",
      root: "",
    });
  });
  it("reports a saved root that no longer exists without creating it", async () => {
    const fs = fakeFs({}, [], "/gone");
    expect(await resolveRoot(fs)).toEqual({ kind: "missing", root: "/gone" });
  });

  it("uses an existing saved root", async () => {
    const fs = fakeFs({}, ["/mine"], "/mine");
    expect(await resolveRoot(fs)).toEqual({ kind: "ok", root: "/mine" });
  });
});

describe("scanLibrary", () => {
  it("leaves the disk alone while playback blocks scanning", async () => {
    const fs = fakeFs({ "/r/a.rmgr": file(1) });
    let resume!: () => void;
    const gate = new Promise<void>((resolve) => {
      resume = resolve;
    });
    const scan = scanLibrary(fs, "/r", () => gate);
    await Promise.resolve();
    expect(fs.readDir).not.toHaveBeenCalled();
    resume();
    expect(await scan).toHaveLength(1);
  });

  it("keeps scanning if a recording vanishes after enumeration", async () => {
    const fs = fakeFs({ "/r/a.rmgr": file(1), "/r/b.rmgr": file(2) });
    fs.stat.mockImplementationOnce(async () => {
      delete fs.files["/r/a.rmgr"];
      throw new Error("ENOENT");
    });
    expect((await scanLibrary(fs, "/r")).map((s) => s.name)).toEqual([
      "b.rmgr",
    ]);
  });

  it("recurses, keeps only .rmgr (case-insensitive) and reads no bytes", async () => {
    const fs = fakeFs({
      "/r/a.rmgr": file(1),
      "/r/b.RMGR": file(2),
      "/r/notes.txt": file(3),
      "/r/unfinished.rmgr": file(0),
      "/r/sub/c.rmgr": file(4),
    });
    const sources = await scanLibrary(fs, "/r");
    expect(sources.map((s) => s.meta.sourcePath).sort()).toEqual([
      "a.rmgr",
      "b.RMGR",
      "sub/c.rmgr",
    ]);
    expect(fs.readFile).not.toHaveBeenCalled();
  });

  it("finds recordings at any depth and ignores hidden entries", async () => {
    const fs = fakeFs({
      "/r/2026/12-26 Friends/a.rmgr": file(1),
      "/r/2026/12-27/set 1/b.rmgr": file(1),
      "/r/.sync/old.rmgr": file(1),
      "/r/2026/._a.rmgr": file(1),
    });
    const sources = await scanLibrary(fs, "/r");
    expect(sources.map((s) => s.meta.sourcePath).sort()).toEqual([
      "2026/12-26 Friends/a.rmgr",
      "2026/12-27/set 1/b.rmgr",
    ]);
  });

  it("reports an unreadable subfolder and scans the rest", async () => {
    const fs = fakeFs({
      "/r/locked/a.rmgr": file(1),
      "/r/open/b.rmgr": file(1),
    });
    const list = fs.readDir.getMockImplementation()!;
    const denied = new Error("forbidden path");
    fs.readDir.mockImplementation(async (p) => {
      if (p === "/r/locked") throw denied;
      return list(p);
    });
    const onUnreadable = vi.fn();
    const sources = await scanLibrary(fs, "/r", undefined, onUnreadable);
    expect(sources.map((s) => s.name)).toEqual(["b.rmgr"]);
    expect(onUnreadable.mock.calls).toEqual([["locked", denied]]);
  });

  it("fails if the library folder itself cannot be read", async () => {
    const fs = fakeFs();
    fs.readDir.mockRejectedValue(new Error("forbidden path"));
    await expect(scanLibrary(fs, "/r")).rejects.toThrow("forbidden path");
  });
});

describe("startWatcher", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const setup = async (files: Record<string, FakeFile>) => {
    const fs = fakeFs(files);
    const onSource = vi.fn<(s: ReplayFileSource) => Promise<void>>(
      async () => {},
    );
    const onRemove = vi.fn();
    const onError = vi.fn();
    await startWatcher(
      fs,
      "/r",
      { onSource, onRemove, onError },
      { stabilityMs: 1000 },
    );
    return { fs, onSource, onRemove, onError };
  };

  it("parks incoming files until playback ends and ignores stopped watchers", async () => {
    const fs = fakeFs({ "/r/a.rmgr": file(10) });
    let resume!: () => void;
    const gate = new Promise<void>((resolve) => {
      resume = resolve;
    });
    const onSource = vi.fn(async () => {});
    const stop = await startWatcher(
      fs,
      "/r",
      { onSource, onRemove: vi.fn(), onError: vi.fn() },
      { ready: () => gate },
    );
    fs.emit({ kind: "create", paths: ["/r/a.rmgr"] });
    await vi.advanceTimersByTimeAsync(3000);
    expect(fs.stat).not.toHaveBeenCalled();
    resume();
    await vi.advanceTimersByTimeAsync(1100);
    expect(onSource).toHaveBeenCalledOnce();
    fs.emit({ kind: "modify", paths: ["/r/a.rmgr"] });
    await vi.advanceTimersByTimeAsync(10);
    stop();
    await vi.advanceTimersByTimeAsync(1100);
    expect(onSource).toHaveBeenCalledOnce();
  });

  it("ignores empty recorder placeholders until the finished game arrives", async () => {
    const { fs, onSource, onError } = await setup({ "/r/a.rmgr": file(0) });
    fs.emit({ kind: "create", paths: ["/r/a.rmgr"] });
    await vi.advanceTimersByTimeAsync(3000);
    expect(onSource).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    fs.files["/r/a.rmgr"] = file(20);
    fs.emit({ kind: "modify", paths: ["/r/a.rmgr"] });
    await vi.advanceTimersByTimeAsync(3000);
    expect(onSource).toHaveBeenCalledOnce();
  });

  it("rechecks a recording changed while it was being imported", async () => {
    const { fs, onSource } = await setup({ "/r/a.rmgr": file(10) });
    onSource.mockImplementationOnce(async () => {
      fs.files["/r/a.rmgr"] = file(11);
      fs.emit({ kind: "modify", paths: ["/r/a.rmgr"] });
    });
    fs.emit({ kind: "create", paths: ["/r/a.rmgr"] });
    await vi.advanceTimersByTimeAsync(3000);
    expect(onSource.mock.calls.map(([source]) => source.meta.size)).toEqual([
      10, 11,
    ]);
  });

  it("waits for the size to settle before importing", async () => {
    const { fs, onSource } = await setup({ "/r/a.rmgr": file(10) });
    fs.emit({ kind: "create", paths: ["/r/a.rmgr"] });
    await vi.advanceTimersByTimeAsync(500);
    expect(onSource).not.toHaveBeenCalled();
    fs.files["/r/a.rmgr"] = file(20); // still growing at the first sample
    await vi.advanceTimersByTimeAsync(600);
    expect(onSource).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2000);
    expect(onSource).toHaveBeenCalledTimes(1);
    expect(onSource.mock.calls[0]![0].meta.sourcePath).toBe("a.rmgr");
  });

  it("coalesces a burst of events for one path into one import", async () => {
    const { fs, onSource } = await setup({ "/r/a.rmgr": file(10) });
    for (let i = 0; i < 5; i++) {
      fs.emit({ kind: "modify", paths: ["/r/a.rmgr"] });
      await vi.advanceTimersByTimeAsync(100);
    }
    await vi.advanceTimersByTimeAsync(5000);
    expect(onSource).toHaveBeenCalledTimes(1);
  });

  it("reports removals with the root-relative path", async () => {
    const { fs, onRemove } = await setup({});
    fs.emit({ kind: "remove", paths: ["/r/sub/a.rmgr"] });
    expect(onRemove).toHaveBeenCalledWith("sub/a.rmgr");
  });

  it("ignores writes to the project file, its tmp and its backups", async () => {
    const { fs, onSource, onRemove } = await setup({});
    for (const name of [
      "rmgr-viewer-project.json",
      "rmgr-viewer-project.json.tmp",
      "rmgr-viewer-project.json.bak.1",
    ]) {
      fs.emit({ kind: "create", paths: ["/r/" + name] });
      fs.emit({ kind: "modify", paths: ["/r/" + name] });
      fs.emit({ kind: "remove", paths: ["/r/" + name] });
    }
    await vi.advanceTimersByTimeAsync(5000);
    expect(onSource).not.toHaveBeenCalled();
    expect(onRemove).not.toHaveBeenCalled();
  });

  it("ignores non-.rmgr paths", async () => {
    const { fs, onSource, onRemove } = await setup({ "/r/x.txt": file(1) });
    fs.emit({ kind: "create", paths: ["/r/x.txt"] });
    fs.emit({ kind: "remove", paths: ["/r/x.txt"] });
    await vi.advanceTimersByTimeAsync(5000);
    expect(onSource).not.toHaveBeenCalled();
    expect(onRemove).not.toHaveBeenCalled();
  });

  it("retries a failed import once, then reports the error", async () => {
    const { fs, onSource, onError } = await setup({ "/r/a.rmgr": file(10) });
    onSource.mockRejectedValue(new Error("bad"));
    fs.emit({ kind: "create", paths: ["/r/a.rmgr"] });
    await vi.advanceTimersByTimeAsync(10000);
    expect(onSource).toHaveBeenCalledTimes(2);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0]![0]).toBe("a.rmgr");
  });

  it("stops listening when the returned stop function runs", async () => {
    const fs = fakeFs({ "/r/a.rmgr": file(10) });
    const onSource = vi.fn<(s: ReplayFileSource) => Promise<void>>(
      async () => {},
    );
    const stop = await startWatcher(
      fs,
      "/r",
      { onSource, onRemove: vi.fn(), onError: vi.fn() },
      { stabilityMs: 1000 },
    );
    stop();
    fs.emit({ kind: "create", paths: ["/r/a.rmgr"] });
    await vi.advanceTimersByTimeAsync(5000);
    expect(onSource).not.toHaveBeenCalled();
  });
});
