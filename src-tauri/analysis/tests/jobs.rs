//! The job against a real catalog. Races are made deterministic by acting from inside `compute`.

use std::{
    fs,
    path::{Path, PathBuf},
    sync::{
        mpsc::{channel, Receiver, Sender},
        Arc, Mutex, RwLock, RwLockReadGuard,
    },
    time::Duration,
};

use rmgr_batch::{Event, Failure, Host, Jobs, State, ANALYSIS_VERSION};
use rmgr_catalog::{execute, open_library};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use uuid::Uuid;

const DEMOS: [&str; 3] = [
    "20260813-175723-George-Harold.rmgr",
    "20260813-180007-George-Harold.rmgr",
    "20260813-180143-George-Harold.rmgr",
];
const WAIT: Duration = Duration::from_secs(120);

/// Runs inside `compute`, with the file's name and how many calls came before. Returns false to
/// skip the real analysis and crash.
type Hook = Arc<dyn Fn(&str, usize) -> bool + Send + Sync>;

struct TestHost {
    data: PathBuf,
    root: Arc<Mutex<String>>,
    writes: Arc<RwLock<()>>,
    events: Sender<Event>,
    calls: Arc<Mutex<Vec<String>>>,
    hook: Hook,
    /// A file name outside the app's scope.
    forbidden: Option<&'static str>,
}

impl Host for TestHost {
    fn data_dir(&self) -> &Path {
        &self.data
    }
    fn is_selected(&self, root: &str) -> bool {
        *self.root.lock().unwrap() == root
    }
    fn is_allowed(&self, path: &Path) -> bool {
        self.forbidden.is_none_or(|name| !path.ends_with(name))
    }
    fn writing(&self) -> RwLockReadGuard<'_, ()> {
        self.writes.read().unwrap()
    }
    fn emit(&self, event: Event) {
        let _ = self.events.send(event);
    }
    fn compute(
        &self,
        bytes: &[u8],
        name: &str,
        checkpoint: &mut dyn FnMut() -> bool,
    ) -> Result<Option<Value>, String> {
        let before = {
            let mut calls = self.calls.lock().unwrap();
            calls.push(name.to_owned());
            calls.len() - 1
        };
        assert!((self.hook)(name, before), "analyzer bug");
        rmgr_batch::summarize(bytes, name, checkpoint)
    }
}

struct Library {
    dir: PathBuf,
    root: PathBuf,
    data: PathBuf,
    id: Uuid,
    ids: Vec<String>,
    jobs: Jobs,
    selected: Arc<Mutex<String>>,
    writes: Arc<RwLock<()>>,
    calls: Arc<Mutex<Vec<String>>>,
}

impl Drop for Library {
    fn drop(&mut self) {
        self.jobs.cancel_and_wait();
        let _ = fs::remove_dir_all(&self.dir);
    }
}

/// An indexed folder of demo replays, none analyzed yet.
fn library() -> Library {
    let dir = std::env::temp_dir().join(format!("rmgr-batch-{}", Uuid::new_v4()));
    let (root, data) = (dir.join("replays"), dir.join("data"));
    fs::create_dir_all(root.join("sub")).unwrap();
    let root_text = root.to_str().unwrap().to_owned();
    let id = open_library(&data, root_text.clone()).unwrap();
    let demos = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../public/replays");
    let mut ids = Vec::new();
    for (i, name) in DEMOS.iter().enumerate() {
        let relative = if i == 0 {
            format!("sub/{name}")
        } else {
            (*name).to_owned()
        };
        let bytes = fs::read(demos.join(name)).unwrap();
        fs::write(root.join(&relative), &bytes).unwrap();
        let mut summary = rmgr_batch::summarize(&bytes, name, &mut || true)
            .unwrap()
            .unwrap();
        summary["statsByPort"] = json!({});
        let id_ = summary["id"].as_str().unwrap().to_owned();
        let row = json!({
            "id": id_, "sourcePath": relative, "size": bytes.len(), "lastModified": 1,
            "contentHash": format!("{:x}", Sha256::digest(&bytes)), "analysisVersion": -1,
            "manualPerspectivePort": null, "summary": summary,
        });
        request(&data, id, json!({"op": "put", "games": [row]}));
        ids.push(id_);
    }
    Library {
        dir,
        root,
        data,
        id,
        ids,
        jobs: Jobs::default(),
        selected: Arc::new(Mutex::new(root_text)),
        writes: Arc::default(),
        calls: Arc::default(),
    }
}

fn request(data: &Path, library: Uuid, request: Value) -> Value {
    execute(data, library, serde_json::from_value(request).unwrap()).unwrap()
}

impl Library {
    fn start(&self, hook: Hook) -> (u64, Receiver<Event>) {
        let (events, received) = channel();
        let host = TestHost {
            data: self.data.clone(),
            root: self.selected.clone(),
            writes: self.writes.clone(),
            events,
            calls: self.calls.clone(),
            hook,
            forbidden: None,
        };
        let job = self
            .jobs
            .start(host, self.id, self.ids.clone(), State::Run)
            .unwrap();
        (job, received)
    }

    fn row(&self, i: usize) -> Value {
        request(&self.data, self.id, json!({"op": "get", "id": self.ids[i]}))[0].clone()
    }

    fn versions(&self) -> Vec<i64> {
        (0..self.ids.len())
            .map(|i| self.row(i)["analysisVersion"].as_i64().unwrap())
            .collect()
    }

    fn tickets(&self) -> i64 {
        rusqlite::Connection::open(self.data.join(format!("{}.sqlite3", self.id)))
            .unwrap()
            .query_row("SELECT count(*) FROM jobs", [], |r| r.get(0))
            .unwrap()
    }

    fn calls(&self) -> usize {
        self.calls.lock().unwrap().len()
    }
}

type Ended = (Vec<String>, Vec<Failure>, Vec<String>, Option<String>);

fn run_to_end(received: &Receiver<Event>) -> Ended {
    let mut changed = Vec::new();
    loop {
        match received.recv_timeout(WAIT).unwrap() {
            Event::Changed { ids } => changed.extend(ids),
            Event::Progress { .. } => {}
            Event::Done {
                failures,
                skipped,
                error,
            } => return (changed, failures, skipped, error),
        }
    }
}

fn pass() -> Hook {
    Arc::new(|_, _| true)
}

/// Does `act` during the computation numbered `at`.
fn during(at: usize, act: impl Fn() + Send + Sync + 'static) -> Hook {
    Arc::new(move |_, before| {
        if before == at {
            act();
        }
        true
    })
}

/// Sends a control from inside the job, where its id is known to be 1.
fn control(jobs: &Jobs, state: State) -> impl Fn() {
    let jobs = jobs.clone();
    move || jobs.control(1, 1, state)
}

const NEW: i64 = -1;

#[test]
fn analyzes_and_saves_every_game_without_locking_during_compute() {
    let lib = library();
    let writes = lib.writes.clone();
    // The updater's exclusive lock is free while a game is computed.
    let (_, events) = lib.start(Arc::new(move |_, _| writes.try_write().is_ok()));
    let (changed, failures, skipped, error) = run_to_end(&events);
    assert_eq!((failures, skipped, error), (vec![], vec![], None));
    assert_eq!(changed, lib.ids);
    assert_eq!(lib.versions(), [ANALYSIS_VERSION; 3]);
    let row = lib.row(0);
    assert_eq!(row["sourcePath"], format!("sub/{}", DEMOS[0]));
    assert!(row["summary"]["statsByPort"].as_object().unwrap().len() == 2);
    assert_eq!(lib.tickets(), 0);

    // Already current: nothing is computed, and the webview is still told to reload them.
    let (_, events) = lib.start(pass());
    assert_eq!(run_to_end(&events).0, lib.ids);
    assert_eq!(lib.calls(), 3);
}

#[test]
fn a_hold_drops_the_game_in_hand_and_retries_it_on_resume() {
    let lib = library();
    let (seen, holding) = channel();
    let jobs = lib.jobs.clone();
    let seen = Mutex::new(seen);
    let (job, events) = lib.start(during(0, move || {
        jobs.control(1, 1, State::Hold);
        seen.lock().unwrap().send(()).unwrap();
    }));
    holding.recv_timeout(WAIT).unwrap();
    // Parsing carries on until the next checkpoint, then the ticket goes back.
    while lib.tickets() != 0 {
        std::thread::sleep(Duration::from_millis(10));
    }
    std::thread::sleep(Duration::from_millis(200));
    assert_eq!(lib.versions(), [NEW; 3]);
    assert_eq!((lib.calls(), lib.tickets()), (1, 0));
    // A control that arrives late must not undo a newer one.
    lib.jobs.control(job, 1, State::Run);
    std::thread::sleep(Duration::from_millis(100));
    assert_eq!(lib.calls(), 1);
    lib.jobs.control(job, 2, State::Run);
    run_to_end(&events);
    assert_eq!(lib.versions(), [ANALYSIS_VERSION; 3]);
    assert_eq!(lib.calls(), 4);
}

#[test]
fn cancel_keeps_finished_games_and_commits_nothing_after() {
    let lib = library();
    let (_, events) = lib.start(during(1, control(&lib.jobs, State::Cancel)));
    let (changed, failures, _, error) = run_to_end(&events);
    assert_eq!(
        (changed, failures, error),
        (vec![lib.ids[0].clone()], vec![], None)
    );
    assert_eq!(lib.versions(), [ANALYSIS_VERSION, NEW, NEW]);
    assert_eq!(lib.tickets(), 0);
}

#[test]
fn a_cancel_between_the_last_computation_and_the_commit_wins() {
    struct CancelAfter(TestHost, Jobs);
    impl Host for CancelAfter {
        fn data_dir(&self) -> &Path {
            self.0.data_dir()
        }
        fn is_selected(&self, root: &str) -> bool {
            self.0.is_selected(root)
        }
        fn is_allowed(&self, path: &Path) -> bool {
            self.0.is_allowed(path)
        }
        fn writing(&self) -> RwLockReadGuard<'_, ()> {
            self.0.writing()
        }
        fn emit(&self, event: Event) {
            self.0.emit(event);
        }
        fn compute(
            &self,
            bytes: &[u8],
            name: &str,
            checkpoint: &mut dyn FnMut() -> bool,
        ) -> Result<Option<Value>, String> {
            let summary = self.0.compute(bytes, name, checkpoint);
            self.1.control(1, 1, State::Cancel);
            summary
        }
    }
    let lib = library();
    let (events, received) = channel();
    let host = TestHost {
        data: lib.data.clone(),
        root: lib.selected.clone(),
        writes: lib.writes.clone(),
        events,
        calls: lib.calls.clone(),
        hook: pass(),
        forbidden: None,
    };
    lib.jobs
        .start(
            CancelAfter(host, lib.jobs.clone()),
            lib.id,
            lib.ids.clone(),
            State::Run,
        )
        .unwrap();
    assert!(run_to_end(&received).0.is_empty());
    assert_eq!(lib.versions(), [NEW; 3]);
    assert_eq!(lib.tickets(), 0);
}

#[test]
fn finish_completes_the_game_in_hand_and_nothing_is_written_after_done() {
    let lib = library();
    let (_, events) = lib.start(during(0, control(&lib.jobs, State::Finish)));
    run_to_end(&events);
    // What the updater does next.
    let _installing = lib.writes.try_write().unwrap();
    assert_eq!(lib.versions(), [ANALYSIS_VERSION, NEW, NEW]);
    assert_eq!((lib.calls(), lib.tickets()), (1, 0));
    assert!(events.recv_timeout(WAIT).is_err());
}

#[test]
fn only_one_job_runs_and_a_reload_cancels_it() {
    let lib = library();
    let (held, holding) = channel();
    let jobs = lib.jobs.clone();
    let held = Mutex::new(held);
    let (_, events) = lib.start(during(0, move || {
        jobs.control(1, 1, State::Hold);
        held.lock().unwrap().send(()).unwrap();
    }));
    holding.recv_timeout(WAIT).unwrap();
    let (sender, _other) = channel();
    let second = TestHost {
        data: lib.data.clone(),
        root: lib.selected.clone(),
        writes: lib.writes.clone(),
        events: sender,
        calls: lib.calls.clone(),
        hook: pass(),
        forbidden: None,
    };
    assert!(lib
        .jobs
        .start(second, lib.id, lib.ids.clone(), State::Run)
        .is_err());
    lib.jobs.cancel_and_wait();
    run_to_end(&events);
    assert_eq!(lib.versions(), [NEW; 3]);
    assert_eq!(lib.start(pass()).0, 2);
}

#[test]
fn changed_and_missing_files_are_handed_back_and_a_panic_is_reported() {
    let lib = library();
    fs::write(lib.root.join("sub").join(DEMOS[0]), b"different").unwrap();
    fs::remove_file(lib.root.join(DEMOS[1])).unwrap();
    let (_, events) = lib.start(Arc::new(|_, _| false));
    let (changed, failures, skipped, error) = run_to_end(&events);
    assert_eq!((changed.len(), error), (0, None));
    assert_eq!(skipped, lib.ids[..2]);
    // A crash is a failure, not something to retry elsewhere.
    assert_eq!(failures.len(), 1);
    assert_eq!(failures[0].file, DEMOS[2]);
    assert_eq!(lib.versions(), [NEW; 3]);
    assert_eq!(lib.tickets(), 0);
}

#[test]
fn a_file_outside_the_apps_scope_is_handed_back() {
    let lib = library();
    let (events, received) = channel();
    let host = TestHost {
        data: lib.data.clone(),
        root: lib.selected.clone(),
        writes: lib.writes.clone(),
        events,
        calls: lib.calls.clone(),
        hook: pass(),
        forbidden: Some(DEMOS[1]),
    };
    lib.jobs
        .start(host, lib.id, lib.ids.clone(), State::Run)
        .unwrap();
    let (_, failures, skipped, _) = run_to_end(&received);
    assert_eq!((failures, skipped), (vec![], vec![lib.ids[1].clone()]));
    assert_eq!(lib.versions(), [ANALYSIS_VERSION, NEW, ANALYSIS_VERSION]);
}

#[test]
fn waiting_at_exit_gives_up_on_a_job_that_cannot_answer() {
    let lib = library();
    let (release, blocked) = channel::<()>();
    let (entered, inside) = channel();
    let ends = Mutex::new((entered, blocked));
    let (_, events) = lib.start(during(0, move || {
        let ends = ends.lock().unwrap();
        ends.0.send(()).unwrap();
        // Stands in for a read that never returns.
        ends.1.recv().unwrap();
    }));
    inside.recv_timeout(WAIT).unwrap();
    lib.jobs.cancel_and_wait_up_to(Duration::from_millis(100));
    assert!(events.try_iter().all(|e| !matches!(e, Event::Done { .. })));
    release.send(()).unwrap();
    run_to_end(&events);
    assert_eq!(lib.versions(), [NEW; 3]);
}

#[test]
fn one_crash_does_not_stop_the_batch() {
    let lib = library();
    let (_, events) = lib.start(Arc::new(|_, before| before != 0));
    let (changed, failures, _, _) = run_to_end(&events);
    assert_eq!((changed, failures.len()), (lib.ids[1..].to_vec(), 1));
    assert_eq!(lib.versions(), [NEW, ANALYSIS_VERSION, ANALYSIS_VERSION]);
}

/// Changes the second game's catalog row while it is being computed.
fn while_computing_second(
    lib: &Library,
    edit: impl Fn(&Path, Uuid, Value) + Send + Sync + 'static,
) {
    let (data, id, row) = (lib.data.clone(), lib.id, lib.row(1));
    let (_, events) = lib.start(during(1, move || edit(&data, id, row.clone())));
    let (changed, failures, _, _) = run_to_end(&events);
    assert!(failures.is_empty(), "{failures:?}");
    assert!(changed.contains(&lib.ids[2]));
}

#[test]
fn removal_and_archive_during_analysis_drop_the_result() {
    for kind in ["removed", "archived"] {
        let lib = library();
        while_computing_second(&lib, move |data, library, row| {
            let change = json!({"kind": kind, "key": row["id"], "value": "name"});
            request(
                data,
                library,
                json!({"op": "editAnnotations", "changes": [change]}),
            );
        });
        assert_eq!(lib.versions(), [ANALYSIS_VERSION, NEW, ANALYSIS_VERSION]);
        assert_eq!(lib.tickets(), 0);
        // And it is not picked up again.
        let calls = lib.calls();
        let (_, events) = lib.start(pass());
        assert!(!run_to_end(&events).0.contains(&lib.ids[1]));
        assert_eq!((lib.calls(), lib.tickets()), (calls, 0));
    }
}

#[test]
fn a_move_and_a_user_edit_during_analysis_survive_the_commit() {
    let lib = library();
    while_computing_second(&lib, |data, library, mut row| {
        row["sourcePath"] = json!("moved.rmgr");
        row["manualPerspectivePort"] = json!(1);
        row["summary"]["sourceName"] = json!("moved.rmgr");
        request(data, library, json!({"op": "put", "games": [row]}));
    });
    let row = lib.row(1);
    assert_eq!(row["analysisVersion"], ANALYSIS_VERSION);
    assert_eq!(row["sourcePath"], "moved.rmgr");
    assert_eq!(row["manualPerspectivePort"], 1);
    assert_eq!(row["summary"]["sourceName"], "moved.rmgr");
}

#[test]
fn newer_results_are_never_overwritten() {
    let newer = library();
    while_computing_second(&newer, |data, library, mut row| {
        row["analysisVersion"] = json!(ANALYSIS_VERSION + 1);
        row["summary"]["stageId"] = json!(99);
        request(data, library, json!({"op": "put", "games": [row]}));
    });
    assert_eq!(newer.row(1)["analysisVersion"], ANALYSIS_VERSION + 1);
    assert_eq!(newer.row(1)["summary"]["stageId"], 99);

    let replaced = library();
    while_computing_second(&replaced, |data, library, mut row| {
        row["contentHash"] = json!("a new recording");
        request(data, library, json!({"op": "put", "games": [row]}));
    });
    assert_eq!(replaced.row(1)["analysisVersion"], NEW);
    assert_eq!(replaced.tickets(), 0);
}

#[test]
fn a_ticket_left_by_a_crash_does_not_block_the_next_run() {
    let lib = library();
    let row = lib.row(0);
    request(
        &lib.data,
        lib.id,
        json!({"op": "beginAnalysis", "id": row["id"], "hash": row["contentHash"], "version": ANALYSIS_VERSION}),
    );
    let (_, events) = lib.start(pass());
    run_to_end(&events);
    assert_eq!(lib.versions(), [ANALYSIS_VERSION; 3]);
    assert_eq!(lib.tickets(), 0);
}

#[test]
fn a_folder_change_ends_the_job() {
    let lib = library();
    let selected = lib.selected.clone();
    let (_, events) = lib.start(during(0, move || {
        *selected.lock().unwrap() = "other".into()
    }));
    let (_, _, _, error) = run_to_end(&events);
    assert!(error.is_some());
    assert_eq!(lib.calls(), 1);
}

#[test]
fn paths_the_job_will_not_read_are_handed_back() {
    let lib = library();
    let outside = lib.dir.join("outside.rmgr");
    fs::copy(lib.root.join(DEMOS[1]), &outside).unwrap();
    let mut bad = vec!["../outside.rmgr".to_owned(), "sub\\outside.rmgr".into()];
    bad.push(outside.to_str().unwrap().to_owned());
    #[cfg(unix)]
    {
        std::os::unix::fs::symlink(&outside, lib.root.join("link.rmgr")).unwrap();
        std::os::unix::fs::symlink(&lib.dir, lib.root.join("linked")).unwrap();
        bad.push("link.rmgr".into());
        bad.push("linked/outside.rmgr".into());
        fs::copy(&outside, lib.root.join("a:b.rmgr")).unwrap();
        bad.push("a:b.rmgr".into());
    }
    for path in bad {
        let mut row = lib.row(1);
        row["sourcePath"] = json!(path);
        request(&lib.data, lib.id, json!({"op": "put", "games": [row]}));
        let (_, events) = lib.start(pass());
        let (changed, failures, skipped, _) = run_to_end(&events);
        assert!(!changed.contains(&lib.ids[1]), "{path}");
        assert_eq!(
            (failures, skipped),
            (vec![], vec![lib.ids[1].clone()]),
            "{path}"
        );
        assert_eq!(lib.row(1)["analysisVersion"], NEW, "{path}");
    }
}
