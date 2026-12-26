import { describe, it, expect, vi, beforeAll } from "vitest";
import type { Library } from "./shared";

// Enough of the DOM for the review page to render its start screen.
const elements = new Map<string, ReturnType<typeof element>>();
function element() {
  return {
    innerHTML: "",
    textContent: "",
    hidden: false,
    scrollTop: 0,
    dataset: {},
    classList: { add: () => {}, remove: () => {}, toggle: () => {} },
    addEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    append: () => {},
  };
}
const byId = (id: string) => {
  if (!elements.has(id)) elements.set(id, element());
  return elements.get(id)!;
};

vi.mock("./player", () => ({
  createPlayer: () => ({ hide: () => {} }),
}));

describe("start screen with an empty library", () => {
  let review: typeof import("./main").review;

  beforeAll(async () => {
    vi.stubGlobal("location", { hash: "" });
    vi.stubGlobal("document", {
      getElementById: byId,
      addEventListener: () => {},
    });
    review = (await import("./main")).review;
  });

  const buttons = (
    desktop: boolean,
    standalone: boolean,
    folderConfigured = false,
  ) => {
    review.connect({
      games: () => [],
      identity: () => ({ displayName: "", aliases: new Set() }),
      desktop,
      folderConfigured,
      standalone,
    } as unknown as Library);
    review.visible(true);
    return [...byId("studyContent").innerHTML.matchAll(/data-rm="(\w+)"/g)].map(
      (match) => match[1],
    );
  };

  it("only asks for a folder", () => {
    expect(buttons(true, false)).toEqual(["folder"]);
    expect(buttons(false, false)).toEqual(["folder"]);
  });

  it("keeps folder changes in Settings even when a configured folder is empty", () => {
    expect(buttons(true, false, true)).toEqual(["rescan"]);
    expect(byId("studyContent").innerHTML).toContain('href="#/settings"');
  });

  it("offers one replay where a folder is no use", () => {
    expect(buttons(true, true)).toEqual(["files"]);
    expect(buttons(false, true)).toEqual(["files"]);
  });
});
