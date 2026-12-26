import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8");

it("lets the app close its window after saving", () => {
  // Tauri's onCloseRequested holds the window open, then destroys it from the page. Without
  // this permission, which core:default leaves out, the close button does nothing.
  expect(read("../main.ts")).toContain("onCloseRequested(");
  const { permissions } = JSON.parse(
    read("../../src-tauri/capabilities/default.json"),
  );
  expect(permissions).toContain("core:window:allow-destroy");
});
