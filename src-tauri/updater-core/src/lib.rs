//! The updater's rules, free of Tauri so they can be tested on any machine: which versions and
//! download links are acceptable, which installations may update themselves, how a check's answer
//! is read, and what may happen next (`session`).
mod session;
pub use session::*;

use serde::Deserialize;
use std::collections::HashMap;
use std::fmt;
use std::future::Future;
use std::path::Path;

pub const REPOSITORY_URL: &str = "https://github.com/hopskipnfall/rmgr-viewer";

#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Edition {
    Prod,
    Dev,
}

impl Edition {
    pub fn from_name(name: &str) -> Self {
        if name == "dev" {
            Edition::Dev
        } else {
            Edition::Prod
        }
    }

    /// The one manifest this edition reads.
    pub fn feed_url(self) -> String {
        match self {
            Edition::Prod => format!("{REPOSITORY_URL}/releases/latest/download/latest.json"),
            Edition::Dev => format!("{REPOSITORY_URL}/releases/download/dev-feed/latest.json"),
        }
    }

    pub fn other(self) -> Self {
        match self {
            Edition::Prod => Edition::Dev,
            Edition::Dev => Edition::Prod,
        }
    }
}

/// `X.Y.Z` (prod) or `X.Y.Z-dev.N` (dev), the only two forms that are released.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Version {
    core: [u64; 3],
    dev: Option<u64>,
}

impl Version {
    pub fn parse(text: &str) -> Option<Self> {
        fn number(part: &str) -> Option<u64> {
            let plain = !part.is_empty()
                && part.bytes().all(|b| b.is_ascii_digit())
                && (part == "0" || !part.starts_with('0'));
            plain.then(|| part.parse().ok()).flatten()
        }
        let (core, dev) = match text.split_once("-dev.") {
            Some((core, dev)) => (core, Some(number(dev)?)),
            None => (text, None),
        };
        let mut parts = core.split('.');
        let core = [
            number(parts.next()?)?,
            number(parts.next()?)?,
            number(parts.next()?)?,
        ];
        parts.next().is_none().then_some(Version { core, dev })
    }

    pub fn edition(&self) -> Edition {
        if self.dev.is_some() {
            Edition::Dev
        } else {
            Edition::Prod
        }
    }
}

impl Ord for Version {
    fn cmp(&self, other: &Self) -> std::cmp::Ordering {
        // A stable release sorts after its own prereleases.
        self.core.cmp(&other.core).then_with(|| {
            self.dev
                .unwrap_or(u64::MAX)
                .cmp(&other.dev.unwrap_or(u64::MAX))
        })
    }
}

impl PartialOrd for Version {
    fn partial_cmp(&self, other: &Self) -> Option<std::cmp::Ordering> {
        Some(self.cmp(other))
    }
}

impl fmt::Display for Version {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let [major, minor, patch] = self.core;
        write!(f, "{major}.{minor}.{patch}")?;
        match self.dev {
            Some(dev) => write!(f, "-dev.{dev}"),
            None => Ok(()),
        }
    }
}

/// Whether `offered` is a strictly newer release of this edition than `current`.
pub fn is_newer(offered: &str, edition: Edition, current: &str) -> bool {
    match (Version::parse(offered), Version::parse(current)) {
        (Some(offered), Some(current)) => offered.edition() == edition && offered > current,
        _ => false,
    }
}

pub fn release_url(version: &Version) -> String {
    format!("{REPOSITORY_URL}/releases/tag/v{version}")
}

/// A file attached to exactly this version's release.
fn artifact_url_ok(url: &str, version: &Version, suffix: &str) -> bool {
    let base = format!("{REPOSITORY_URL}/releases/download/v{version}/");
    url.strip_prefix(&base).is_some_and(|file| {
        !file.is_empty()
            && file.ends_with(suffix)
            && file
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'.' | b'-'))
    })
}

pub struct Release {
    pub version: Version,
    pub notes: String,
}

/// Reads a feed manifest for this edition. No platform entry is required, but any that is
/// present must point into the announced version's own release.
pub fn read_manifest(text: &str, edition: Edition) -> Option<Release> {
    #[derive(Deserialize)]
    struct Platform {
        url: String,
    }
    #[derive(Deserialize)]
    struct Manifest {
        version: String,
        #[serde(default)]
        notes: String,
        #[serde(default)]
        platforms: HashMap<String, Platform>,
    }
    let manifest: Manifest = serde_json::from_str(text).ok()?;
    let version = Version::parse(&manifest.version).filter(|v| v.edition() == edition)?;
    manifest
        .platforms
        .values()
        .all(|p| artifact_url_ok(&p.url, &version, ""))
        .then_some(Release {
            version,
            notes: manifest.notes,
        })
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Os {
    Windows,
    Linux,
    Mac,
}

/// The installer this copy of the app came from.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Package {
    Nsis,
    AppImage,
    Deb,
    Rpm,
    Other,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Delivery {
    /// The updater plugin checks, downloads and installs.
    InApp,
    /// Only a link to the release page.
    Manual,
}

pub fn delivery(os: Os, package: Package, appimage_writable: bool) -> Delivery {
    match (os, package) {
        (Os::Windows, Package::Nsis) => Delivery::InApp,
        (Os::Linux, Package::AppImage) if appimage_writable => Delivery::InApp,
        _ => Delivery::Manual,
    }
}

/// Replacing an AppImage renames it and writes a new file beside it, so both the file and its
/// folder have to be writable. Opening the running file for writing would fail either way.
pub fn appimage_writable(path: &Path) -> bool {
    let Some(parent) = path.parent() else {
        return false;
    };
    if std::fs::metadata(path).map_or(true, |m| m.permissions().readonly()) {
        return false;
    }
    let probe = parent.join(format!(".rmgr-update-probe-{}", std::process::id()));
    let writable = std::fs::File::create_new(&probe).is_ok();
    if writable {
        let _ = std::fs::remove_file(probe);
    }
    writable
}

pub struct Target {
    pub edition: Edition,
    pub current: String,
    pub package: Package,
    pub delivery: Delivery,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum NetError {
    Offline,
    Other,
}

/// What the updater plugin's check said.
pub enum PluginCheck<U> {
    Release {
        version: String,
        notes: String,
        url: String,
        update: U,
    },
    /// The announced version was not accepted as newer.
    Skipped(String),
    /// No manifest was read. The plugin does not say why.
    NoManifest,
    Offline,
    Failed,
}

/// The network, as the check sees it.
pub trait Backend {
    type Update;
    /// Plain HTTPS GET, returning the status and body.
    fn fetch(&self, url: &str) -> impl Future<Output = Result<(u16, String), NetError>>;
    /// Only ever called for `Delivery::InApp`.
    fn plugin_check(&self) -> impl Future<Output = PluginCheck<Self::Update>>;
}

pub enum Outcome<U> {
    UpToDate,
    Available {
        version: Version,
        notes: String,
        /// The plugin's handle for downloading and installing. None for manual packages.
        update: Option<U>,
    },
    /// The manifest answered 404.
    NotFound,
    Offline,
    Failed,
}

pub async fn check<B: Backend>(backend: &B, target: &Target) -> Outcome<B::Update> {
    let url = target.edition.feed_url();
    let newer = |version: &Version| is_newer(&version.to_string(), target.edition, &target.current);
    match target.delivery {
        Delivery::Manual => match backend.fetch(&url).await {
            Err(NetError::Offline) => Outcome::Offline,
            Err(NetError::Other) => Outcome::Failed,
            Ok((404, _)) => Outcome::NotFound,
            Ok((200, body)) => match read_manifest(&body, target.edition) {
                Some(release) if newer(&release.version) => Outcome::Available {
                    version: release.version,
                    notes: release.notes,
                    update: None,
                },
                Some(_) => Outcome::UpToDate,
                None => Outcome::Failed,
            },
            Ok(_) => Outcome::Failed,
        },
        Delivery::InApp => match backend.plugin_check().await {
            PluginCheck::Release {
                version,
                notes,
                url,
                update,
            } => {
                let suffix = match target.package {
                    Package::Nsis => "-setup.exe",
                    Package::AppImage => ".AppImage",
                    _ => return Outcome::Failed,
                };
                match Version::parse(&version) {
                    Some(version) if newer(&version) && artifact_url_ok(&url, &version, suffix) => {
                        Outcome::Available {
                            version,
                            notes,
                            update: Some(update),
                        }
                    }
                    _ => Outcome::Failed,
                }
            }
            PluginCheck::Skipped(version) => match Version::parse(&version) {
                Some(version) if version.edition() == target.edition && !newer(&version) => {
                    Outcome::UpToDate
                }
                _ => Outcome::Failed,
            },
            // Only a plain 404 may read as "no release", so ask for the status.
            PluginCheck::NoManifest => match backend.fetch(&url).await {
                Ok((404, _)) => Outcome::NotFound,
                Err(NetError::Offline) => Outcome::Offline,
                _ => Outcome::Failed,
            },
            PluginCheck::Offline => Outcome::Offline,
            PluginCheck::Failed => Outcome::Failed,
        },
    }
}
