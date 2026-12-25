import { describe, expect, it } from "vitest";
import {
  compareVersions,
  editionOf,
  parseTag,
  parseVersion,
  versionForTag,
} from "./version";

const version = (text: string) => parseVersion(text)!;

describe("parseTag", () => {
  it.each(["v0.1.0", "v10.20.30", "v0.3.0-dev.12", "v1.0.0-dev.0"])(
    "accepts %s",
    (tag) => expect(parseTag(tag).text).toBe(tag.slice(1)),
  );

  it.each([
    "0.1.0",
    "v0.1",
    "v0.1.0.0",
    "v01.1.0",
    "v0.01.0",
    "v0.1.00",
    "v0.1.0-dev",
    "v0.1.0-dev.01",
    "v0.1.0-rc.1",
    "v0.1.0-dev.1.2",
    "v0.1.0+build",
    "v0.1.0\n",
    "dev-feed",
    "",
  ])("rejects %j", (tag) => expect(() => parseTag(tag)).toThrow(/tag/i));
});

describe("versionForTag", () => {
  it("requires the tag to equal the package version", () => {
    expect(versionForTag("v0.2.0", "0.2.0").text).toBe("0.2.0");
    expect(() => versionForTag("v0.2.0", "0.2.1")).toThrow(/package\.json/);
    expect(() => versionForTag("v0.2.0-dev.1", "0.2.0")).toThrow(
      /package\.json/,
    );
  });
});

describe("editionOf", () => {
  it("follows the version form", () => {
    expect(editionOf(version("0.2.0"))).toBe("prod");
    expect(editionOf(version("0.3.0-dev.12"))).toBe("dev");
  });
});

describe("compareVersions", () => {
  it.each([
    ["0.3.0-dev.9", "0.3.0-dev.10"],
    ["0.3.0-dev.10", "0.3.0"],
    ["0.2.0", "0.3.0-dev.1"],
    ["0.9.0", "0.10.0"],
    ["0.1.9", "0.1.10"],
    ["9.0.0", "10.0.0"],
  ])("orders %s before %s", (low, high) => {
    expect(compareVersions(version(low), version(high))).toBeLessThan(0);
    expect(compareVersions(version(high), version(low))).toBeGreaterThan(0);
    expect(compareVersions(version(low), version(low))).toBe(0);
  });
});
