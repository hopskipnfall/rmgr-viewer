// Prevents an extra console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{
    collections::HashSet,
    path::{Path, PathBuf},
    sync::Mutex,
    time::UNIX_EPOCH,
};

use tauri::{Emitter, Manager};

const OPEN_REPLAY_FILES_EVENT: &str = "open-replay-files";

#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct OpenedFileInfo {
    path: String,
    name: String,
    size: u64,
    mtime: u64,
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
}

impl OpenedFiles {
    /// Records OS-opened `.rmgr` files. Before the frontend drains pending files on startup,
    /// they are queued and `None` is returned; once the frontend is listening, `Some(files)`
    /// is returned so the caller can emit them immediately without duplicating delivery.
    fn record(&self, paths: Vec<PathBuf>) -> Option<Vec<OpenedFileInfo>> {
        let mut seen = HashSet::new();
        let mut infos = Vec::new();
        let mut valid_paths = Vec::new();
        for path in paths {
            if !seen.insert(path.clone()) {
                continue;
            }
            if let Some(info) = opened_file_info(&path) {
                valid_paths.push(path);
                infos.push(info);
            }
        }
        if infos.is_empty() {
            return None;
        }

        let mut inner = self.inner.lock().unwrap();
        for path in valid_paths {
            inner.allowed.insert(path);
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

fn normalize_path(path: PathBuf) -> PathBuf {
    let canonical = std::fs::canonicalize(&path).unwrap_or(path);
    #[cfg(windows)]
    {
        if let Some(s) = canonical.to_str() {
            return PathBuf::from(strip_windows_verbatim_str(s));
        }
    }
    canonical
}

fn parse_open_arg(arg: &str, cwd: Option<&Path>) -> Option<PathBuf> {
    if arg.is_empty() {
        return None;
    }
    let resolved = if arg.starts_with("file://") {
        tauri::Url::parse(arg).ok()?.to_file_path().ok()?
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
    if !is_rmgr_path(&resolved) || !resolved.is_file() {
        return None;
    }
    Some(normalize_path(resolved))
}

fn extract_rmgr_paths_from_args<I, S>(args: I, cwd: Option<&Path>) -> Vec<PathBuf>
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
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
fn extract_rmgr_paths_from_urls(urls: &[tauri::Url]) -> Vec<PathBuf> {
    urls.iter()
        .filter(|url| url.scheme() == "file")
        .filter_map(|url| url.to_file_path().ok())
        .filter(|path| is_rmgr_path(path) && path.is_file())
        .map(normalize_path)
        .collect()
}

fn opened_file_info(path: &Path) -> Option<OpenedFileInfo> {
    let meta = std::fs::metadata(path).ok()?;
    if !meta.is_file() {
        return None;
    }
    let name = path.file_name()?.to_string_lossy().into_owned();
    let mtime = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    Some(OpenedFileInfo {
        path: path.to_string_lossy().into_owned(),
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

fn handle_opened_paths(app: &tauri::AppHandle, paths: Vec<PathBuf>) {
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
    let target = PathBuf::from(&path);
    if !state.is_allowed(&target) {
        return Err("File was not opened by the OS".to_string());
    }
    let bytes = std::fs::read(&target).map_err(|e| e.to_string())?;
    Ok(tauri::ipc::Response::new(bytes))
}

// NEVER change `identifier` ("dev.12cb.rmgr-viewer") in tauri.conf.json: the webview's
// IndexedDB/localStorage (the stats cache and prefs) are stored under it, so changing it orphans
// that data. Likewise keep `bundle.windows.wix.upgradeCode` fixed so MSI in-place upgrades keep
// working even if `productName` changes. (tauri.conf.json is plain JSON, so the note lives here.)
fn main() {
    let mut builder = tauri::Builder::default();

    #[cfg(desktop)]
    {
        // Must be registered first so a second instance forwards its arguments and exits
        // before initializing other plugins or opening a duplicate window.
        // Custom D-Bus ID avoids the leading digit in "dev.12cb.rmgr-viewer" ("12cb"),
        // which D-Bus rejects as a bus name segment on Linux.
        builder = builder.plugin(
            tauri_plugin_single_instance::Builder::new()
                .dbus_id("dev._12cb.rmgr_viewer")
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
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_persisted_scope::init())
        .invoke_handler(tauri::generate_handler![
            take_opened_files,
            read_opened_file
        ])
        .setup(|app| {
            let cwd = std::env::current_dir().ok();
            let args: Vec<String> = std::env::args_os()
                .map(|a| a.to_string_lossy().into_owned())
                .collect();
            let paths = extract_rmgr_paths_from_args(args, cwd.as_deref());
            handle_opened_paths(app.handle(), paths);
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building the RMGR Viewer")
        .run(|app, event| {
            #[cfg(any(target_os = "macos", target_os = "ios", target_os = "android"))]
            if let tauri::RunEvent::Opened { urls } = event {
                let paths = extract_rmgr_paths_from_urls(&urls);
                handle_opened_paths(app, paths);
                focus_main_window(app);
            }
            #[cfg(not(any(target_os = "macos", target_os = "ios", target_os = "android")))]
            let _ = (app, event);
        });
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn temp_dir(label: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "rmgr-viewer-test-{label}-{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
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

        let extracted = extract_rmgr_paths_from_args(args, Some(&dir));
        assert_eq!(
            extracted,
            vec![
                normalize_path(abs_replay),
                normalize_path(upper_replay),
                normalize_path(rel_replay),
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

        let extracted = extract_rmgr_paths_from_urls(&urls);
        assert_eq!(extracted, vec![normalize_path(replay)]);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn queues_before_frontend_ready_and_emits_after() {
        let dir = temp_dir("state");
        let first = dir.join("first.rmgr");
        let second = dir.join("second.rmgr");
        fs::write(&first, b"123").unwrap();
        fs::write(&second, b"4567").unwrap();

        let state = OpenedFiles::default();
        // Cold start: queued, not emitted. Duplicates in a batch collapse to one.
        assert_eq!(state.record(vec![first.clone(), first.clone()]), None);
        assert!(state.is_allowed(&first));
        assert!(!state.is_allowed(&second));

        // Frontend startup drains pending files and flips ready = true.
        let pending = state.take_pending();
        assert_eq!(pending.len(), 1);
        assert_eq!(pending[0].name, "first.rmgr");
        assert_eq!(pending[0].size, 3);
        assert!(state.take_pending().is_empty());

        // Warm open: returned immediately for emission instead of queued.
        let emitted = state.record(vec![second.clone()]).expect("should emit");
        assert_eq!(emitted.len(), 1);
        assert_eq!(emitted[0].name, "second.rmgr");
        assert_eq!(emitted[0].size, 4);
        assert!(state.is_allowed(&second));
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
}
