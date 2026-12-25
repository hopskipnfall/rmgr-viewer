// The dev update feed: one `latest.json` on the permanent `dev-feed` release.
import type { Release } from "./draft";
import { compareVersions, parseVersion, type Version } from "./version";

export const FEED_TAG = "dev-feed";
const CURRENT = "latest.json";
const SAVED = "previous.json";

export function highestDevRelease(releases: Release[]): Version | undefined {
  return releases
    .filter((release) => !release.draft && release.prerelease)
    .map(({ tag_name }) =>
      tag_name.startsWith("v") ? parseVersion(tag_name.slice(1)) : undefined,
    )
    .filter((version): version is Version => version?.dev !== undefined)
    .sort(compareVersions)
    .at(-1);
}

export interface Feed {
  /** Returns undefined only when the file is certainly absent. */
  read(name: string): Promise<string | undefined>;
  /** The version of a valid dev manifest, else undefined. */
  versionOf(text: string): string | undefined;
  write(name: string, text: string): Promise<void>;
  remove(name: string): Promise<void>;
  /** Throws unless the public feed URL serves `text`. */
  verify(text: string): Promise<void>;
}

/**
 * Moves the feed up to `candidate`, never down or sideways. `load` returns the
 * candidate's manifest after validating everything it points to.
 */
export async function reconcileFeed(
  feed: Feed,
  {
    candidate,
    bootstrap,
    load,
  }: {
    candidate: string | undefined;
    bootstrap: boolean;
    load: () => Promise<string>;
  },
): Promise<string> {
  const valid = async (name: string) => {
    const text = await feed.read(name);
    const version = text && parseVersion(feed.versionOf(text) ?? "");
    return text && version ? { text, version } : undefined;
  };
  const publish = async (text: string) => {
    await feed.write(CURRENT, text);
    await feed.verify(text);
  };

  let current = await valid(CURRENT);
  if (!current) {
    current = await valid(SAVED);
    if (current) await publish(current.text);
    else if (!bootstrap)
      throw new Error(
        "The dev feed has no usable manifest. Run this workflow with bootstrap enabled to fill it.",
      );
    else if (!candidate)
      throw new Error("There is no published dev release to bootstrap from.");
  }

  const next = candidate ? parseVersion(candidate) : undefined;
  if (!next || (current && compareVersions(next, current.version) <= 0))
    return `Feed stays at ${current!.version.text}.`;

  const text = await load();
  if (current) await feed.write(SAVED, current.text);
  try {
    await publish(text);
  } catch (error) {
    if (current) await publish(current.text);
    else await feed.remove(CURRENT);
    throw error;
  }
  if (!current) await feed.write(SAVED, text);
  return `Feed now serves ${next.text}.`;
}
