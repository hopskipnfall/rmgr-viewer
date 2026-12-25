import { describe, expect, it } from "vitest";
import { STRINGS } from "./strings";
import { describeUpdates, type Snapshot } from "./view";

const snapshot = (overrides: Partial<Snapshot> = {}): Snapshot => ({
  edition: "prod",
  version: "0.1.0",
  enabled: true,
  delivery: "inApp",
  automatic: true,
  lastChecked: null,
  activity: { kind: "idle" },
  notice: null,
  offer: null,
  ready: false,
  indicator: false,
  ...overrides,
});
const offer = { id: 2, version: "0.2.0", notes: "<b>Fixes</b>" };
const view = (overrides: Partial<Snapshot> = {}) =>
  describeUpdates(snapshot(overrides), STRINGS.en);

describe("what the settings section shows", () => {
  it("never claims to be up to date unless a check just said so", () => {
    expect(view().status).not.toBe(STRINGS.en.upToDate);
    for (const notice of ["noRelease", "checkFailed", "offline"] as const) {
      const shown = view({ notice, lastChecked: 1 });
      expect(shown.status).toBe(STRINGS.en[notice]);
      expect(shown.actions).toEqual(["retry"]);
    }
    expect(view({ notice: "upToDate" }).status).toBe(STRINGS.en.upToDate);
  });

  it("offers a download in app and only a link for manual packages", () => {
    const inApp = view({ offer, indicator: true });
    expect(inApp.actions).toEqual(["check", "download", "defer"]);
    expect(inApp.notes).toBe("<b>Fixes</b>");
    expect(view({ offer, delivery: "manual" }).actions).toEqual([
      "check",
      "release",
    ]);
  });

  it("keeps downloading and installing as separate steps", () => {
    const downloading = view({
      offer,
      activity: { kind: "downloading", received: 45, total: 100 },
    });
    expect(downloading.actions).toEqual(["cancel"]);
    expect(downloading.progress).toBe(0.45);
    expect(downloading.status).toContain("45%");
    const unknown = view({
      offer,
      activity: { kind: "downloading", received: 45, total: null },
    });
    expect(unknown.progress).toBe(null);
    expect(view({ offer, ready: true }).actions).toEqual(["check", "install"]);
  });

  it("offers a retry and the release page after a failure", () => {
    const failed = view({ offer, notice: "downloadFailed" });
    expect(failed.actions).toEqual(["check", "download", "release"]);
    expect(failed.retryLabel).toBe(true);
    expect(
      view({ offer, ready: true, notice: "installFailed" }).actions,
    ).toEqual(["check", "install", "release"]);
  });

  it("offers nothing to press in a build without updates", () => {
    const off = view({ enabled: false });
    expect(off.status).toBe(STRINGS.en.unavailable);
    expect(off.actions).toEqual([]);
    expect(off.progress).toBeUndefined();
  });

  it("has every string in both languages", () => {
    expect(Object.keys(STRINGS.ja).sort()).toEqual(
      Object.keys(STRINGS.en).sort(),
    );
  });
});
