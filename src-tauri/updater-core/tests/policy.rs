//! Version rules, manifest validation and package policy, including the check itself run against
//! a fake network so the manual path can be shown never to touch the updater plugin.
use rmgr_updater_core::*;
use std::cell::Cell;
use std::future::Future;
use std::pin::pin;
use std::task::{Context, Poll, Waker};

fn run<T>(future: impl Future<Output = T>) -> T {
    let mut future = pin!(future);
    let mut cx = Context::from_waker(Waker::noop());
    loop {
        if let Poll::Ready(value) = future.as_mut().poll(&mut cx) {
            return value;
        }
    }
}

fn version(text: &str) -> Version {
    Version::parse(text).unwrap()
}

fn url(version: &str, file: &str) -> String {
    format!("https://github.com/hopskipnfall/rmgr-viewer/releases/download/v{version}/{file}")
}

fn manifest(number: &str, platforms: &[(&str, String)]) -> String {
    let platforms: serde_json::Map<String, serde_json::Value> = platforms
        .iter()
        .map(|(key, url)| {
            (
                key.to_string(),
                serde_json::json!({ "url": url, "signature": "sig" }),
            )
        })
        .collect();
    serde_json::json!({
        "version": number,
        "notes": "Notes",
        "pub_date": "2026-01-01T00:00:00Z",
        "platforms": platforms,
    })
    .to_string()
}

#[test]
fn accepts_only_the_two_release_formats() {
    for good in ["0.1.0", "10.20.30", "1.2.3-dev.0", "1.2.3-dev.12"] {
        assert_eq!(version(good).to_string(), good);
    }
    for bad in [
        "v1.2.3",
        "1.2",
        "1.2.3.4",
        "01.2.3",
        "1.2.3-dev",
        "1.2.3-dev.01",
        "1.2.3-beta.1",
        "1.2.3+build",
        "1.2.3-dev.1 ",
        "",
        "+1.2.3",
    ] {
        assert!(Version::parse(bad).is_none(), "{bad}");
    }
}

#[test]
fn orders_numerically_with_stable_after_its_prereleases() {
    assert!(version("0.3.0-dev.10") > version("0.3.0-dev.9"));
    assert!(version("0.3.0") > version("0.3.0-dev.99"));
    assert!(version("0.3.1-dev.1") > version("0.3.0"));
    assert!(version("0.10.0") > version("0.9.9"));
    assert!(is_newer("0.3.0-dev.10", Edition::Dev, "0.3.0-dev.9"));
    assert!(!is_newer("0.3.0-dev.9", Edition::Dev, "0.3.0-dev.9"));
    assert!(!is_newer("0.3.0-dev.8", Edition::Dev, "0.3.0-dev.9"));
}

#[test]
fn never_crosses_editions() {
    assert!(!is_newer("9.0.0", Edition::Dev, "0.1.0-dev.1"));
    assert!(!is_newer("9.0.0-dev.1", Edition::Prod, "0.1.0"));
    assert!(read_manifest(&manifest("9.0.0-dev.1", &[]), Edition::Prod).is_none());
    assert!(read_manifest(&manifest("9.0.0", &[]), Edition::Dev).is_none());
}

#[test]
fn rejects_artifact_urls_outside_the_versioned_release() {
    let elsewhere = [
        "https://example.com/a.AppImage".to_string(),
        url("0.1.0", "a.AppImage"),
        url("0.2.0", "../v0.1.0/a.AppImage"),
        url("0.2.0", "a.AppImage?x=1"),
        url("0.2.0", ""),
        url("0.2.0", "a.AppImage").replace("https:", "http:"),
    ];
    for bad in elsewhere {
        let text = manifest("0.2.0", &[("linux-x86_64-appimage", bad.clone())]);
        assert!(read_manifest(&text, Edition::Prod).is_none(), "{bad}");
    }
    let good = manifest(
        "0.2.0",
        &[("linux-x86_64-appimage", url("0.2.0", "a_1.AppImage"))],
    );
    assert!(read_manifest(&good, Edition::Prod).is_some());
}

#[test]
fn only_nsis_and_a_writable_appimage_update_in_app() {
    use Delivery::{InApp, Manual};
    assert_eq!(delivery(Os::Windows, Package::Nsis, false), InApp);
    assert_eq!(delivery(Os::Windows, Package::Other, false), Manual);
    assert_eq!(delivery(Os::Linux, Package::AppImage, true), InApp);
    assert_eq!(delivery(Os::Linux, Package::AppImage, false), Manual);
    assert_eq!(delivery(Os::Linux, Package::Deb, true), Manual);
    assert_eq!(delivery(Os::Linux, Package::Rpm, true), Manual);
    assert_eq!(delivery(Os::Linux, Package::Other, true), Manual);
    assert_eq!(delivery(Os::Mac, Package::Other, true), Manual);
}

struct Fake {
    fetched: Result<(u16, String), NetError>,
    plugin: fn() -> PluginCheck<()>,
    plugin_calls: Cell<u32>,
    fetches: Cell<u32>,
}

impl Fake {
    fn serving(status: u16, body: String) -> Self {
        Fake {
            fetched: Ok((status, body)),
            plugin: || PluginCheck::Failed,
            plugin_calls: Cell::new(0),
            fetches: Cell::new(0),
        }
    }
    fn plugin(plugin: fn() -> PluginCheck<()>) -> Self {
        Fake {
            plugin,
            ..Fake::serving(404, String::new())
        }
    }
}

impl Backend for Fake {
    type Update = ();
    async fn fetch(&self, url: &str) -> Result<(u16, String), NetError> {
        assert!(url.ends_with("/latest.json"));
        self.fetches.set(self.fetches.get() + 1);
        self.fetched.clone()
    }
    async fn plugin_check(&self) -> PluginCheck<()> {
        self.plugin_calls.set(self.plugin_calls.get() + 1);
        (self.plugin)()
    }
}

fn target(os: Os, package: Package) -> Target {
    Target {
        edition: Edition::Prod,
        current: "0.1.0".into(),
        package,
        delivery: delivery(os, package, true),
    }
}

#[test]
fn a_mac_gets_a_release_link_without_a_darwin_entry_or_the_plugin() {
    let body = manifest(
        "0.2.0",
        &[
            ("windows-x86_64-nsis", url("0.2.0", "a-setup.exe")),
            ("linux-x86_64-appimage", url("0.2.0", "a.AppImage")),
        ],
    );
    let fake = Fake::serving(200, body);
    let outcome = run(check(&fake, &target(Os::Mac, Package::Other)));
    let Outcome::Available {
        version: found,
        update,
        ..
    } = outcome
    else {
        panic!("expected an update")
    };
    assert!(update.is_none());
    assert_eq!(
        release_url(&found),
        "https://github.com/hopskipnfall/rmgr-viewer/releases/tag/v0.2.0"
    );
    assert_eq!(fake.plugin_calls.get(), 0);
}

#[test]
fn a_deb_install_ignores_the_appimage_entry_and_never_uses_the_plugin() {
    let body = manifest(
        "0.2.0",
        &[("linux-x86_64-appimage", url("0.2.0", "a.AppImage"))],
    );
    let fake = Fake::serving(200, body);
    let outcome = run(check(&fake, &target(Os::Linux, Package::Deb)));
    assert!(matches!(outcome, Outcome::Available { update: None, .. }));
    assert_eq!(fake.plugin_calls.get(), 0);
}

#[test]
fn the_manual_path_reports_each_kind_of_answer() {
    let deb = target(Os::Linux, Package::Deb);
    let ask = |fake: Fake| run(check(&fake, &deb));
    assert!(matches!(
        ask(Fake::serving(200, manifest("0.1.0", &[]))),
        Outcome::UpToDate
    ));
    assert!(matches!(
        ask(Fake::serving(404, String::new())),
        Outcome::NotFound
    ));
    assert!(matches!(
        ask(Fake::serving(500, String::new())),
        Outcome::Failed
    ));
    assert!(matches!(
        ask(Fake::serving(200, "<html>".into())),
        Outcome::Failed
    ));
    assert!(matches!(
        ask(Fake::serving(200, manifest("0.2.0-dev.1", &[]))),
        Outcome::Failed
    ));
    let mut offline = Fake::serving(0, String::new());
    offline.fetched = Err(NetError::Offline);
    assert!(matches!(ask(offline), Outcome::Offline));
}

#[test]
fn the_plugin_path_validates_what_the_plugin_returns() {
    let nsis = target(Os::Windows, Package::Nsis);
    let good = Fake::plugin(|| PluginCheck::Release {
        version: "0.2.0".into(),
        notes: "n".into(),
        url: url("0.2.0", "a-setup.exe"),
        update: (),
    });
    assert!(matches!(
        run(check(&good, &nsis)),
        Outcome::Available {
            update: Some(()),
            ..
        }
    ));
    assert_eq!(good.fetches.get(), 0);
    let wrong_url = Fake::plugin(|| PluginCheck::Release {
        version: "0.2.0".into(),
        notes: "n".into(),
        url: url("0.1.9", "a-setup.exe"),
        update: (),
    });
    assert!(matches!(run(check(&wrong_url, &nsis)), Outcome::Failed));
    let wrong_file = Fake::plugin(|| PluginCheck::Release {
        version: "0.2.0".into(),
        notes: "n".into(),
        url: url("0.2.0", "a.AppImage"),
        update: (),
    });
    assert!(matches!(run(check(&wrong_file, &nsis)), Outcome::Failed));
    let same = Fake::plugin(|| PluginCheck::Skipped("0.1.0".into()));
    assert!(matches!(run(check(&same, &nsis)), Outcome::UpToDate));
    let other_edition = Fake::plugin(|| PluginCheck::Skipped("0.2.0-dev.1".into()));
    assert!(matches!(run(check(&other_edition, &nsis)), Outcome::Failed));
}

#[test]
fn the_plugin_path_looks_up_the_status_only_when_no_manifest_was_read() {
    let nsis = target(Os::Windows, Package::Nsis);
    let missing = Fake::plugin(|| PluginCheck::NoManifest);
    assert!(matches!(run(check(&missing, &nsis)), Outcome::NotFound));
    let mut broken = Fake::plugin(|| PluginCheck::NoManifest);
    broken.fetched = Ok((503, String::new()));
    assert!(matches!(run(check(&broken, &nsis)), Outcome::Failed));
}

#[cfg(unix)]
#[test]
fn an_appimage_needs_a_writable_file_in_a_writable_folder() {
    use std::fs;
    use std::os::unix::fs::PermissionsExt;
    let dir = std::env::temp_dir().join(format!("rmgr-appimage-{}", std::process::id()));
    fs::create_dir_all(&dir).unwrap();
    let app = dir.join("app.AppImage");
    fs::write(&app, b"x").unwrap();
    let mode = |path: &std::path::Path, mode| {
        fs::set_permissions(path, fs::Permissions::from_mode(mode)).unwrap()
    };
    assert!(appimage_writable(&app));
    mode(&app, 0o555);
    assert!(!appimage_writable(&app));
    mode(&app, 0o755);
    mode(&dir, 0o555);
    assert!(!appimage_writable(&app));
    mode(&dir, 0o755);
    assert!(!appimage_writable(&dir.join("missing.AppImage")));
    assert_eq!(fs::read_dir(&dir).unwrap().count(), 1, "probe removed");
    fs::remove_dir_all(dir).unwrap();
}
