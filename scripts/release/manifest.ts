// The static `latest.json` read by the Tauri updater.
import { verifySignature } from "./signature";
import { parseVersion } from "./version";

export const REPOSITORY = "hopskipnfall/rmgr-viewer";

export const downloadUrl = (tag: string, asset: string) =>
  `https://github.com/${REPOSITORY}/releases/download/${tag}/${asset}`;

// Installer-specific keys only: the updater would otherwise fall back to a
// generic `linux-x86_64` entry from a DEB or RPM install.
const TARGETS = {
  "windows-x86_64-nsis": "-setup.exe",
  "linux-x86_64-appimage": ".AppImage",
} as const;

export interface Manifest {
  version: string;
  notes: string;
  pub_date: string;
  platforms: Record<string, { signature: string; url: string }>;
}

/** Fails if a build did not upload an installer for every platform. */
export function requireInstallers(assets: string[]) {
  for (const suffix of [...Object.values(TARGETS), ".deb", ".rpm", ".dmg"])
    if (!assets.some((name) => name.endsWith(suffix)))
      throw new Error(`The release is missing a ${suffix} installer.`);
}

export function assembleManifest(input: {
  version: string;
  notes: string;
  date: string;
  assets: string[];
  signatures: Record<string, string>;
}): Manifest {
  const platforms: Manifest["platforms"] = {};
  for (const [target, suffix] of Object.entries(TARGETS)) {
    const [asset, ...others] = input.assets.filter((n) => n.endsWith(suffix));
    if (!asset) throw new Error(`Missing the ${suffix} asset for ${target}.`);
    if (others.length) throw new Error(`More than one ${suffix} asset.`);
    const signature = input.signatures[`${asset}.sig`]?.trim();
    if (!signature || !input.assets.includes(`${asset}.sig`))
      throw new Error(`Missing ${asset}.sig.`);
    platforms[target] = {
      signature,
      url: downloadUrl(`v${input.version}`, asset),
    };
  }
  return parseManifest(
    JSON.stringify({
      version: input.version,
      notes: input.notes,
      pub_date: input.date,
      platforms,
    }),
    input.version,
  );
}

/** Parses and validates a manifest. Does not download anything. */
export function parseManifest(text: string, expected?: string): Manifest {
  const manifest = JSON.parse(text) as Manifest;
  const { version, notes, pub_date, platforms } = manifest ?? {};
  if (
    typeof version !== "string" ||
    !parseVersion(version) ||
    (expected !== undefined && version !== expected)
  )
    throw new Error(
      `Manifest version ${version} is not ${expected ?? "valid"}.`,
    );
  if (typeof notes !== "string" || !notes.trim())
    throw new Error("Manifest notes are empty.");
  if (
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)$/.test(
      pub_date,
    ) ||
    Number.isNaN(Date.parse(pub_date))
  )
    throw new Error("Manifest pub_date is not an RFC 3339 date.");
  const targets = Object.keys(TARGETS).sort().join();
  if (
    Object.keys(platforms ?? {})
      .sort()
      .join() !== targets
  )
    throw new Error(`Manifest platforms must be exactly ${targets}.`);
  const base = downloadUrl(`v${version}`, "");
  for (const [target, suffix] of Object.entries(TARGETS)) {
    const { url, signature } = platforms[target]!;
    if (typeof signature !== "string" || !signature)
      throw new Error(`Manifest ${target} has no signature.`);
    if (
      typeof url !== "string" ||
      !url.startsWith(base) ||
      !url.endsWith(suffix) ||
      !/^[\w.-]+$/.test(url.slice(base.length))
    )
      throw new Error(`Manifest ${target} URL is not a ${suffix} of ${base}`);
  }
  return manifest;
}

export async function verifyArtifacts(
  manifest: Manifest,
  publicKey: string,
  download: (url: string) => Promise<Uint8Array>,
) {
  for (const { url, signature } of Object.values(manifest.platforms))
    verifySignature(
      await download(url),
      signature,
      publicKey,
      manifest.version,
    );
}
