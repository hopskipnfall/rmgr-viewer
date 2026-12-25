//! In-app updates. The webview asks for actions and shows the state. It never supplies a URL,
//! key, version or path: feeds are compiled in, the key comes from the compiled Tauri config and
//! release links are built from a validated version. The rules live in `rmgr-updater-core`.

use std::{
    path::PathBuf,
    sync::{Arc, Mutex, MutexGuard, RwLock, RwLockReadGuard, RwLockWriteGuard},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use rmgr_updater_core::{
    appimage_writable, check, delivery, is_newer, read_manifest, release_url, Backend, Delivery,
    Edition, Finding, NetError, Os, Package, PluginCheck, Prefs, Refused, Session, Snapshot,
    Target, Version, REPOSITORY_URL,
};
use tauri::{utils::config::BundleType, AppHandle, Emitter, Manager, State};
use tauri_plugin_updater::{Update, UpdaterExt};

const STATE_EVENT: &str = "updater-state";
const PREFS_FILE: &str = "updater.json";
const CHECK_TIMEOUT: Duration = Duration::from_secs(20);
const DOWNLOAD_TIMEOUT: Duration = Duration::from_secs(30 * 60);
const MAX_MANIFEST: usize = 1024 * 1024;

/// Library writes hold this shared. An install holds it exclusively, so it starts only after the
/// writes in flight have finished and nothing new is written while it runs.
#[derive(Clone, Default)]
pub struct Writes(Arc<RwLock<()>>);

impl Writes {
    pub fn begin(&self) -> RwLockReadGuard<'_, ()> {
        self.0.read().unwrap_or_else(|e| e.into_inner())
    }
    fn block(&self) -> RwLockWriteGuard<'_, ()> {
        self.0.write().unwrap_or_else(|e| e.into_inner())
    }
}

struct Inner {
    session: Session,
    /// The plugin's handle for the offer with this id.
    update: Option<(u64, Update)>,
    /// That update's verified package.
    package: Option<(u64, Update, Vec<u8>)>,
    download: Option<tauri::async_runtime::JoinHandle<()>>,
    playing: bool,
}

pub struct Updates {
    inner: Mutex<Inner>,
    edition: Edition,
    current: String,
    package: Package,
    delivery: Delivery,
    enabled: bool,
    prefs_path: Option<PathBuf>,
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[cfg_attr(not(target_os = "linux"), allow(unused_variables))]
fn installed_package(app: &AppHandle) -> (Package, bool) {
    // Tauri only has this field on Linux.
    #[cfg(target_os = "linux")]
    let appimage = app.env().appimage.map(PathBuf::from);
    #[cfg(not(target_os = "linux"))]
    let appimage: Option<PathBuf> = None;
    let package = match tauri::utils::platform::bundle_type() {
        Some(BundleType::Nsis) => Package::Nsis,
        Some(BundleType::AppImage) if appimage.is_some() => Package::AppImage,
        Some(BundleType::Deb) => Package::Deb,
        Some(BundleType::Rpm) => Package::Rpm,
        _ => Package::Other,
    };
    let writable = package == Package::AppImage && appimage.is_some_and(|p| appimage_writable(&p));
    (package, writable)
}

/// Off for local debug builds (set RMGR_UPDATER_LIVE=1 to try it) and while the edition's
/// public key has not been committed yet.
fn live_checks(app: &AppHandle) -> bool {
    let wanted =
        !cfg!(debug_assertions) || std::env::var("RMGR_UPDATER_LIVE").is_ok_and(|v| v == "1");
    let key = app
        .config()
        .plugins
        .0
        .get("updater")
        .and_then(|config| config.get("pubkey"))
        .and_then(|key| key.as_str());
    wanted && key.is_some_and(|key| !key.is_empty() && !key.starts_with("REPLACE_WITH_"))
}

impl Updates {
    pub fn new(app: &AppHandle) -> Self {
        let edition = Edition::from_name(env!("RMGR_EDITION"));
        let current = app.package_info().version.to_string();
        let os = if cfg!(windows) {
            Os::Windows
        } else if cfg!(target_os = "macos") {
            Os::Mac
        } else {
            Os::Linux
        };
        let (package, writable) = installed_package(app);
        let delivery = delivery(os, package, writable);
        let enabled = live_checks(app);
        let prefs_path = app
            .path()
            .app_data_dir()
            .ok()
            .map(|dir| dir.join(PREFS_FILE));
        let prefs: Prefs = prefs_path
            .as_ref()
            .and_then(|path| std::fs::read(path).ok())
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default();
        Updates {
            inner: Mutex::new(Inner {
                session: Session::new(edition, &current, delivery, enabled, prefs),
                update: None,
                package: None,
                download: None,
                playing: false,
            }),
            edition,
            current,
            package,
            delivery,
            enabled,
            prefs_path,
        }
    }

    fn lock(&self) -> MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn target(&self) -> Target {
        Target {
            edition: self.edition,
            current: self.current.clone(),
            package: self.package,
            delivery: self.delivery,
        }
    }

    fn save(&self, inner: &Inner) -> Result<(), String> {
        let path = self.prefs_path.as_ref().ok_or("No app data directory")?;
        let write = || -> std::io::Result<()> {
            if let Some(dir) = path.parent() {
                std::fs::create_dir_all(dir)?;
            }
            let temp = path.with_extension("tmp");
            std::fs::write(&temp, serde_json::to_vec(inner.session.prefs())?)?;
            std::fs::rename(temp, path)
        };
        write().map_err(|e| format!("Could not save update preferences: {e}"))
    }

    /// Tells the webview and returns what it was told.
    fn publish(&self, app: &AppHandle, inner: &Inner) -> Snapshot {
        let snapshot = inner.session.snapshot(now());
        let _ = app.emit(STATE_EVENT, &snapshot);
        snapshot
    }

    /// Applies a check's answer, keeping the handle and any download that still match the offer.
    fn apply(&self, inner: &mut Inner, finding: Finding, update: Option<Update>, manual: bool) {
        inner.session.finish_check(finding, manual, now());
        let id = inner.session.snapshot(now()).offer.map(|offer| offer.id);
        inner.update = inner.update.take().filter(|(of, _)| Some(*of) == id);
        inner.package = inner.package.take().filter(|(of, ..)| Some(*of) == id);
        if let (Some(id), Some(update), None) = (id, update, &inner.package) {
            inner.update = Some((id, update));
        }
    }

    fn stop_download(inner: &mut Inner) {
        if let Some(task) = inner.download.take() {
            // Drops the request, which closes the connection.
            task.abort();
        }
    }
}

fn client() -> Result<reqwest::Client, reqwest::Error> {
    // Fails only when the plugin has already installed it.
    // The same provider the plugin installs for itself.
    #[allow(deprecated)]
    let provider = rustls::crypto::ring::default_provider();
    let _ = provider.install_default();
    reqwest::Client::builder()
        .user_agent("rmgr-viewer-updater")
        .https_only(true)
        .timeout(CHECK_TIMEOUT)
        .build()
}

fn net_error(error: &reqwest::Error) -> NetError {
    if error.is_connect() || error.is_timeout() {
        NetError::Offline
    } else {
        NetError::Other
    }
}

struct Net {
    app: AppHandle,
    edition: Edition,
    current: String,
}

impl Backend for Net {
    type Update = Update;

    async fn fetch(&self, url: &str) -> Result<(u16, String), NetError> {
        let request = client().map_err(|e| net_error(&e))?.get(url);
        let mut response = request.send().await.map_err(|e| net_error(&e))?;
        let status = response.status().as_u16();
        let mut body = Vec::new();
        while let Some(chunk) = response.chunk().await.map_err(|e| net_error(&e))? {
            if body.len() + chunk.len() > MAX_MANIFEST {
                return Err(NetError::Other);
            }
            body.extend_from_slice(&chunk);
        }
        Ok((status, String::from_utf8_lossy(&body).into_owned()))
    }

    async fn plugin_check(&self) -> PluginCheck<Update> {
        let announced = Arc::new(Mutex::new(None));
        let seen = announced.clone();
        let (edition, current) = (self.edition, self.current.clone());
        let updater = self
            .edition
            .feed_url()
            .parse()
            .ok()
            .and_then(|url| self.app.updater_builder().endpoints(vec![url]).ok())
            .map(|builder| {
                builder
                    .timeout(CHECK_TIMEOUT)
                    .version_comparator(move |_, release| {
                        let version = release.version.to_string();
                        let newer = is_newer(&version, edition, &current);
                        *seen.lock().unwrap_or_else(|e| e.into_inner()) = Some(version);
                        newer
                    })
                    .build()
            });
        let Some(Ok(updater)) = updater else {
            return PluginCheck::Failed;
        };
        match updater.check().await {
            Ok(Some(mut update)) => {
                update.timeout = Some(DOWNLOAD_TIMEOUT);
                PluginCheck::Release {
                    version: update.version.clone(),
                    notes: update.body.clone().unwrap_or_default(),
                    url: update.download_url.to_string(),
                    update,
                }
            }
            Ok(None) => match announced.lock().unwrap_or_else(|e| e.into_inner()).take() {
                Some(version) => PluginCheck::Skipped(version),
                None => PluginCheck::Failed,
            },
            Err(tauri_plugin_updater::Error::ReleaseNotFound) => PluginCheck::NoManifest,
            Err(tauri_plugin_updater::Error::Reqwest(e)) if net_error(&e) == NetError::Offline => {
                PluginCheck::Offline
            }
            Err(e) => {
                eprintln!("Update check failed: {e}");
                PluginCheck::Failed
            }
        }
    }
}

fn net(app: &AppHandle, updates: &Updates) -> Net {
    Net {
        app: app.clone(),
        edition: updates.edition,
        current: updates.current.clone(),
    }
}

#[tauri::command]
pub fn updater_state(updates: State<'_, Updates>) -> Snapshot {
    updates.lock().session.snapshot(now())
}

#[tauri::command]
pub async fn updater_check(app: AppHandle, manual: bool) -> Result<Snapshot, Refused> {
    let updates = app.state::<Updates>();
    {
        let mut inner = updates.lock();
        inner.session.begin_check(manual, now())?;
        // An unrecorded automatic attempt could repeat on every launch, so it is not made.
        if let Err(error) = updates.save(&inner) {
            eprintln!("{error}");
            if !manual {
                inner.session.finish_check(Finding::Failed, false, now());
                return Ok(updates.publish(&app, &inner));
            }
        }
        updates.publish(&app, &inner);
    }
    let backend = net(&app, &updates);
    let (finding, update) = check(&backend, &updates.target()).await.split();
    let mut inner = updates.lock();
    updates.apply(&mut inner, finding, update, manual);
    if let Err(error) = updates.save(&inner) {
        eprintln!("{error}");
    }
    Ok(updates.publish(&app, &inner))
}

/// Starts the download and returns at once. Progress and the result arrive as state events.
#[tauri::command]
pub async fn updater_download(app: AppHandle, offer: u64) -> Result<Snapshot, Refused> {
    let updates = app.state::<Updates>();
    let mut inner = updates.lock();
    let token = inner.session.begin_download(offer)?;
    inner.package = None;
    let known = inner
        .update
        .as_ref()
        .filter(|(of, _)| *of == offer)
        .map(|(_, update)| update.clone());
    // Spawned under the lock so a cancellation can never miss the task.
    let task = tauri::async_runtime::spawn(download(app.clone(), offer, token, known));
    inner.download = Some(task);
    Ok(updates.publish(&app, &inner))
}

async fn download(app: AppHandle, offer: u64, token: u64, known: Option<Update>) {
    let updates = app.state::<Updates>();
    let update = match known {
        Some(update) => update,
        // The offer was remembered from before a restart, so ask the feed again.
        None => {
            let backend = net(&app, &updates);
            let (finding, update) = check(&backend, &updates.target()).await.split();
            let mut inner = updates.lock();
            let offered = inner.session.snapshot(now()).offer.map(|o| o.version);
            let same = matches!(&finding, Finding::Available { version, .. }
                if Some(version.to_string()) == offered);
            match update {
                Some(update) if same => update,
                update => {
                    inner.session.finish_download(token, false);
                    // Show what the feed says now. A different version needs a new approval.
                    if matches!(finding, Finding::Available { .. } | Finding::UpToDate)
                        && !same
                        && inner.session.begin_check(true, now()).is_ok()
                    {
                        updates.apply(&mut inner, finding, update, true);
                        let _ = updates.save(&inner);
                    }
                    updates.publish(&app, &inner);
                    return;
                }
            }
        }
    };
    let mut received = 0u64;
    let mut shown = 0u64;
    let result = update
        .download(
            |chunk, total| {
                received += chunk as u64;
                // About one event per percent.
                if received - shown >= total.map_or(1 << 20, |t| (t / 100).max(1)) {
                    shown = received;
                    let mut inner = updates.lock();
                    inner.session.progress(token, received, total);
                    updates.publish(&app, &inner);
                }
            },
            || {},
        )
        .await;
    let mut inner = updates.lock();
    if let Err(error) = &result {
        eprintln!("Update download failed: {error}");
    }
    // `download` verifies the signature before returning the bytes.
    if inner.session.finish_download(token, result.is_ok()) {
        if let Ok(bytes) = result {
            inner.package = Some((offer, update, bytes));
        }
    }
    updates.publish(&app, &inner);
}

#[tauri::command]
pub fn updater_cancel(app: AppHandle, updates: State<'_, Updates>) -> Snapshot {
    let mut inner = updates.lock();
    if inner.session.cancel() {
        Updates::stop_download(&mut inner);
    }
    updates.publish(&app, &inner)
}

/// Playback wins: a running download is dropped at once.
#[tauri::command]
pub fn updater_set_playback(app: AppHandle, updates: State<'_, Updates>, active: bool) {
    let mut inner = updates.lock();
    inner.playing = active;
    if inner.session.set_playback(active) {
        Updates::stop_download(&mut inner);
        updates.publish(&app, &inner);
    }
}

/// The user's approval, asked natively so the webview cannot give it by itself.
#[tauri::command]
pub async fn updater_confirm_install(
    app: AppHandle,
    offer: u64,
    japanese: bool,
) -> Result<bool, Refused> {
    use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};
    let updates = app.state::<Updates>();
    let version = {
        let inner = updates.lock();
        let snapshot = inner.session.snapshot(now());
        let shown = snapshot.offer.filter(|o| o.id == offer);
        if !snapshot.ready {
            return Err(Refused::NotReady);
        }
        shown.ok_or(Refused::Stale)?.version
    };
    let name = app.package_info().name.clone();
    let (title, message, yes, no) = if japanese {
        (
            "アップデートのインストール",
            format!("{name} {version} をインストールして再起動しますか？"),
            "インストールして再起動",
            "キャンセル",
        )
    } else {
        (
            "Install update",
            format!("Install {name} {version} and restart?"),
            "Install and restart",
            "Cancel",
        )
    };
    let dialog = app
        .dialog()
        .message(message)
        .title(title)
        .buttons(MessageDialogButtons::OkCancelCustom(yes.into(), no.into()));
    let approved = tauri::async_runtime::spawn_blocking(move || dialog.blocking_show())
        .await
        .unwrap_or(false);
    if approved {
        updates.lock().session.approve(offer)?;
    }
    Ok(approved)
}

/// Installs the approved, verified package and restarts. The webview saves everything first. On
/// Windows the process exits inside `install`.
#[tauri::command]
pub async fn updater_install(app: AppHandle, offer: u64) -> Result<(), String> {
    let updates = app.state::<Updates>();
    let (update, bytes) = {
        let mut inner = updates.lock();
        inner
            .session
            .begin_install(offer)
            .map_err(|refused| format!("{refused:?}"))?;
        updates.publish(&app, &inner);
        match inner.package.take() {
            Some((of, update, bytes)) if of == offer => (update, bytes),
            _ => {
                inner.session.install_failed();
                updates.publish(&app, &inner);
                return Err("The downloaded update is gone".into());
            }
        }
    };
    let handle = app.clone();
    let writes = app.state::<Writes>().inner().clone();
    let (result, update, bytes) = tauri::async_runtime::spawn_blocking(move || {
        use tauri_plugin_store::StoreExt;
        let _exclusive = writes.block();
        let updates = handle.state::<Updates>();
        let result = (|| {
            if let Some(store) = handle.get_store("settings.json") {
                store.save().map_err(|e| e.to_string())?;
            }
            {
                let inner = updates.lock();
                updates.save(&inner)?;
                if inner.playing {
                    return Err("Playback started".to_string());
                }
            }
            update.install(&bytes).map_err(|e| e.to_string())
        })();
        (result, update, bytes)
    })
    .await
    .map_err(|e| e.to_string())?;
    match result {
        Ok(()) => {
            app.request_restart();
            Ok(())
        }
        Err(error) => {
            eprintln!("Update install failed: {error}");
            // The plugin hides the window before starting a Windows installer.
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
            }
            let mut inner = updates.lock();
            inner.package = Some((offer, update, bytes));
            inner.session.install_failed();
            updates.publish(&app, &inner);
            Err(error)
        }
    }
}

#[tauri::command]
pub fn updater_defer(app: AppHandle, updates: State<'_, Updates>) -> Snapshot {
    let mut inner = updates.lock();
    inner.session.defer(now());
    if let Err(error) = updates.save(&inner) {
        eprintln!("{error}");
    }
    updates.publish(&app, &inner)
}

#[tauri::command]
pub fn updater_set_automatic(
    app: AppHandle,
    updates: State<'_, Updates>,
    enabled: bool,
) -> Result<Snapshot, String> {
    let mut inner = updates.lock();
    inner.session.set_automatic(enabled);
    let saved = updates.save(&inner);
    let snapshot = updates.publish(&app, &inner);
    saved.map(|()| snapshot)
}

fn open_page(url: &str) -> Result<(), String> {
    open::that_detached(url).map_err(|e| e.to_string())
}

/// The offered version's release, or the list of releases when there is no offer.
#[tauri::command]
pub fn updater_view_release(updates: State<'_, Updates>) -> Result<(), String> {
    let offered = updates.lock().session.snapshot(now()).offer;
    let url = offered
        .and_then(|offer| Version::parse(&offer.version))
        .map_or_else(
            || format!("{REPOSITORY_URL}/releases"),
            |version| release_url(&version),
        );
    open_page(&url)
}

/// Opens the other edition's newest release. Returns false when it has none yet.
#[tauri::command]
pub async fn updater_other_edition(app: AppHandle) -> Result<bool, String> {
    let updates = app.state::<Updates>();
    if !updates.enabled {
        return open_page(&format!("{REPOSITORY_URL}/releases")).map(|()| true);
    }
    let other = updates.edition.other();
    let failed = || "Couldn't check for the other edition".to_string();
    match net(&app, &updates).fetch(&other.feed_url()).await {
        Ok((404, _)) => Ok(false),
        Ok((200, body)) => {
            let release = read_manifest(&body, other).ok_or_else(failed)?;
            open_page(&release_url(&release.version)).map(|()| true)
        }
        _ => Err(failed()),
    }
}
