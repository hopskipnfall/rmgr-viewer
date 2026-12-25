import { describe, expect, it } from "vitest";
import {
  assembleManifest,
  parseManifest,
  requireInstallers,
  verifyArtifacts,
  type Manifest,
} from "./manifest";
import { disposableKey } from "./testSigning";

const key = disposableKey();
const version = "0.3.0-dev.12";
const base = `https://github.com/hopskipnfall/rmgr-viewer/releases/download/v${version}/`;
const exe = `RMGR.Viewer.Dev_${version}_x64-setup.exe`;
const appImage = `RMGR.Viewer.Dev_${version}_amd64.AppImage`;
const files: Record<string, Buffer> = {
  [exe]: Buffer.from("windows"),
  [appImage]: Buffer.from("linux"),
};
const signatures = Object.fromEntries(
  Object.entries(files).map(([name, bytes]) => [
    `${name}.sig`,
    key.sign(bytes, version),
  ]),
);
const input = {
  version,
  notes: "Fixes.",
  date: "2026-01-02T03:04:05.000Z",
  assets: [exe, appImage, `${exe}.sig`, `${appImage}.sig`, "x.deb"],
  signatures,
};
const manifest = () => assembleManifest(input);
const parse = (value: unknown) => parseManifest(JSON.stringify(value), version);

describe("assembleManifest", () => {
  it("lists the NSIS and AppImage targets with final versioned URLs", () => {
    expect(manifest()).toEqual({
      version,
      notes: "Fixes.",
      pub_date: input.date,
      platforms: {
        "windows-x86_64-nsis": {
          signature: signatures[`${exe}.sig`],
          url: base + exe,
        },
        "linux-x86_64-appimage": {
          signature: signatures[`${appImage}.sig`],
          url: base + appImage,
        },
      },
    });
  });

  it.each([exe, appImage, `${exe}.sig`, `${appImage}.sig`])(
    "fails without %s",
    (missing) => {
      const assets = input.assets.filter((name) => name !== missing);
      expect(() => assembleManifest({ ...input, assets })).toThrow(/missing/i);
    },
  );

  it("fails when a target is ambiguous or notes are empty", () => {
    expect(() =>
      assembleManifest({ ...input, assets: [...input.assets, "b-setup.exe"] }),
    ).toThrow(/more than one/i);
    expect(() => assembleManifest({ ...input, notes: " " })).toThrow(/notes/);
  });
});

describe("parseManifest", () => {
  it("accepts what assembleManifest writes", () => {
    expect(parse(manifest())).toEqual(manifest());
  });

  const broken: [string, (m: Manifest) => void, RegExp][] = [
    ["another version", (m) => (m.version = "0.3.0-dev.13"), /version/],
    ["no date", (m) => (m.pub_date = "yesterday"), /pub_date/],
    ["no notes", (m) => (m.notes = ""), /notes/],
    [
      "no NSIS target",
      (m) => delete m.platforms["windows-x86_64-nsis"],
      /platforms/,
    ],
    [
      "a generic fallback target",
      (m) =>
        (m.platforms["linux-x86_64"] = m.platforms["linux-x86_64-appimage"]!),
      /platforms/,
    ],
    [
      "an empty signature",
      (m) => (m.platforms["windows-x86_64-nsis"]!.signature = ""),
      /signature/,
    ],
    ...[
      base.replace(`v${version}`, "untagged-abc123") + exe,
      base.replace(`v${version}`, "dev-feed") + exe,
      base.replace("hopskipnfall", "someone") + exe,
      base.replace("https:", "http:") + exe,
      base + "nested/" + exe,
      base + "../v0.1.0/" + exe,
      base + exe + "?x=1",
      base + appImage,
      exe,
    ].map((url): [string, (m: Manifest) => void, RegExp] => [
      url,
      (m) => (m.platforms["windows-x86_64-nsis"]!.url = url),
      /url/i,
    ]),
  ];
  it.each(broken)("rejects %s", (_, edit, message) => {
    const value = manifest();
    edit(value);
    expect(() => parse(value)).toThrow(message);
  });
});

describe("verifyArtifacts", () => {
  const download = async (url: string) => files[url.slice(base.length)]!;

  it("verifies every target with the edition key", async () => {
    await expect(
      verifyArtifacts(manifest(), key.publicKey, download),
    ).resolves.toBeUndefined();
    await expect(
      verifyArtifacts(manifest(), disposableKey().publicKey, download),
    ).rejects.toThrow(/different key/);
    await expect(
      verifyArtifacts(manifest(), key.publicKey, async () =>
        Buffer.from("swapped"),
      ),
    ).rejects.toThrow(/does not match/);
  });
});

describe("requireInstallers", () => {
  const all = [exe, appImage, "a.deb", "a.rpm", "a.dmg"];
  it("needs an installer from every platform build", () => {
    expect(() => requireInstallers(all)).not.toThrow();
    for (const name of all)
      expect(() =>
        requireInstallers(all.filter((other) => other !== name)),
      ).toThrow(/missing/i);
  });
});
