import { expect, it, vi } from "vitest";

const open = vi.hoisted(() => vi.fn(async () => "/replays"));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open }));

import { tauriFs } from "./fsAdapter.js";

it("asks for access to the subfolders of the picked folder", async () => {
  expect(await tauriFs.pickDirectory()).toBe("/replays");
  expect(open).toHaveBeenCalledWith({ directory: true, recursive: true });
});
