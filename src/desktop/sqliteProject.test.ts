import { expect, it, vi } from "vitest";
import { SqliteProject } from "./sqliteProject";
import type { Repository, Change } from "./repository";
import { PLAYER_NAMES_KEY } from "../data/libraryStorage";

it("keeps edits in order across concurrent saves and retries a failed write", async () => {
  const fail = vi.fn();
  const editAnnotations = vi.fn(async (batch: readonly Change[]) => {
    expect(batch.length).toBeGreaterThan(0);
  });
  editAnnotations.mockRejectedValueOnce(new Error("disk full"));
  const project = new SqliteProject(
    { editAnnotations } as unknown as Repository,
    [],
    fail,
  );
  project.setItem("rmgr_session_comment_s", "first");
  await vi.waitFor(() => expect(fail).toHaveBeenCalledOnce());
  expect(project.getItem("rmgr_session_comment_s")).toBe("first");
  project.setItem("rmgr_session_comment_s", "second");
  project.removeItem("rmgr_session_comment_s");
  await project.flush();
  expect(
    editAnnotations.mock.calls
      .slice(1)
      .flatMap(([batch]) => batch.map((row) => row.value)),
  ).toEqual(["first", "second", null]);
  expect(project.getItem("rmgr_session_comment_s")).toBeNull();
});

it("hydrates library keys without disturbing global preferences or other libraries", () => {
  const repo = {} as Repository;
  const project = new SqliteProject(
    repo,
    [
      {
        kind: "identity",
        key: "",
        value: { displayName: "nue", aliases: ["nue"] },
      },
      { kind: "pins", key: "p", value: true },
      { kind: "practice", key: "g-0", value: { "34": 0 } },
      { kind: "sessionComments", key: "s", value: "check recovery" },
    ],
    vi.fn(),
  );
  const other = new SqliteProject(repo, [], vi.fn());
  expect(project.getItem("rmgr-viewer-pin-p")).toBe("1");
  expect(project.getItem("rmgr-viewer-platform-v1-g-0")).toBe('{"34":0}');
  expect(project.getItem("rmgr_session_comment_s")).toBe("check recovery");
  expect(other.getItem("rmgr_session_comment_s")).toBeNull();
  expect(() => project.setItem("rmgr-viewer-theme", "dark")).toThrow();
});

it("round trips library annotations independently of the replay index", async () => {
  const editAnnotations = vi.fn<(batch: readonly Change[]) => Promise<void>>(
    async () => {},
  );
  const repo = {
    editAnnotations,
    store: { readSnapshot: vi.fn(async () => []) },
  } as unknown as Repository;
  const playerNames = {
    aliases: { nue: "Nue" },
    overrides: { g: { "0": "Nue" } },
  };
  const project = new SqliteProject(
    repo,
    [
      {
        kind: "identity",
        key: "",
        value: { displayName: "nue", aliases: ["nue"] },
      },
      { kind: "pins", key: "p", value: true },
      { kind: "practice", key: "g-0", value: { "34": 0 } },
      { kind: "sessionComments", key: "s", value: "keep" },
      { kind: "perspectiveOverrides", key: "g", value: 0 },
      { kind: "playerNames", key: "", value: playerNames },
    ],
    vi.fn(),
  );
  const { serializeProjectFile, parseProjectFile } =
    await import("../data/projectFile");
  const parsed = parseProjectFile(
    await serializeProjectFile(project.exportProject([])).text(),
  );
  expect(parsed.sessionComments.s).toBe("keep");
  expect(parsed.identity.displayName).toBe("nue");
  const copy = new SqliteProject(repo, [], vi.fn());
  expect(copy.getItem(PLAYER_NAMES_KEY)).toBeNull();
  await copy.importExtras(parsed);
  expect(editAnnotations.mock.calls.flatMap(([batch]) => batch)).toContainEqual(
    {
      kind: "perspectiveOverrides",
      key: "g",
      value: 0,
    },
  );
  const exported = copy.exportProject([]);
  expect(exported.practice).toEqual({ "g-0": { "34": 0 } });
  expect(exported.perspectiveOverrides.g).toBe(0);
  expect(exported.pins).toEqual(["p"]);
  expect(exported.playerNames).toEqual(playerNames);
  expect(JSON.parse(copy.getItem(PLAYER_NAMES_KEY)!)).toEqual(playerNames);
  expect(editAnnotations.mock.calls.flatMap(([batch]) => batch)).toContainEqual(
    {
      kind: "playerNames",
      key: "",
      value: playerNames,
    },
  );
  expect(() => copy.setItem(PLAYER_NAMES_KEY + "-other", "{}")).toThrow();
  copy.removeItem(PLAYER_NAMES_KEY);
  await copy.flush();
  expect(editAnnotations).toHaveBeenLastCalledWith([
    { kind: "playerNames", key: "", value: null },
  ]);
});

it("promotes old hash overrides and clears all keys when resetting a game to automatic", async () => {
  const row = {
    id: "f_game",
    contentHash: "legacy-hash",
    manualPerspectivePort: 0,
  };
  const setPerspectives = vi.fn(async () => [row.contentHash]);
  const project = new SqliteProject(
    {
      store: { readSnapshot: async () => [row] },
      setPerspectives,
    } as unknown as Repository,
    [{ kind: "perspectiveOverrides", key: row.contentHash, value: "neither" }],
    vi.fn(),
  );

  expect(await project.applyPerspectives()).toEqual([
    { id: row.id, port: "neither" },
  ]);
  expect(setPerspectives).toHaveBeenCalledWith(new Map([[row.id, "neither"]]));
  expect(project.exportProject([]).perspectiveOverrides).toEqual({
    [row.id]: "neither",
  });
  await project.setPerspectives(new Map([[row.id, null]]));
  expect(setPerspectives).toHaveBeenLastCalledWith(new Map([[row.id, null]]));
  expect(project.exportProject([]).perspectiveOverrides).toEqual({});
  expect(await project.applyPerspectives()).toEqual([]);
});

it("keeps recording state separate from user notes and restores hidden games", async () => {
  const editAnnotations = vi.fn().mockResolvedValue(undefined);
  const project = new SqliteProject(
    { editAnnotations } as unknown as Repository,
    [
      { kind: "removed", key: "a", value: "first.rmgr" },
      { kind: "archived", key: "b", value: "second.rmgr" },
    ],
    vi.fn(),
  );
  expect(project.length).toBe(0);
  expect(project.removed.get("a")).toBe("first.rmgr");
  expect(project.archived.get("b")).toBe("second.rmgr");
  editAnnotations.mockRejectedValueOnce(new Error("disk full"));
  await expect(project.setRemoved("a", null)).rejects.toThrow("disk full");
  expect(project.removed.has("a")).toBe(true);
  await project.setRemoved("a", null);
  expect(editAnnotations).toHaveBeenCalledWith([
    { kind: "removed", key: "a", value: null },
  ]);
  expect(project.removed.size).toBe(0);
  expect(project.archived.size).toBe(1);
});

it("changes visibility only after native confirmation and successful recycling", async () => {
  const trashRecording = vi
    .fn()
    .mockResolvedValueOnce(false)
    .mockRejectedValueOnce(new Error("changed"))
    .mockResolvedValue(true);
  const project = new SqliteProject(
    { trashRecording } as unknown as Repository,
    [],
    vi.fn(),
  );
  expect(await project.trash("a", "a.rmgr", true)).toBe(false);
  await expect(project.trash("a", "a.rmgr", false)).rejects.toThrow("changed");
  expect(project.archived.size + project.removed.size).toBe(0);
  await project.trash("a", "a.rmgr", true);
  await project.trash("b", "b.rmgr", false);
  expect([...project.archived.keys()]).toEqual(["a"]);
  expect([...project.removed.keys()]).toEqual(["b"]);
});
