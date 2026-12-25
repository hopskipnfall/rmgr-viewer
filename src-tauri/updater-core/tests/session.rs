//! State transitions, scheduling and deferral, with restarts simulated through the saved prefs.
use rmgr_updater_core::*;

const DAY: u64 = 24 * 60 * 60 * 1000;
const NOW: u64 = 100 * DAY;

fn session(prefs: Prefs) -> Session {
    Session::new(Edition::Prod, "0.1.0", Delivery::InApp, true, prefs)
}

fn restart(old: &Session) -> Session {
    let saved = serde_json::to_string(old.prefs()).unwrap();
    session(serde_json::from_str(&saved).unwrap())
}

fn found(version: &str) -> Finding {
    Finding::Available {
        version: Version::parse(version).unwrap(),
        notes: "Notes".into(),
    }
}

fn checked(s: &mut Session, finding: Finding, manual: bool, now: u64) {
    s.begin_check(manual, now).unwrap();
    s.finish_check(finding, manual, now);
}

fn offered() -> (Session, u64) {
    let mut s = session(Prefs::default());
    checked(&mut s, found("0.2.0"), true, NOW);
    let id = s.snapshot(NOW).offer.unwrap().id;
    (s, id)
}

#[test]
fn a_missing_manifest_reads_differently_once_a_check_has_succeeded() {
    let mut s = session(Prefs::default());
    checked(&mut s, Finding::NotFound, true, NOW);
    assert_eq!(s.snapshot(NOW).notice, Some(Notice::NoRelease));
    let mut s = restart(&s);
    checked(&mut s, Finding::UpToDate, true, NOW);
    let mut s = restart(&s);
    checked(&mut s, Finding::Offline, true, NOW);
    assert_eq!(s.snapshot(NOW).notice, Some(Notice::Offline));
    let mut s = restart(&s);
    checked(&mut s, Finding::NotFound, true, NOW);
    assert_eq!(s.snapshot(NOW).notice, Some(Notice::CheckFailed));
}

#[test]
fn a_failed_check_never_reads_as_up_to_date() {
    let mut s = session(Prefs::default());
    checked(&mut s, Finding::UpToDate, true, NOW);
    for (manual, now) in [(true, NOW + 2 * DAY), (false, NOW + 4 * DAY)] {
        checked(&mut s, Finding::UpToDate, true, now - DAY - 1);
        checked(&mut s, Finding::Failed, manual, now);
        assert_ne!(s.snapshot(NOW).notice, Some(Notice::UpToDate));
    }
    // Automatic failures are silent.
    assert_eq!(s.snapshot(NOW).notice, None);
    assert_eq!(s.snapshot(NOW).last_checked, Some(NOW + 3 * DAY - 1));
}

#[test]
fn automatic_checks_run_once_a_day_counting_failed_attempts() {
    let mut s = session(Prefs::default());
    s.begin_check(false, NOW).unwrap();
    // The attempt is recorded before any answer, so a crash cannot cause a repeat.
    let mut s = restart(&s);
    assert_eq!(s.begin_check(false, NOW + DAY - 1), Err(Refused::NotDue));
    assert!(s.begin_check(true, NOW + 1).is_ok());
    s.finish_check(Finding::Failed, true, NOW + 1);
    assert_eq!(s.begin_check(false, NOW + DAY), Err(Refused::NotDue));
    assert!(s.begin_check(false, NOW + DAY + 1).is_ok());
}

#[test]
fn a_clock_set_back_does_not_stop_automatic_checks() {
    let mut s = session(Prefs::default());
    checked(&mut s, Finding::UpToDate, false, NOW);
    assert!(s.begin_check(false, NOW - 10 * DAY).is_ok());
}

#[test]
fn automatic_checks_can_be_turned_off_and_stay_off() {
    let mut s = session(Prefs::default());
    s.set_automatic(false);
    let mut s = restart(&s);
    assert_eq!(s.begin_check(false, NOW), Err(Refused::NotDue));
    assert!(s.begin_check(true, NOW).is_ok());
}

#[test]
fn a_build_without_updates_refuses_everything() {
    let mut s = Session::new(
        Edition::Prod,
        "0.1.0",
        Delivery::InApp,
        false,
        Prefs::default(),
    );
    assert_eq!(s.begin_check(true, NOW), Err(Refused::Disabled));
    assert_eq!(s.begin_download(1), Err(Refused::Disabled));
}

#[test]
fn deferring_hides_the_indicator_for_a_day_or_until_something_newer() {
    let (mut s, _) = offered();
    assert!(s.snapshot(NOW).indicator);
    s.defer(NOW);
    let mut s = restart(&s);
    assert!(!s.snapshot(NOW + DAY - 1).indicator);
    assert!(s.snapshot(NOW + DAY).indicator);
    checked(&mut s, found("0.3.0"), true, NOW);
    assert!(s.snapshot(NOW).indicator);
}

#[test]
fn a_known_update_survives_a_restart_until_it_is_installed() {
    let (s, _) = offered();
    let restarted = restart(&s);
    assert_eq!(restarted.snapshot(NOW).offer.unwrap().version, "0.2.0");
    let upgraded = Session::new(
        Edition::Prod,
        "0.2.0",
        Delivery::InApp,
        true,
        s.prefs().clone(),
    );
    assert!(upgraded.snapshot(NOW).offer.is_none());
}

#[test]
fn downloading_needs_the_offer_the_user_saw() {
    let (mut s, id) = offered();
    checked(&mut s, found("0.3.0"), true, NOW);
    assert_eq!(s.begin_download(id), Err(Refused::Stale));
}

#[test]
fn playback_starting_cancels_a_download_and_discards_its_result() {
    let (mut s, id) = offered();
    let token = s.begin_download(id).unwrap();
    s.progress(token, 10, Some(100));
    assert!(s.set_playback(true), "the running download must be aborted");
    assert_eq!(s.snapshot(NOW).activity, Activity::Idle);
    assert_eq!(s.snapshot(NOW).notice, Some(Notice::Cancelled));
    assert!(!s.finish_download(token, true));
    assert!(!s.snapshot(NOW).ready);
    assert_eq!(s.begin_download(id), Err(Refused::Playing));
    assert_eq!(s.begin_check(false, NOW + 3 * DAY), Err(Refused::Playing));
    assert!(!s.set_playback(false));
    assert!(s.begin_download(id).is_ok());
}

#[test]
fn a_cancelled_download_cannot_complete_a_later_one() {
    let (mut s, id) = offered();
    let first = s.begin_download(id).unwrap();
    assert!(s.cancel());
    let second = s.begin_download(id).unwrap();
    assert!(!s.finish_download(first, true));
    assert!(s.finish_download(second, true));
    assert!(s.snapshot(NOW).ready);
}

#[test]
fn installing_needs_a_download_and_a_fresh_approval() {
    let (mut s, id) = offered();
    assert_eq!(s.approve(id), Err(Refused::NotReady));
    let token = s.begin_download(id).unwrap();
    assert!(s.finish_download(token, true));
    assert_eq!(s.begin_install(id), Err(Refused::NotApproved));
    s.approve(id).unwrap();
    s.set_playback(true);
    assert_eq!(s.begin_install(id), Err(Refused::Playing));
    assert_eq!(s.approve(id), Err(Refused::Playing));
    s.set_playback(false);
    // Playback withdrew the approval.
    assert_eq!(s.begin_install(id), Err(Refused::NotApproved));
    s.approve(id).unwrap();
    // A failed save withdraws it.
    assert!(!s.cancel());
    assert_eq!(s.begin_install(id), Err(Refused::NotApproved));
    s.approve(id).unwrap();
    s.begin_install(id).unwrap();
    assert_eq!(s.begin_check(true, NOW), Err(Refused::Busy));
    s.install_failed();
    assert_eq!(s.snapshot(NOW).notice, Some(Notice::InstallFailed));
    assert_eq!(s.begin_install(id), Err(Refused::NotApproved));
}

#[test]
fn rechecking_keeps_the_downloaded_update_only_while_it_is_the_newest() {
    let (mut s, id) = offered();
    let token = s.begin_download(id).unwrap();
    s.finish_download(token, true);
    checked(&mut s, found("0.2.0"), true, NOW);
    assert!(s.snapshot(NOW).ready);
    assert_eq!(s.snapshot(NOW).offer.unwrap().id, id);
    checked(&mut s, found("0.3.0"), true, NOW);
    assert!(!s.snapshot(NOW).ready);
    assert_eq!(s.approve(id), Err(Refused::Stale));
}

#[test]
fn manual_packages_are_never_downloaded() {
    let mut s = Session::new(
        Edition::Prod,
        "0.1.0",
        Delivery::Manual,
        true,
        Prefs::default(),
    );
    checked(&mut s, found("0.2.0"), true, NOW);
    let id = s.snapshot(NOW).offer.unwrap().id;
    assert_eq!(s.begin_download(id), Err(Refused::Manual));
}
