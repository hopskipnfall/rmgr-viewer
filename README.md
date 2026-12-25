# rmgr-viewer

A desktop replay library and match viewer for _Super Smash Bros. (N64)_ and _Smash Remix_.
Open a folder of `.rmgr` recordings from [RMG-K](https://github.com/hopskipnfall/RMG-K)
to browse play sessions, watch individual games and review specific exchanges.
Replay analysis runs locally. The public website opens one recording at a time. The desktop app and development server support full libraries and optional sample sessions.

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

**Install.** Download the installer for your OS from the [Releases](https://github.com/hopskipnfall/rmgr-viewer/releases) page (`.dmg`, `.msi`/`-setup.exe`, `.AppImage`/`.deb`). Builds are unsigned, so the first launch needs one extra step:

- **macOS (Gatekeeper):** right-click the app and choose Open, then Open again. Or run `xattr -dr com.apple.quarantine "/Applications/RMGR Viewer.app"`.
- **Windows (SmartScreen):** click More info, then Run anyway.

**Library folder.** On first launch, choose the folder where RMG-K saves recordings or open a single replay. Returning users keep their chosen folder. It watches the folder, skips empty recordings and never edits replay files. **Rescan** checks for changes.

**Managing recordings.** Open **•••** beside a game. **Remove from library** hides it across scans and leaves the file in place. **Archive replay** keeps its statistics and notes visible and moves the recording to the system Trash. Analyze a two-player game first to save its stats. **Move to Trash and remove** hides the game as well. Both Trash actions ask for confirmation and affect the shared RMG-K folder. Space is reclaimed when you empty Trash.

Use **Settings → Removed replays** to show hidden games again. For playback or fresh analysis, restore the original recording to the folder and rescan. Rebuilding the index preserves archived and hidden records. These choices are local to the selected library.

**Processing.** Indexing reads new recordings for playback. **Analyze new** computes statistics for indexed games. **Update older stats** replaces results from previous versions. Both actions apply to all eligible recordings available in the library. You can keep watching and reviewing games without either action. Progress separates results by analysis version.

**Pause** holds the current job until you resume. **Stop** keeps completed batches. Use **Rescan** to finish indexing or select the relevant stats action to continue. Opening the player automatically suspends background work until you leave it. A manual pause stays in effect.

**Opening `.rmgr` files.** The installer associates `.rmgr` files with RMGR Viewer on macOS, Windows, and Linux (`.deb`/`.rpm`). Opening a `.rmgr` file from Finder, File Explorer, or your file manager launches RMGR Viewer (or focuses the running window) and loads that game directly. Files outside your library folder open for playback without being added to your library stats.

**Desktop storage.** Each selected folder has its own SQLite database in app data. The app indexes recordings from scratch on first use. It leaves old project files and browser caches untouched. To bring in previously exported data, use **Import project** in Settings. Use **Export project** before moving a replay folder or changing computers.

**Bringing over web data.** The desktop app has its own storage. Import a previously exported project in the desktop app to carry over notes, comments and settings. The public viewer leaves earlier browser libraries untouched.

**Development.** Requires the Rust toolchain and [Tauri's platform prerequisites](https://tauri.app/start/prerequisites/). Run `npm run tauri:dev` (or `npm run tauri:build`).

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

The player starts paused. Click the stage or press Space to play. Use the arrow keys to step one frame at a time.

- Relative paths resolve against the player URL. A path on the embedding site needs its full HTTPS URL. Encode the entire value of `src` with `encodeURIComponent` or `URLSearchParams`.
- For another host, serve the recording itself with `Access-Control-Allow-Origin: https://replay.12cb.dev` or `*`. The player fetches directly without cookies. Remote recordings have a 64 MiB download limit and a 30-second timeout.
- Use a public URL. Anyone who can see the embed can retrieve its recording. A local filesystem path cannot be shared this way.

Build and preview the actual Pages site with `npm run build:pages` followed by `npm run preview:pages`. The production artifact is `dist-pages/`. The desktop app continues to use `dist/`.

## Deployment

The browser build uses the root path `/` in development and deployment. See [the Pages workflow](.github/workflows/deploy.yml) for deployment triggers.

## License

GPL-3.0-only.
