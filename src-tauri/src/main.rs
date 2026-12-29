// Prevents an extra console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{
    collections::{HashMap, HashSet},
    ffi::OsStr,
    path::{Path, PathBuf},
    sync::Mutex,
    time::UNIX_EPOCH,
};

use tauri::{Emitter, Manager};

mod analysis;
mod updates;

const OPEN_REPLAY_FILES_EVENT: &str = "open-replay-files";

// Custom D-Bus ID avoids the leading digit in the identifier ("12cb"), which D-Bus rejects as a
// bus name segment on Linux. Each edition has its own, so launching one never focuses the other.
const DBUS_ID: &str = if matches!(env!("RMGR_EDITION").as_bytes(), b"dev") {
    "dev._12cb.rmgr_viewer.dev"
} else {
    "dev._12cb.rmgr_viewer"
};

#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct OpenedFileInfo {
    path: String,
    name: String,
    size: u64,
    mtime: u64,
}

#[derive(Clone, Debug, PartialEq, Eq)]
struct OpenedPath {
    /// Canonical path (symlinks resolved, Windows verbatim prefix stripped).
    canonical: PathBuf,
    /// Pre-canonical resolved absolute path (preserves symlinked subfolders inside a library root).
    raw: PathBuf,
}

#[derive(Default)]
struct OpenedFiles {
    inner: Mutex<OpenedFilesInner>,
}

#[derive(Default)]
struct OpenedFilesInner {
    frontend_ready: bool,
    pending: Vec<OpenedFileInfo>,
    allowed: HashSet<PathBuf>,
    raw_paths: HashMap<PathBuf, PathBuf>,
}

impl OpenedFiles {
    /// Records OS-opened `.rmgr` files. Before the frontend drains pending files on startup,
    /// they are queued and `None` is returned; once the frontend is listening, `Some(files)`
    /// is returned so the caller can emit them immediately without duplicating delivery.
    fn record(&self, paths: Vec<OpenedPath>) -> Option<Vec<OpenedFileInfo>> {
        let mut seen = HashSet::new();
        let mut infos = Vec::new();
        let mut valid_paths = Vec::new();
        for opened in paths {
            if !seen.insert(opened.canonical.clone()) {
                continue;
            }
            if let Some(info) = opened_file_info(&opened.canonical) {
                valid_paths.push(opened);
                infos.push(info);
            }
        }
        if infos.is_empty() {
            return None;
        }

        let mut inner = self.inner.lock().unwrap();
        for opened in valid_paths {
            inner.raw_paths.insert(opened.canonical.clone(), opened.raw);
            inner.allowed.insert(opened.canonical);
        }
        if inner.frontend_ready {
            Some(infos)
        } else {
            inner.pending.extend(infos);
            None
        }
    }

    fn take_pending(&self) -> Vec<OpenedFileInfo> {
        let mut inner = self.inner.lock().unwrap();
        inner.frontend_ready = true;
        std::mem::take(&mut inner.pending)
    }

    fn is_allowed(&self, path: &Path) -> bool {
        self.inner.lock().unwrap().allowed.contains(path)
    }

    /// Reads an allowlisted `.rmgr` file, re-canonicalizing and re-checking the allowlist,
    /// extension, and file type at read time to guard against symlink swaps.
    fn read_allowed(&self, path: &Path) -> Result<Vec<u8>, String> {
        if !self.is_allowed(path) {
            return Err("File was not opened by the OS".to_string());
        }
        let canonical = canonicalize_normalized(path).map_err(|e| e.to_string())?;
        if !self.is_allowed(&canonical) || !is_rmgr_path(&canonical) || !canonical.is_file() {
            return Err("File is no longer an allowed .rmgr file".to_string());
        }
        std::fs::read(&canonical).map_err(|e| e.to_string())
    }

    /// If `path` is an allowlisted OS-opened file inside `root`, returns its forward-slash
    /// relative path inside `root`. Checks canonicalized `root` against the canonical file path
    /// (handling symlinked roots, macOS `/tmp` -> `/private/tmp`, and Windows mapped drives), and
    /// falls back to comparing the pre-canonical opened path against `root` (handling symlinked
    /// subfolders inside the library folder).
    fn classify_in_root(&self, root: &Path, path: &Path) -> Option<String> {
        let raw = {
            let inner = self.inner.lock().unwrap();
            if !inner.allowed.contains(path) {
                return None;
            }
            inner.raw_paths.get(path).cloned()
        };

        let canonical_root = canonicalize_normalized(root).ok();
        if let Some(ref canon_root) = canonical_root {
            if let Some(rel) = relative_path_in_root(canon_root, path) {
                return Some(rel);
            }
        }
        if let Some(rel) = relative_path_in_root(root, path) {
            return Some(rel);
        }
        if let Some(ref raw_path) = raw {
            if let Some(rel) = relative_path_in_root(root, raw_path) {
                return Some(rel);
            }
            if let Some(ref canon_root) = canonical_root {
                if let Some(rel) = relative_path_in_root(canon_root, raw_path) {
                    return Some(rel);
                }
            }
        }
        None
    }
}

fn is_rmgr_path(path: &Path) -> bool {
    path.extension()
        .and_then(|ext| ext.to_str())
        .is_some_and(|ext| ext.eq_ignore_ascii_case("rmgr"))
}

/// Strips Windows extended-length verbatim prefixes (`\\?\` and `\\?\UNC\`) produced by
/// `std::fs::canonicalize` so paths match standard drive/UNC roots returned by Tauri APIs.
#[cfg_attr(not(windows), allow(dead_code))]
fn strip_windows_verbatim_str(path: &str) -> String {
    if let Some(rest) = path.strip_prefix(r"\\?\UNC\") {
        format!(r"\\{rest}")
    } else if let Some(rest) = path.strip_prefix(r"\\?\") {
        rest.to_string()
    } else {
        path.to_string()
    }
}

fn canonicalize_normalized(path: &Path) -> std::io::Result<PathBuf> {
    let canonical = std::fs::canonicalize(path)?;
    #[cfg(windows)]
    {
        if let Some(s) = canonical.to_str() {
            return Ok(PathBuf::from(strip_windows_verbatim_str(s)));
        }
    }
    Ok(canonical)
}

fn relative_path_in_root(root: &Path, file: &Path) -> Option<String> {
    if let Ok(rel) = file.strip_prefix(root) {
        let parts: Vec<String> = rel
            .components()
            .map(|c| c.as_os_str().to_string_lossy().into_owned())
            .collect();
        if !parts.is_empty() {
            return Some(parts.join("/"));
        }
        return None;
    }

    // Fallback for Windows drive-letter or path-separator differences.
    #[cfg(windows)]
    {
        let root_str = root.to_str()?;
        let file_str = file.to_str()?;
        let norm_root = root_str
            .replace('\\', "/")
            .trim_end_matches('/')
            .to_string();
        let norm_file = file_str.replace('\\', "/");
        if norm_root.is_empty() {
            return None;
        }
        let prefix = format!("{norm_root}/");
        if norm_file
            .to_ascii_lowercase()
            .starts_with(&prefix.to_ascii_lowercase())
        {
            let rel = &norm_file[prefix.len()..];
            if !rel.is_empty() {
                return Some(rel.to_string());
            }
        }
    }

    None
}

/// Validates that `raw` is a real `.rmgr` file both before and after resolving symlinks.
fn validate_rmgr_path(raw: PathBuf) -> Option<OpenedPath> {
    if !is_rmgr_path(&raw) {
        return None;
    }
    let canonical = canonicalize_normalized(&raw).ok()?;
    if !is_rmgr_path(&canonical) || !canonical.is_file() {
        return None;
    }
    Some(OpenedPath { canonical, raw })
}

fn parse_open_arg(arg: &OsStr, cwd: Option<&Path>) -> Option<OpenedPath> {
    if arg.is_empty() {
        return None;
    }
    let resolved = if let Some(s) = arg.to_str() {
        if s.starts_with("file://") {
            tauri::Url::parse(s).ok()?.to_file_path().ok()?
        } else {
            let p = PathBuf::from(arg);
            if p.is_absolute() {
                p
            } else if let Some(dir) = cwd {
                dir.join(p)
            } else {
                p
            }
        }
    } else {
        let p = PathBuf::from(arg);
        if p.is_absolute() {
            p
        } else if let Some(dir) = cwd {
            dir.join(p)
        } else {
            p
        }
    };
    validate_rmgr_path(resolved)
}

fn extract_rmgr_paths_from_args<I, S>(args: I, cwd: Option<&Path>) -> Vec<OpenedPath>
where
    I: IntoIterator<Item = S>,
    S: AsRef<OsStr>,
{
    args.into_iter()
        .skip(1)
        .filter_map(|arg| parse_open_arg(arg.as_ref(), cwd))
        .collect()
}

#[cfg_attr(
    not(any(target_os = "macos", target_os = "ios", target_os = "android")),
    allow(dead_code)
)]
fn extract_rmgr_paths_from_urls(urls: &[tauri::Url]) -> Vec<OpenedPath> {
    urls.iter()
        .filter(|url| url.scheme() == "file")
        .filter_map(|url| url.to_file_path().ok())
        .filter_map(validate_rmgr_path)
        .collect()
}

fn opened_file_info(path: &Path) -> Option<OpenedFileInfo> {
    let meta = std::fs::metadata(path).ok()?;
    if !meta.is_file() {
        return None;
    }
    let path_str = path.to_str()?.to_string();
    let name = path.file_name()?.to_str()?.to_string();
    let mtime = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    Some(OpenedFileInfo {
        path: path_str,
        name,
        size: meta.len(),
        mtime,
    })
}

fn focus_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn handle_opened_paths(app: &tauri::AppHandle, paths: Vec<OpenedPath>) {
    if paths.is_empty() {
        return;
    }
    if let Some(files) = app.state::<OpenedFiles>().record(paths) {
        if !files.is_empty() {
            let _ = app.emit(OPEN_REPLAY_FILES_EVENT, files);
        }
    }
}

#[tauri::command]
async fn open_library(app: tauri::AppHandle, root: String) -> Result<uuid::Uuid, String> {
    let parent = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("libraries");
    let writes = app.state::<updates::Writes>().inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let _writing = writes.begin();
        rmgr_catalog::open_library(&parent, root)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn trash_recording(
    app: tauri::AppHandle,
    library: uuid::Uuid,
    id: String,
    archive: bool,
) -> Result<bool, String> {
    use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};
    use tauri_plugin_fs::FsExt;
    use tauri_plugin_store::StoreExt;
    let parent = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("libraries");
    let writes = app.state::<updates::Writes>().inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let _writing = writes.begin();
        rmgr_catalog::trash_recording(&parent, library, &id, archive, |root, path| {
            let settings = app.store("settings.json").map_err(|e| e.to_string())?;
            let current = settings.get("libraryRoot");
            if current.as_ref().and_then(|v| v.as_str()) != Some(root)
                || !app.fs_scope().is_allowed(path)
            {
                return Err("Recording is outside the selected library.".into());
            }
            let effect = if archive {
                "Keep the game and saved stats in your library."
            } else {
                "Remove the game from your library."
            };
            let app_name = &app.package_info().name;
            let message = format!(
                "{app_name}: move this replay to the system Trash?\n\n{}\n\n{effect} Playback and reanalysis require the original file.",
                path.display()
            );
            Ok(app.dialog()
                .message(message)
                .title("Move replay to Trash")
                .buttons(MessageDialogButtons::OkCancel)
                .blocking_show())
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn library_request(
    app: tauri::AppHandle,
    library: uuid::Uuid,
    request: rmgr_catalog::Request,
) -> Result<serde_json::Value, String> {
    let parent = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("libraries");
    let writes = app.state::<updates::Writes>().inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let _writing = writes.begin();
        rmgr_catalog::execute(&parent, library, request)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Lets the app read the subfolders of a library folder chosen before the folder picker asked for
/// them. Only a folder the user picked is in scope already, so nothing else can gain access.
fn allow_library_subfolders(scope: &tauri::fs::Scope, root: &Path) {
    if scope.is_allowed(root) {
        let _ = scope.allow_directory(root, true);
    }
}

fn saved_library_root(app: &tauri::AppHandle) -> Option<PathBuf> {
    use tauri_plugin_store::StoreExt;
    let settings = app.store("settings.json").ok()?;
    let root = settings.get("libraryRoot")?;
    root.as_str().map(PathBuf::from)
}

#[tauri::command]
fn take_opened_files(state: tauri::State<'_, OpenedFiles>) -> Vec<OpenedFileInfo> {
    state.take_pending()
}

/// Read-only access to `.rmgr` files explicitly handed to this process by the OS.
/// Kept separate from `tauri-plugin-fs` scope so opening an external replay never
/// persists broad filesystem permissions across restarts.
#[tauri::command]
fn read_opened_file(
    state: tauri::State<'_, OpenedFiles>,
    path: String,
) -> Result<tauri::ipc::Response, String> {
    let bytes = state.read_allowed(Path::new(&path))?;
    Ok(tauri::ipc::Response::new(bytes))
}

/// Returns the forward-slash path of an OS-opened file relative to `root` when it lives
/// inside the library folder (canonicalizing `root` so symlinked roots and mapped drives
/// match), or `None` when the file is outside `root` or not in the allowlist.
#[tauri::command]
fn classify_opened_file(
    state: tauri::State<'_, OpenedFiles>,
    root: String,
    path: String,
) -> Option<String> {
    state.classify_in_root(Path::new(&root), Path::new(&path))
}

// NEVER change the prod `identifier` ("dev.12cb.rmgr-viewer") in tauri.conf.json: the webview's
// IndexedDB/localStorage (the stats cache and prefs) and the library databases are stored under
// it, so changing it orphans that data. The dev edition overrides it (tauri.dev.conf.json) to stay
// independent; build with that override and RMGR_EDITION=dev, which build.rs checks together.
// (tauri.conf.json is plain JSON, so the note lives here.)
fn main() {
    let mut builder = tauri::Builder::default();

    #[cfg(desktop)]
    {
        // Must be registered first so a second instance forwards its arguments and exits
        // before initializing other plugins or opening a duplicate window.
        builder = builder.plugin(
            tauri_plugin_single_instance::Builder::new()
                .dbus_id(DBUS_ID)
                .callback(|app, args, cwd| {
                    let cwd_path = if cwd.is_empty() {
                        None
                    } else {
                        Some(Path::new(&cwd))
                    };
                    let paths = extract_rmgr_paths_from_args(args, cwd_path);
                    handle_opened_paths(app, paths);
                    focus_main_window(app);
                })
                .build(),
        );
    }

    builder
        .manage(OpenedFiles::default())
        .manage(updates::Writes::default())
        .manage(rmgr_batch::Jobs::default())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_persisted_scope::init())
        // Used only from Rust: the webview has no updater permission.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            open_library,
            library_request,
            trash_recording,
            take_opened_files,
            read_opened_file,
            classify_opened_file,
            analysis::analysis_attach,
            analysis::analysis_start,
            analysis::analysis_control,
            updates::updater_state,
            updates::updater_check,
            updates::updater_download,
            updates::updater_cancel,
            updates::updater_confirm_install,
            updates::updater_install,
            updates::updater_defer,
            updates::updater_set_automatic,
            updates::updater_set_playback,
            updates::updater_view_release,
            updates::updater_other_edition
        ])
        .setup(|app| {
            if let Some(root) = saved_library_root(app.handle()) {
                use tauri_plugin_fs::FsExt;
                allow_library_subfolders(&app.fs_scope(), &root);
            }
            app.manage(updates::Updates::new(app.handle()));
            let cwd = std::env::current_dir().ok();
            let paths = extract_rmgr_paths_from_args(std::env::args_os(), cwd.as_deref());
            handle_opened_paths(app.handle(), paths);
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building the RMGR Viewer")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                app.state::<rmgr_batch::Jobs>()
                    .cancel_and_wait_up_to(std::time::Duration::from_secs(2));
            }
            #[cfg(any(target_os = "macos", target_os = "ios", target_os = "android"))]
            if let tauri::RunEvent::Opened { urls } = event {
                let paths = extract_rmgr_paths_from_urls(&urls);
                handle_opened_paths(app, paths);
                focus_main_window(app);
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn temp_dir(label: &str) -> PathBuf {
        let dir =
            std::env::temp_dir().join(format!("rmgr-viewer-test-{label}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn a_saved_library_folder_gains_its_subfolders_and_nothing_else() {
        let dir = canonicalize_normalized(&temp_dir("library-scope")).unwrap();
        let (picked, other) = (dir.join("picked"), dir.join("other"));
        let session = picked.join("2026").join("friends");
        fs::create_dir_all(&session).unwrap();
        fs::create_dir_all(&other).unwrap();
        let replay = session.join("game.rmgr");
        fs::write(&replay, b"1").unwrap();

        let app = tauri::test::mock_app();
        let scope = tauri::fs::Scope::new(&app, &Default::default()).unwrap();
        scope.allow_directory(&picked, false).unwrap();
        assert!(!scope.is_allowed(&replay));

        allow_library_subfolders(&scope, &other);
        assert!(!scope.is_allowed(&other));

        allow_library_subfolders(&scope, &picked);
        assert!(scope.is_allowed(&session));
        assert!(scope.is_allowed(&replay));
        assert!(!scope.is_allowed(&other));

        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn extracts_rmgr_files_from_cli_args_and_file_urls() {
        let dir = temp_dir("cli-args");
        let abs_replay = dir.join("match1.rmgr");
        let upper_replay = dir.join("MATCH2.RMGR");
        let rel_replay = dir.join("rel.rmgr");
        let other = dir.join("notes.txt");
        let subdir = dir.join("fake.rmgr");
        fs::write(&abs_replay, b"abc").unwrap();
        fs::write(&upper_replay, b"defg").unwrap();
        fs::write(&rel_replay, b"hi").unwrap();
        fs::write(&other, b"nope").unwrap();
        fs::create_dir(&subdir).unwrap();

        let file_url = tauri::Url::from_file_path(&upper_replay).unwrap();
        let args = vec![
            "rmgr-viewer".to_string(),
            "--some-flag".to_string(),
            abs_replay.to_string_lossy().into_owned(),
            file_url.to_string(),
            "rel.rmgr".to_string(),
            other.to_string_lossy().into_owned(),
            subdir.to_string_lossy().into_owned(),
            dir.join("missing.rmgr").to_string_lossy().into_owned(),
        ];

        let extracted: Vec<PathBuf> = extract_rmgr_paths_from_args(args, Some(&dir))
            .into_iter()
            .map(|p| p.canonical)
            .collect();
        assert_eq!(
            extracted,
            vec![
                canonicalize_normalized(&abs_replay).unwrap(),
                canonicalize_normalized(&upper_replay).unwrap(),
                canonicalize_normalized(&rel_replay).unwrap(),
            ]
        );
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn extracts_rmgr_files_from_opened_urls() {
        let dir = temp_dir("urls");
        let replay = dir.join("game.rmgr");
        let other = dir.join("readme.md");
        fs::write(&replay, b"12345").unwrap();
        fs::write(&other, b"text").unwrap();

        let urls = vec![
            tauri::Url::parse("https://example.com/game.rmgr").unwrap(),
            tauri::Url::from_file_path(&other).unwrap(),
            tauri::Url::from_file_path(&replay).unwrap(),
        ];

        let extracted: Vec<PathBuf> = extract_rmgr_paths_from_urls(&urls)
            .into_iter()
            .map(|p| p.canonical)
            .collect();
        assert_eq!(extracted, vec![canonicalize_normalized(&replay).unwrap()]);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn queues_before_frontend_ready_and_emits_after() {
        let dir = temp_dir("state");
        let first = dir.join("first.rmgr");
        let second = dir.join("second.rmgr");
        fs::write(&first, b"123").unwrap();
        fs::write(&second, b"4567").unwrap();
        let first_opened = validate_rmgr_path(first.clone()).unwrap();
        let second_opened = validate_rmgr_path(second.clone()).unwrap();

        let state = OpenedFiles::default();
        // Cold start: queued, not emitted. Duplicates in a batch collapse to one.
        assert_eq!(
            state.record(vec![first_opened.clone(), first_opened.clone()]),
            None
        );
        assert!(state.is_allowed(&first_opened.canonical));
        assert!(!state.is_allowed(&second_opened.canonical));

        // Frontend startup drains pending files and flips ready = true.
        let pending = state.take_pending();
        assert_eq!(pending.len(), 1);
        assert_eq!(pending[0].name, "first.rmgr");
        assert_eq!(pending[0].size, 3);
        assert!(state.take_pending().is_empty());

        // Warm open: returned immediately for emission instead of queued.
        let emitted = state
            .record(vec![second_opened.clone()])
            .expect("should emit");
        assert_eq!(emitted.len(), 1);
        assert_eq!(emitted[0].name, "second.rmgr");
        assert_eq!(emitted[0].size, 4);
        assert!(state.is_allowed(&second_opened.canonical));
        assert!(state.take_pending().is_empty());

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn strips_windows_verbatim_prefixes() {
        assert_eq!(
            strip_windows_verbatim_str(r"\\?\C:\Users\me\Replays\a.rmgr"),
            r"C:\Users\me\Replays\a.rmgr"
        );
        assert_eq!(
            strip_windows_verbatim_str(r"\\?\UNC\server\share\a.rmgr"),
            r"\\server\share\a.rmgr"
        );
        assert_eq!(
            strip_windows_verbatim_str("/home/user/Replays/a.rmgr"),
            "/home/user/Replays/a.rmgr"
        );
    }

    #[cfg(unix)]
    #[test]
    fn rejects_symlink_to_non_rmgr_and_rechecks_on_read() {
        use std::os::unix::fs::symlink;

        let dir = temp_dir("symlink-sec");
        let secret = dir.join("id_rsa");
        let real_replay = dir.join("real.rmgr");
        let evil_link = dir.join("evil.rmgr");
        let good_link = dir.join("good.rmgr");
        let unallowed = dir.join("other.rmgr");
        fs::write(&secret, b"PRIVATE KEY").unwrap();
        fs::write(&real_replay, b"RMGRDATA").unwrap();
        fs::write(&unallowed, b"OTHER").unwrap();
        symlink(&secret, &evil_link).unwrap();
        symlink(&real_replay, &good_link).unwrap();

        // Symlink to a non-.rmgr file is rejected from both CLI args and file:// URLs.
        let args = vec![
            "rmgr-viewer".to_string(),
            evil_link.to_string_lossy().into_owned(),
            good_link.to_string_lossy().into_owned(),
        ];
        let from_args = extract_rmgr_paths_from_args(args, None);
        assert_eq!(from_args.len(), 1);
        assert_eq!(
            from_args[0].canonical,
            canonicalize_normalized(&real_replay).unwrap()
        );

        let urls = vec![
            tauri::Url::from_file_path(&evil_link).unwrap(),
            tauri::Url::from_file_path(&good_link).unwrap(),
        ];
        let from_urls = extract_rmgr_paths_from_urls(&urls);
        assert_eq!(from_urls.len(), 1);
        assert_eq!(
            from_urls[0].canonical,
            canonicalize_normalized(&real_replay).unwrap()
        );

        // Allowlist enforcement + TOCTOU check on read_allowed.
        let state = OpenedFiles::default();
        let opened = validate_rmgr_path(real_replay.clone()).unwrap();
        let allowed_path = opened.canonical.clone();
        state.record(vec![opened]);

        assert!(state.read_allowed(&unallowed).is_err());
        assert_eq!(state.read_allowed(&allowed_path).unwrap(), b"RMGRDATA");

        // Swap the allowlisted path with a symlink to a non-.rmgr file -> read must fail.
        fs::remove_file(&real_replay).unwrap();
        symlink(&secret, &real_replay).unwrap();
        assert!(state.read_allowed(&allowed_path).is_err());

        let _ = fs::remove_dir_all(&dir);
    }

    #[cfg(unix)]
    #[test]
    fn classifies_opened_files_across_symlinked_roots_and_subfolders() {
        use std::os::unix::fs::symlink;

        let dir = temp_dir("classify");
        let real_root = dir.join("real_replays");
        let link_root = dir.join("link_replays");
        let external_dir = dir.join("external_tourney");
        let outside_dir = dir.join("downloads");
        fs::create_dir_all(real_root.join("sub")).unwrap();
        fs::create_dir_all(&external_dir).unwrap();
        fs::create_dir_all(&outside_dir).unwrap();
        symlink(&real_root, &link_root).unwrap();
        symlink(&external_dir, real_root.join("tourney")).unwrap();

        let in_root_file = real_root.join("sub").join("game.rmgr");
        let in_sub_symlink_via_root = real_root.join("tourney").join("gf.rmgr");
        let outside_file = outside_dir.join("friend.rmgr");
        let unallowed_file = real_root.join("unopened.rmgr");
        fs::write(&in_root_file, b"1").unwrap();
        fs::write(&in_sub_symlink_via_root, b"2").unwrap();
        fs::write(&outside_file, b"3").unwrap();
        fs::write(&unallowed_file, b"4").unwrap();

        let o1 = validate_rmgr_path(in_root_file).unwrap();
        let o2 = validate_rmgr_path(in_sub_symlink_via_root).unwrap();
        let o3 = validate_rmgr_path(outside_file).unwrap();

        let state = OpenedFiles::default();
        state.record(vec![o1.clone(), o2.clone(), o3.clone()]);

        // Non-canonical (symlinked) library root still classifies canonical file inside it.
        assert_eq!(
            state.classify_in_root(&link_root, &o1.canonical),
            Some("sub/game.rmgr".to_string())
        );
        // Symlinked subfolder inside the library root classifies via its pre-canonical path.
        assert_eq!(
            state.classify_in_root(&real_root, &o2.canonical),
            Some("tourney/gf.rmgr".to_string())
        );
        // External file returns None.
        assert_eq!(state.classify_in_root(&link_root, &o3.canonical), None);
        // Unallowlisted file returns None (no filesystem oracle).
        assert_eq!(state.classify_in_root(&real_root, &unallowed_file), None);

        let _ = fs::remove_dir_all(&dir);
    }
}
