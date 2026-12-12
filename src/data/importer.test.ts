import { File as NodeFile } from "node:buffer";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseReplay, serializeReplay } from "@hopskipnfall/rmgr";
import { DEMO_REPLAY_FILENAMES } from "./demoReplayFiles.js";
import { fromBrowserFile } from "./replayFileSource.js";
import { gameIdFor } from "./gameSummary.js";
import { rewriteReplay, TEST_FILE_ID } from "./replayFixtures.js";
import { importReplayFiles, sha256Hex } from "./importer.js";

// `File` is only a global from Node 20 on, and CI still runs 18.
const FileCtor = (globalThis.File ?? NodeFile) as unknown as typeof File;

const replaysDir = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../public/replays",
);
const name = DEMO_REPLAY_FILENAMES[0]!;
const bytes = new Uint8Array(readFileSync(resolve(replaysDir, name)));

describe("importReplayFiles", () => {
  it("returns each game's summary plus the metadata a cache entry needs", async () => {
    const file = fromBrowserFile(
      new FileCtor([bytes], name, { lastModified: 1234 }),
    );
    const replay = await parseReplay(bytes);

    const { games, errors } = await importReplayFiles([file]);

    expect(errors).toEqual([]);
    expect(games).toHaveLength(1);
    const [game] = games;
    expect(game!.summary.id).toBe(
      gameIdFor(replay.header.recordedAtEpochMillis, replay.frames.length),
    );
    expect(game!.summary.source).toBe(file);
    expect(game!.contentHash).toMatch(/^[0-9a-f]{64}$/);
    expect(game!.contentHash).toBe(await sha256Hex(bytes));
    expect(game!.formatVersion).toBe(replay.header.version);
    expect(game!.recorderSchemaVersion).toBe(
      replay.header.recorderSchemaVersion ?? replay.header.familyVersion,
    );
    expect(game!.meta).toEqual({
      sourcePath: name,
      size: bytes.byteLength,
      lastModified: 1234,
    });
  });

  it("imports format version 6 files and records familyVersion in recorderSchemaVersion", async () => {
    const parsedV5 = await parseReplay(bytes);
    const v6Bytes = await serializeReplay({
      gameFamily: parsedV5.header.gameFamily,
      fileId: null,
      goodName: parsedV5.header.goodName,
      clientName: "RMG-K v0.9.16",
      recordedAtEpochMillis: parsedV5.header.recordedAtEpochMillis,
      matchStart: parsedV5.matchStart,
      matchSettings: parsedV5.matchSettings,
      frames: parsedV5.frames,
      matchEnd: parsedV5.matchEnd,
      matchResult: parsedV5.matchResult,
    });
    const parsedV6 = await parseReplay(v6Bytes);
    const file = fromBrowserFile(
      new FileCtor([v6Bytes as Uint8Array<ArrayBuffer>], "v6-demo.rmgr", {
        lastModified: 5678,
      }),
    );

    const { games, errors } = await importReplayFiles([file]);

    expect(errors).toEqual([]);
    expect(games).toHaveLength(1);
    expect(games[0]!.formatVersion).toBe(6);
    expect(games[0]!.recorderSchemaVersion).toBe(parsedV6.header.familyVersion);
    expect(games[0]!.recorderSchemaVersion).toBeGreaterThanOrEqual(3);
  });

  it("reports a file that fails to parse instead of returning it", async () => {
    const junk = fromBrowserFile(
      new FileCtor([new Uint8Array([1, 2, 3])], "junk.rmgr"),
    );
    const { games, errors } = await importReplayFiles([junk]);
    expect(games).toEqual([]);
    expect(errors.map((e) => e.fileName)).toEqual(["junk.rmgr"]);
  });

  it("ignores files that aren't .rmgr", async () => {
    const txt = fromBrowserFile(new FileCtor(["hello"], "notes.txt"));
    const { games, errors } = await importReplayFiles([txt]);
    expect(games).toEqual([]);
    expect(errors).toEqual([]);
  });

  it("identifies a v7 file by its fileId, in an id space that cannot collide with the fallback", async () => {
    const v7 = await rewriteReplay(bytes, { fileId: TEST_FILE_ID });
    const v6 = await rewriteReplay(bytes, { fileId: null });
    const mk = (b: Uint8Array, n: string) =>
      fromBrowserFile(
        new FileCtor([b as Uint8Array<ArrayBuffer>], n, { lastModified: 1 }),
      );
    const { games } = await importReplayFiles([
      mk(v7, "a.rmgr"),
      mk(v6, "b.rmgr"),
    ]);
    const replay = await parseReplay(bytes);
    expect(games[0]!.formatVersion).toBe(7);
    expect(games[0]!.summary.id).toBe(`f_${TEST_FILE_ID}`);
    expect(games[1]!.formatVersion).toBe(6);
    expect(games[1]!.summary.id).toBe(
      gameIdFor(replay.header.recordedAtEpochMillis, replay.frames.length),
    );
    expect(games[1]!.summary.id.startsWith("g_")).toBe(true);
  });
});
