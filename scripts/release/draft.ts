// Decisions about the draft release that the platform builds upload to.
export interface Release {
  id: number;
  tag_name: string;
  draft: boolean;
  prerelease: boolean;
}

export function findDraft<T extends Release>(
  releases: T[],
  tag: string,
): T | undefined {
  const matches = releases.filter((release) => release.tag_name === tag);
  if (matches.some((release) => !release.draft))
    throw new Error(`${tag} is already published. Release a higher version.`);
  if (matches.length > 1)
    throw new Error(`${tag} has several drafts. Delete all but one.`);
  return matches[0];
}

export function notesFromTag(message: string | undefined, version: string) {
  const notes = message?.split(/^-----BEGIN [A-Z ]*SIGNATURE-----/m)[0]!.trim();
  return notes || `RMGR Viewer ${version}`;
}

export const releaseBody = (notes: string) => `${notes}

---

These installers have no Apple notarization or Windows publisher signature.

- **macOS:** if the first launch is blocked and you trust the download, open System Settings → Privacy & Security and choose Open Anyway ([Apple's guidance](https://support.apple.com/en-us/102445)). Managed Macs may not allow it.
- **Windows:** if SmartScreen appears and you trust the download, choose More info → Run anyway.
- **Linux:** the DEB and RPM packages register \`.rmgr\` files. The AppImage does not.
`;
