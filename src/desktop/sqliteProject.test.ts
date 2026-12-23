import { expect, it, vi } from "vitest";
import { SqliteProject } from "./sqliteProject";
import type { Repository, Change } from "./repository";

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

it("round trips pins, practice marks, notes and perspective overrides independently of the replay index", async () => {
  const repo = {
    editAnnotations: vi.fn(async () => {}),
  } as unknown as Repository;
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
  await copy.importExtras(parsed);
  const exported = copy.exportProject([]);
  expect(exported.practice).toEqual({ "g-0": { "34": 0 } });
  expect(exported.perspectiveOverrides.g).toBe(0);
  expect(exported.pins).toEqual(["p"]);
});
