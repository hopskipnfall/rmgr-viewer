//! The webview's side of `rmgr-batch`. It names a library and recordings, never paths, hashes or
//! versions.

use std::{
    path::{Path, PathBuf},
    sync::RwLockReadGuard,
};

use rmgr_batch::{Event, Host, Jobs, State as Wanted, ANALYSIS_VERSION};
use tauri::{ipc::Channel, AppHandle, Manager, State};
use tauri_plugin_fs::FsExt;
use tauri_plugin_store::StoreExt;

use crate::updates::Writes;

struct AppHost {
    app: AppHandle,
    data: PathBuf,
    writes: Writes,
    events: Channel<Event>,
}

impl Host for AppHost {
    fn data_dir(&self) -> &Path {
        &self.data
    }
    fn is_selected(&self, root: &str) -> bool {
        let Ok(settings) = self.app.store("settings.json") else {
            return false;
        };
        let current = settings.get("libraryRoot");
        current.as_ref().and_then(|v| v.as_str()) == Some(root)
    }
    fn is_allowed(&self, path: &Path) -> bool {
        self.app.fs_scope().is_allowed(path)
    }
    fn writing(&self) -> RwLockReadGuard<'_, ()> {
        self.writes.begin()
    }
    fn emit(&self, event: Event) {
        // Nobody is listening after a reload; the next page cancels the job.
        let _ = self.events.send(event);
    }
}

/// Cancels whatever an earlier page left running and says which analyzer this is.
#[tauri::command]
pub async fn analysis_attach(jobs: State<'_, Jobs>) -> Result<i64, String> {
    let jobs = jobs.inner().clone();
    tauri::async_runtime::spawn_blocking(move || jobs.cancel_and_wait())
        .await
        .map_err(|e| e.to_string())?;
    Ok(ANALYSIS_VERSION)
}

#[tauri::command]
pub fn analysis_start(
    app: AppHandle,
    jobs: State<'_, Jobs>,
    library: uuid::Uuid,
    ids: Vec<String>,
    state: Wanted,
    on_event: Channel<Event>,
) -> Result<u64, String> {
    let data = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("libraries");
    let host = AppHost {
        writes: app.state::<Writes>().inner().clone(),
        app,
        data,
        events: on_event,
    };
    jobs.start(host, library, ids, state)
}

/// Not async, so that controls are applied in the order the webview sent them.
#[tauri::command]
pub fn analysis_control(jobs: State<'_, Jobs>, job: u64, seq: u64, state: Wanted) {
    jobs.control(job, seq, state);
}
