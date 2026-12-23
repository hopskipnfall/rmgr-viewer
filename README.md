# rmgr-viewer

A desktop replay library and match viewer for _Super Smash Bros. (N64)_ and _Smash Remix_.
Open a folder of `.rmgr` recordings from [RMG-K](https://github.com/hopskipnfall/RMG-K)
to browse play sessions, watch individual games and review specific exchanges.
Replay analysis runs locally. Sample sessions are optional.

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

Use the browser build for development. Run the desktop build to exercise folder watching, automatic project backups and opening files from the operating system.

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

**Library folder.** On first launch, choose the folder where RMG-K saves recordings or open a single replay. Returning users keep their chosen folder. The app also recognizes an existing project in `~/Documents/Replays`. It watches the folder, skips empty recordings and never edits replay files. **Rescan** checks for changes.

**Processing.** Indexing reads new recordings for playback. **Analyze new** computes statistics for indexed games. **Update older stats** replaces results from previous versions. Both actions apply to all eligible recordings available in the library. You can keep watching and reviewing games without either action. Progress separates results by analysis version.

**Pause** holds the current job until you resume. **Stop** keeps completed batches. Use **Rescan** to finish indexing or select the relevant stats action to continue. Opening the player automatically suspends background work until you leave it. A manual pause stays in effect.

**Opening `.rmgr` files.** The installer associates `.rmgr` files with RMGR Viewer on macOS, Windows, and Linux (`.deb`/`.rpm`). Opening a `.rmgr` file from Finder, File Explorer, or your file manager launches RMGR Viewer (or focuses the running window) and loads that game directly. Files outside your library folder open for playback without being added to your library stats.

**SQLite upgrade.** In Settings, choose **Check library for upgrade**. The app reopens and checks the recordings in your folder. Confirm **Use SQLite** to copy the verified games and your project data into a database on this device. You can cancel before the final switch. Unmatched cache entries stay in the private pre-upgrade backup, which can include data from other folders.

After the upgrade, the folder path selects the database. Use **Export project** before moving a folder or changing computers. The previous project file stays unchanged, so older app versions will only see earlier edits. **Export pre-upgrade backup** saves the original data for recovery. Use **Export project** for a transferable copy of your current work.

**Project file before upgrade.** Notes, session and matchup comments, your identity, YouTube links and hand-set perspectives are saved to `rmgr-viewer-project.json` in the library folder (written atomically, with the last 3 backups as `.bak.1` to `.bak.3`), so they survive app updates and reinstalls. The stats cache stays inside the app and is rebuilt from your replays. Each library folder has its own project file.

**Bringing over web data.** The desktop app has its own storage. In the web app use project export, then project import in the desktop app to carry over notes, comments and settings.

**Development.** Requires the Rust toolchain and [Tauri's platform prerequisites](https://tauri.app/start/prerequisites/). Run `npm run tauri:dev` (or `npm run tauri:build`).

## Deployment

The browser build uses the root path `/` in development and deployment. See [the Pages workflow](.github/workflows/deploy.yml) for deployment triggers.

## License

GPL-3.0-only.
