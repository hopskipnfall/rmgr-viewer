// Release tags and versions. Only `X.Y.Z` (prod) and `X.Y.Z-dev.N` (dev) exist,
// tagged with a leading `v`.

export type Edition = "prod" | "dev";

export interface Version {
  text: string;
  core: [number, number, number];
  dev?: number;
}

const NUMBER = "(0|[1-9]\\d*)";
const VERSION = new RegExp(
  `^${NUMBER}\\.${NUMBER}\\.${NUMBER}(?:-dev\\.${NUMBER})?$`,
);

export function parseVersion(text: string): Version | undefined {
  const match = VERSION.exec(text);
  if (!match) return undefined;
  const [, major, minor, patch, dev] = match;
  return {
    text,
    core: [Number(major), Number(minor), Number(patch)],
    ...(dev === undefined ? {} : { dev: Number(dev) }),
  };
}

export function parseTag(tag: string): Version {
  const version = tag.startsWith("v") ? parseVersion(tag.slice(1)) : undefined;
  if (!version)
    throw new Error(
      `Release tag ${JSON.stringify(tag)} must be vX.Y.Z or vX.Y.Z-dev.N without leading zeros.`,
    );
  return version;
}

export function versionForTag(tag: string, packageVersion: string): Version {
  const version = parseTag(tag);
  if (version.text !== packageVersion)
    throw new Error(
      `Tag ${tag} does not match package.json version ${packageVersion}.`,
    );
  return version;
}

export function editionOf(version: Version): Edition {
  return version.dev === undefined ? "prod" : "dev";
}

export function compareVersions(a: Version, b: Version): number {
  for (const [index, part] of a.core.entries()) {
    const difference = part - b.core[index]!;
    if (difference) return Math.sign(difference);
  }
  // A stable release sorts after its own prereleases.
  if (a.dev === b.dev) return 0;
  return Math.sign((a.dev ?? Infinity) - (b.dev ?? Infinity));
}
