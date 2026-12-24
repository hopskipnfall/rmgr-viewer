import { expect, it, vi } from "vitest";
import { libraryStorage } from "../data/libraryStorage";
import { prepareDesktopStorage } from "./desktopStorage";

const { invoke, saved } = vi.hoisted(() => ({
  invoke: vi.fn(),
  saved: vi.fn(),
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("./fsAdapter", () => ({
  tauriFs: { getSavedRoot: saved, exists: async () => true },
}));

it("starts with temporary storage and opens SQLite directly for a selected folder", async () => {
  saved.mockResolvedValueOnce(null).mockResolvedValueOnce("/replays");
  expect(await prepareDesktopStorage()).toBeNull();
  expect(invoke).not.toHaveBeenCalled();
  libraryStorage().setItem("rmgr_session_comment_test", "temporary");

  invoke
    .mockResolvedValueOnce("library-id")
    .mockResolvedValueOnce([
      { kind: "sessionComments", key: "s", value: "saved" },
    ])
    .mockResolvedValueOnce([]);
  const mounted = await prepareDesktopStorage();
  expect(mounted).toMatchObject({ root: "/replays" });
  if (!mounted || mounted === "standalone")
    throw new Error("Expected desktop library");
  expect(await mounted.repo.store.getAll()).toEqual([]);
  expect(invoke.mock.calls).toEqual([
    ["open_library", { root: "/replays" }],
    [
      "library_request",
      { library: "library-id", request: { op: "readAnnotations" } },
    ],
    [
      "library_request",
      { library: "library-id", request: { op: "page", after: undefined } },
    ],
  ]);
  expect(libraryStorage().getItem("rmgr_session_comment_test")).toBeNull();
  expect(libraryStorage().getItem("rmgr_session_comment_s")).toBe("saved");
});
