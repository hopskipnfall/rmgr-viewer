/**
 * The steps of .github/workflows/release.yml and dev-feed.yml:
 *
 *   tsx scripts/release/cli.ts validate | draft | manifest | feed
 *
 * Inputs come from environment variables, never from the command line.
 */
import { appendFileSync, readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { findDraft, notesFromTag, releaseBody } from "./draft";
import { CONFIG_FILES, editionConfig } from "./editions";
import { FEED_TAG, highestDevRelease, reconcileFeed, type Feed } from "./feed";
import * as github from "./github";
import {
  assembleManifest,
  downloadUrl,
  parseManifest,
  requireInstallers,
  verifyArtifacts,
} from "./manifest";
import { assertPublicKey } from "./signature";
import {
  editionOf,
  parseVersion,
  versionForTag,
  type Edition,
} from "./version";

function env(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

function output(name: string, value: string) {
  appendFileSync(env("GITHUB_OUTPUT"), `${name}=${value}\n`);
}

function publicKey(edition: Edition) {
  const key = editionConfig(edition).plugins.updater.pubkey;
  try {
    assertPublicKey(key);
  } catch (error) {
    throw new Error(
      `${CONFIG_FILES[edition]}: ${(error as Error).message} Generate the ${edition} key pair and commit its public key before releasing (README, "Releasing").`,
      { cause: error },
    );
  }
  return key;
}

/** The tag being released, checked against package.json. */
function release() {
  const tag = env("TAG");
  const { version } = JSON.parse(readFileSync("package.json", "utf8")) as {
    version: string;
  };
  const parsed = versionForTag(tag, version);
  return { tag, version: parsed.text, edition: editionOf(parsed) };
}

function validate() {
  const { version, edition } = release();
  publicKey(edition);
  output("edition", edition);
  console.log(`Releasing ${edition} ${version}.`);
}

async function draft() {
  const { tag, version, edition } = release();
  const notes = notesFromTag(await github.tagMessage(tag), version);
  const existing = findDraft(await github.listReleases(), tag);
  const fields = {
    name: `${editionConfig(edition).productName} ${tag}`,
    prerelease: edition === "dev",
  };
  const { id } = existing
    ? await github.updateRelease(existing.id, fields)
    : await github.createRelease({
        ...fields,
        tag_name: tag,
        body: releaseBody(notes),
        draft: true,
        make_latest: "false",
      });
  output("release_id", String(id));
}

async function manifest() {
  const { tag, version, edition } = release();
  const key = publicKey(edition);
  const id = Number(env("RELEASE_ID"));
  const target = await github.getRelease(id);
  if (
    !target.draft ||
    target.tag_name !== tag ||
    target.prerelease !== (edition === "dev")
  )
    throw new Error(
      `Release ${id} is no longer the ${edition} draft of ${tag}.`,
    );

  const assets = await github.listAssets(id);
  const names = assets.map((asset) => asset.name);
  requireInstallers(names);
  const asset = (name: string) => assets.find((item) => item.name === name)!;
  const signatures: Record<string, string> = {};
  for (const name of names.filter((n) => n.endsWith(".sig")))
    signatures[name] = (await github.downloadAsset(asset(name))).toString();

  const result = assembleManifest({
    version,
    notes: notesFromTag(await github.tagMessage(tag), version),
    date: new Date().toISOString(),
    assets: names,
    signatures,
  });
  // A draft has no public URLs yet: fetch the same bytes through the API.
  await verifyArtifacts(result, key, (url) =>
    github.downloadAsset(asset(url.slice(url.lastIndexOf("/") + 1))),
  );
  if (names.includes("latest.json"))
    await github.deleteAsset(asset("latest.json").id);
  await github.uploadAsset(
    id,
    "latest.json",
    JSON.stringify(result, null, 2) + "\n",
  );
}

/** The `dev-feed` release as reconcileFeed's storage. */
function releaseFeed(id: number): Feed {
  const find = async (name: string) =>
    (await github.listAssets(id)).find((asset) => asset.name === name);
  const remove = async (name: string) => {
    const asset = await find(name);
    if (asset) await github.deleteAsset(asset.id);
  };
  return {
    remove,
    async read(name) {
      const asset = await find(name);
      return asset && (await github.downloadAsset(asset)).toString();
    },
    versionOf(text) {
      try {
        const { version } = parseManifest(text);
        return parseVersion(version)?.dev === undefined ? undefined : version;
      } catch {
        return undefined;
      }
    },
    // Upload beside the old file first, so the public gap is one rename long.
    async write(name, text) {
      const next = `${name}.next`;
      await remove(next);
      const uploaded = await github.uploadAsset(id, next, text);
      await remove(name);
      await github.renameAsset(uploaded.id, name);
    },
    async verify(text) {
      const url = downloadUrl(FEED_TAG, "latest.json");
      for (let attempt = 1; ; attempt++) {
        try {
          if ((await github.download(url)).toString() === text) return;
          throw new Error(`${url} does not serve the new manifest.`);
        } catch (error) {
          if (attempt === 12) throw error;
          await sleep(5000);
        }
      }
    },
  };
}

async function feed() {
  const bootstrap = process.env.BOOTSTRAP === "true";
  const key = publicKey("dev");
  const releases = await github.listReleases();
  const candidate = highestDevRelease(releases)?.text;

  let home = releases.find((item) => item.tag_name === FEED_TAG);
  if (home && (home.draft || !home.prerelease))
    throw new Error(`${FEED_TAG} must be a published prerelease.`);
  if (!home) {
    if (!bootstrap || !candidate)
      throw new Error(
        `There is no ${FEED_TAG} release. Publish a dev release, then run this workflow with bootstrap enabled.`,
      );
    home = await github.createRelease({
      tag_name: FEED_TAG,
      target_commitish: "master",
      name: "Dev update feed",
      body: "Holds the update manifest read by RMGR Viewer Dev. Download the app from a versioned release.",
      prerelease: true,
      make_latest: "false",
    });
  }

  console.log(
    await reconcileFeed(releaseFeed(home.id), {
      candidate,
      bootstrap,
      async load() {
        const url = downloadUrl(`v${candidate}`, "latest.json");
        const text = (await github.download(url)).toString();
        await verifyArtifacts(
          parseManifest(text, candidate),
          key,
          github.download,
        );
        return text;
      },
    }),
  );
}

const commands: Record<string, () => void | Promise<void>> = {
  validate,
  draft,
  manifest,
  feed,
};
const command = commands[process.argv[2] ?? ""];
if (!command)
  throw new Error(`Usage: cli.ts ${Object.keys(commands).join(" | ")}`);
await command();
