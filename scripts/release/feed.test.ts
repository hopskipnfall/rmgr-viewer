import { describe, expect, it } from "vitest";
import { highestDevRelease, reconcileFeed, type Feed } from "./feed";

const release = (tag_name: string, extra = {}) => ({
  id: 1,
  tag_name,
  draft: false,
  prerelease: true,
  ...extra,
});

describe("highestDevRelease", () => {
  it("picks the highest published dev prerelease by SemVer", () => {
    expect(
      highestDevRelease([
        release("v0.3.0-dev.9"),
        release("v0.3.0-dev.10"),
        release("v0.3.0-dev.11", { draft: true }),
        release("v0.3.0-dev.12", { prerelease: false }),
        release("v0.4.0"),
        release("dev-feed"),
        release("v0.5.0-rc.1"),
      ])?.text,
    ).toBe("0.3.0-dev.10");
    expect(highestDevRelease([release("dev-feed")])).toBeUndefined();
  });
});

const manifest = (version: string) => JSON.stringify({ version });

function fakeFeed(files: Record<string, string>) {
  const log: string[] = [];
  const failures = new Set<string>();
  const step = (name: string) => {
    log.push(name);
    if (failures.delete(name)) throw new Error(`${name} failed`);
  };
  const feed: Feed = {
    read: async (name) => files[name],
    versionOf: (text) => {
      try {
        return (JSON.parse(text) as { version: string }).version;
      } catch {
        return undefined;
      }
    },
    write: async (name, text) => {
      step(`write ${name}`);
      files[name] = text;
    },
    remove: async (name) => {
      step(`remove ${name}`);
      delete files[name];
    },
    verify: async (text) => {
      step("verify");
      expect(files["latest.json"]).toBe(text);
    },
  };
  return { feed, files, log, failures };
}

const run = (
  fake: ReturnType<typeof fakeFeed>,
  candidate: string | undefined,
  bootstrap = false,
) =>
  reconcileFeed(fake.feed, {
    candidate,
    bootstrap,
    load: async () => manifest(candidate!),
  });

describe("reconcileFeed", () => {
  it("advances dev.9 to dev.10, saving the previous manifest first", async () => {
    const fake = fakeFeed({ "latest.json": manifest("0.3.0-dev.9") });
    await run(fake, "0.3.0-dev.10");
    expect(fake.files).toEqual({
      "latest.json": manifest("0.3.0-dev.10"),
      "previous.json": manifest("0.3.0-dev.9"),
    });
    expect(fake.log).toEqual([
      "write previous.json",
      "write latest.json",
      "verify",
    ]);
  });

  it.each(["0.3.0-dev.10", "0.3.0-dev.9", undefined])(
    "leaves the feed alone for candidate %s",
    async (candidate) => {
      const fake = fakeFeed({ "latest.json": manifest("0.3.0-dev.10") });
      await run(fake, candidate);
      expect(fake.log).toEqual([]);
    },
  );

  it("does not touch the feed when the candidate fails validation", async () => {
    const fake = fakeFeed({ "latest.json": manifest("0.3.0-dev.9") });
    await expect(
      reconcileFeed(fake.feed, {
        candidate: "0.3.0-dev.10",
        bootstrap: false,
        load: async () => {
          throw new Error("bad signature");
        },
      }),
    ).rejects.toThrow("bad signature");
    expect(fake.log).toEqual([]);
  });

  it.each(["write latest.json", "verify"])(
    "restores the previous manifest when %s fails",
    async (failure) => {
      const fake = fakeFeed({ "latest.json": manifest("0.3.0-dev.9") });
      fake.failures.add(failure);
      await expect(run(fake, "0.3.0-dev.10")).rejects.toThrow(failure);
      expect(fake.files["latest.json"]).toBe(manifest("0.3.0-dev.9"));
      expect(fake.log.at(-1)).toBe("verify");
    },
  );

  it.each([undefined, "not json"])(
    "recovers the saved manifest before advancing when current is %s",
    async (current) => {
      const files: Record<string, string> = {
        "previous.json": manifest("0.3.0-dev.9"),
      };
      if (current) files["latest.json"] = current;
      const fake = fakeFeed(files);
      await run(fake, "0.3.0-dev.10");
      expect(fake.log).toEqual([
        "write latest.json",
        "verify",
        "write previous.json",
        "write latest.json",
        "verify",
      ]);
      expect(fake.files["latest.json"]).toBe(manifest("0.3.0-dev.10"));
    },
  );

  it("never goes below the recovered version", async () => {
    const fake = fakeFeed({ "previous.json": manifest("0.3.0-dev.10") });
    await run(fake, "0.3.0-dev.9");
    expect(fake.files["latest.json"]).toBe(manifest("0.3.0-dev.10"));
  });

  it("fills an empty feed only when asked to bootstrap", async () => {
    const fake = fakeFeed({});
    await expect(run(fake, "0.3.0-dev.1")).rejects.toThrow(/bootstrap/);
    expect(fake.log).toEqual([]);
    await run(fake, "0.3.0-dev.1", true);
    expect(fake.files).toEqual({
      "latest.json": manifest("0.3.0-dev.1"),
      "previous.json": manifest("0.3.0-dev.1"),
    });
  });

  it("leaves an empty feed empty when bootstrapping fails", async () => {
    const fake = fakeFeed({});
    fake.failures.add("verify");
    await expect(run(fake, "0.3.0-dev.1", true)).rejects.toThrow("verify");
    expect(fake.files).toEqual({});
  });
});
