# rmgr-viewer

A desktop replay library and match viewer for _Super Smash Bros. (N64)_ and _Smash Remix_.
Open a folder of `.rmgr` recordings from [RMG-K](https://github.com/hopskipnfall/RMG-K)
to browse play sessions, watch individual games and review specific exchanges.
Replay analysis runs locally. The public website opens one recording at a time. The desktop app and development server support full libraries.

> **Alpha software.** Everything here — the UI, the viewer's own code, and the `.rmgr`
> format it reads — is under active early development and subject to change without
> notice. Replay files created with the current version of RMG-K are not guaranteed to
> keep working with future versions of this viewer, or vice versa.

> This is an unofficial, fan-made project and is not affiliated with, endorsed by, or
> sponsored by Nintendo. "Super Smash Bros." and other referenced trademarks are the
> property of their respective owners.

## Features

- **Match Playback**: Scrub, play/pause, step frame-by-frame, and variable speed modifier (`1x`, `0.5x`, `0.25x`).
- **Interactive Visualizers**: Directional Influence (DI) vectors and controller overlays, Pikachu Quick Attack recovery paths, and real-time controller stick input pads.
- **Situational Analysis**: Offstage Edge Guarding & Recovery, Ledge Trapping & Getups (<100% vs ≥100%), Neutral Openings & Whiff Punish classification, Kill Combos, and Angel Invincibility.
- **Multi-Replay Library**: Cross-game aggregate statistics, historical matchup baselines ($\Delta\%$), and session identity resolution.
- **Documentation**: See [Analysis Engine Specifications](docs/ANALYSIS_SPECIFICATIONS.md) for full mathematical definitions, state taxonomies, and coordinate systems.

## Local development

Use the browser build for development. Run the desktop build to exercise folder watching, SQLite storage and opening files from the operating system.

```bash
npm install
npm run dev
```

```bash
npm run build      # tsc -b && vite build, output in dist/
npm run typecheck  # tsc --noEmit
npm run lint
npm test
npm run format:check
```

## Desktop app

A Tauri desktop build (macOS, Windows, Linux) points at a library folder and keeps read access to it, so replays never need re-importing, and new recordings appear automatically.

**Install.** Download the installer for your OS from the [Releases](https://github.com/hopskipnfall/rmgr-viewer/releases) page.

| OS      | Download         | Updating                                                                   |
| ------- | ---------------- | -------------------------------------------------------------------------- |
| Windows | `-setup.exe`     | In the app.                                                                |
| Linux   | `.AppImage`      | In the app, when the AppImage file and its folder are writable.            |
| Linux   | `.deb` or `.rpm` | The app links to the release. Install the newer package.                   |
| macOS   | universal `.dmg` | The app links to the release. Quit the app and replace it in Applications. |

Only the packages register `.rmgr` files on Linux.

**Updates.** The app looks for a newer release of its own edition at most once a day, while idle. Turn that off, or check on demand, in **Settings → Application updates**. A dot on **Settings** marks a newer version. Nothing is downloaded until you ask. Downloading and installing are separate steps, installing asks first and saves your work, and starting playback cancels a download. An update never analyzes your replays.

The installers have no Apple notarization or Windows publisher signature, so the first launch may be blocked:

- **macOS (Gatekeeper):** if you trust the download, open **System Settings → Privacy & Security** after the blocked launch and choose **Open Anyway** ([Apple's guidance](https://support.apple.com/en-us/102445)). Managed Macs may not allow this.
- **Windows (SmartScreen):** if you trust the download, click **More info**, then **Run anyway** when offered.

**Editions.** **RMGR Viewer** is the stable build. **RMGR Viewer Dev** is a prerelease build that installs alongside it with its own library and settings, and does not register `.rmgr` files. Both can read the same replay folder.

**Library folder.** On first launch, choose the folder where RMG-K saves recordings. To switch folders later, go to **Settings → Library folder → Change…**. The app watches the folder, skips empty recordings and never edits replay files. **Rescan** checks for changes.

**Your names.** Select the tags you play under or skip setup and watch immediately. Edit them in **Settings → Your names**. These choices apply across folders in the same edition. Leave shared names undecided. Games you sat out and games awaiting identification stay watchable and stay out of your personal stats.

**Edit names.** Open a session and choose **Edit names**. Start typing to pick an existing name or enter a new one. Save to update only the listed games. **Reset** removes a session correction. **Settings → Player aliases** combines tags under one name throughout the library, including future imports. Uncheck an alias and save to undo the merge. Session corrections are applied before aliases. These edits travel with library backups and leave replay files, session boundaries and notes intact.

**Which player are you?** Choose this in the Sessions list or Progress to review games across your library. Choose it beside **Games** in a session to update only that session. Only games where your player is unknown are included. Filter by name to select yourself across opponents, or mark games you did not play as **Neither**. Review the selections and save them together. These choices only affect existing games. Use **Your names** for future imports.

**Correct a game.** Open **•••** beside a game or **Edit names.** Open a session and choose **Edit names**. Start typing to pick an existing name or enter a new one. Save to update only the listed games. **Reset** removes a session correction. **Settings → Player aliases** combines tags under one name throughout the library, including future imports. Uncheck an alias and save to undo the merge. Session corrections are applied before aliases. These edits travel with library backups and leave replay files, session boundaries and notes intact.

**Which player are you?** during playback. Clicking a player or **Neither** saves immediately. Uncheck the session option to change just this game. Matching follows names across port changes and skips ambiguous or already identified games. **Clear saved choice** restores name matching for this game. Switching the viewing perspective alone never changes your profile.

**Managing recordings.** Open **•••** beside a game and choose **Manage replay** for two-player games. **Remove from library** hides it across scans and leaves the file in place. **Archive replay** keeps its statistics and notes visible and moves the recording to the system Trash. Analyze a two-player game first to save its stats. **Move to Trash and remove** hides the game as well. Both Trash actions ask for confirmation and affect the shared RMG-K folder. Space is reclaimed when you empty Trash.

Use **Settings → Removed replays** to show hidden games again. For playback or fresh analysis, restore the original recording to the folder and rescan. Rebuilding the index preserves archived and hidden records. These choices are local to the selected library.

**Processing.** Indexing reads new recordings for playback. **Analyze new** computes statistics for indexed games. **Update older stats** replaces results from previous versions. Both actions apply to all eligible recordings available in the library. You can keep watching and reviewing games without either action. Progress separates results by analysis version.

**Pause** holds the current job until you resume. **Stop** keeps completed batches. Use **Rescan** to finish indexing or select the relevant stats action to continue. Opening the player automatically suspends background work until you leave it. A manual pause stays in effect.

**Opening `.rmgr` files.** The stable Windows installer, macOS app and Linux `.deb`/`.rpm` packages associate `.rmgr` files with RMGR Viewer. The AppImage does not. Opening a `.rmgr` file from Finder, File Explorer, or your file manager launches RMGR Viewer (or focuses the running window) and loads that game directly. Files outside your library folder open for playback without being added to your library stats.

**Desktop storage.** Each selected folder has its own SQLite database in app data. The app indexes recordings from scratch on first use. It leaves old project files and browser caches untouched. To bring in a backup, use **Restore backup** in Settings. Use **Save backup** before moving a replay folder or changing computers.

**Bringing over web data.** The desktop app has its own storage. Restore a previously saved backup in the desktop app to carry over notes, comments and settings. The public viewer leaves earlier browser libraries untouched.

**Development.** Requires the Rust toolchain and [Tauri's platform prerequisites](https://tauri.app/start/prerequisites/). Run `npm run tauri:dev` (or `npm run tauri:build`). These build the stable edition. Debug builds do not look for updates unless `RMGR_UPDATER_LIVE=1` is set, and no build does while its updater public key is still the placeholder. For the dev edition, set `RMGR_EDITION=dev` and pass the override, for example `RMGR_EDITION=dev npm run tauri:dev -- --config src-tauri/tauri.dev.conf.json`. No signing key is needed locally.

## Releasing

For maintainers. Pushing a tag builds a **draft** release; nothing is public until you publish it.

|                    | Prod                        | Dev                             |
| ------------------ | --------------------------- | ------------------------------- |
| Version and tag    | `0.2.0`, `v0.2.0`           | `0.3.0-dev.1`, `v0.3.0-dev.1`   |
| GitHub environment | `release-prod`              | `release-dev`                   |
| Public key in      | `src-tauri/tauri.conf.json` | `src-tauri/tauri.dev.conf.json` |
| Publish as         | release, set as latest      | prerelease, never latest        |

### Once, before the first release

1. Make a separate key pair for each edition, each with its own strong password, outside the repository:

   ```bash
   npx tauri signer generate -w ~/rmgr-keys/prod.key
   npx tauri signer generate -w ~/rmgr-keys/dev.key
   ```

2. Commit the contents of each `.pub` file as `plugins.updater.pubkey` in the config listed above, replacing the placeholder. Releases fail while the placeholder is there.
3. In the repository settings, create the `release-prod` and `release-dev` environments, limit their deployments to `v*` tags, and add to each the secrets `TAURI_SIGNING_PRIVATE_KEY` (the private key file's contents) and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
4. Leave GitHub's immutable releases setting off, because the dev feed replaces a release asset.
5. Back up both private keys and passwords, encrypted and offline. A lost key means everyone on that edition has to reinstall by hand.

### Each release

1. Set the version on master, for example `npm version 0.3.0-dev.1 --no-git-tag-version`, and commit `package.json` and `package-lock.json`.
2. Tag that commit with an annotated tag. Its message becomes the plain-text release notes: `git tag -a v0.3.0-dev.1`, then `git push origin v0.3.0-dev.1`.
3. Wait for **Release desktop app** to finish. Check that the draft has the Windows, Linux and macOS installers and `latest.json`, and test them.
4. Publish the draft. For prod, keep **Set as the latest release** checked, then check that [the prod feed](https://github.com/hopskipnfall/rmgr-viewer/releases/latest/download/latest.json) shows the new version. Correct a bad release with a higher version.

**Launch step (manual, once).** The website shows **Desktop release coming soon** instead of a download button. After prod v0.1.0 is published and its feed checks out, replace that text in `pages/index.html` with a link to the release.

Publishing a dev release starts the **Dev update feed** workflow, which copies the highest published dev version's `latest.json` to the `dev-feed` prerelease and never moves it backward. For the very first dev release, and if both manifests on `dev-feed` are lost, run it by hand on master with **bootstrap** checked (the automatic run fails until then). Running it again on master is also how to retry.

## GitHub Pages and embeds

[replay.12cb.dev](https://replay.12cb.dev/) plays a sample or one local recording at a time. The Pages build has its own HTML entry points and uses the same camera, renderer and playback controller as the desktop app. It does not open a library or upload local files.

Use **Embed a replay** on the site to generate a snippet. This example loads the included sample.

```html
<iframe
  title="Smash 64 replay"
  src="https://replay.12cb.dev/embed.html?src=demo.rmgr"
  style="width:100%;aspect-ratio:16/9;border:0"
  loading="lazy"
  allowfullscreen
></iframe>
```

The player starts paused. Click the stage or press Space to play. Use Left and Right to rewind or fast-forward one second. Hold either key to keep seeking. Use comma and period to step one frame at a time.

- Relative paths resolve against the player URL. A path on the embedding site needs its full HTTPS URL. Encode the entire value of `src` with `encodeURIComponent` or `URLSearchParams`.
- For another host, serve the recording itself with `Access-Control-Allow-Origin: https://replay.12cb.dev` or `*`. The player fetches directly without cookies. Remote recordings have a 64 MiB download limit and a 30-second timeout.
- Use a public URL. Anyone who can see the embed can retrieve its recording. A local filesystem path cannot be shared this way.

Build and preview the actual Pages site with `npm run build:pages` followed by `npm run preview:pages`. The production artifact is `dist-pages/`. The desktop app continues to use `dist/`.

## Deployment

The browser build uses the root path `/` in development and deployment. See [the Pages workflow](.github/workflows/deploy.yml) for deployment triggers.

## License

GPL-3.0-only.
