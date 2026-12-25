import { describe, expect, it } from "vitest";
import { findDraft, notesFromTag, releaseBody } from "./draft";

const release = (id: number, tag_name: string, draft: boolean) => ({
  id,
  tag_name,
  draft,
  prerelease: false,
});

describe("findDraft", () => {
  it("reuses the single draft for a tag", () => {
    const releases = [release(1, "v0.1.0", true), release(2, "v0.2.0", true)];
    expect(findDraft(releases, "v0.2.0")?.id).toBe(2);
    expect(findDraft(releases, "v0.3.0")).toBeUndefined();
  });

  it("never touches a published release or guesses between drafts", () => {
    expect(() => findDraft([release(1, "v0.1.0", false)], "v0.1.0")).toThrow(
      /published/,
    );
    expect(() =>
      findDraft(
        [release(1, "v0.1.0", true), release(2, "v0.1.0", true)],
        "v0.1.0",
      ),
    ).toThrow(/drafts/);
  });
});

describe("notesFromTag", () => {
  it("takes the annotated tag message without its signature", () => {
    expect(
      notesFromTag(
        "Faster.\n\n- One\n-----BEGIN PGP SIGNATURE-----\nabc\n",
        "0.1.0",
      ),
    ).toBe("Faster.\n\n- One");
  });

  it("names the version for a lightweight or empty tag", () => {
    expect(notesFromTag(undefined, "0.1.0")).toBe("RMGR Viewer 0.1.0");
    expect(notesFromTag("\n", "0.1.0")).toBe("RMGR Viewer 0.1.0");
  });

  it("discloses the unsigned-installer warnings in the release body", () => {
    const body = releaseBody("Faster.");
    expect(body.startsWith("Faster.")).toBe(true);
    expect(body).toContain("Open Anyway");
    expect(body).toContain("Run anyway");
  });
});
