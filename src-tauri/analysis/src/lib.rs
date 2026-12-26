//! Batch analysis for one desktop library: one job at a time, on its own thread, writing to the
//! catalog. The app supplies the access checks, the updater's write guard and the event channel.

mod summary;

use std::{
    fs,
    panic::{catch_unwind, AssertUnwindSafe},
    path::Path,
    sync::{Arc, Condvar, Mutex, MutexGuard, RwLockReadGuard},
    time::{Duration, Instant},
};

use rmgr_catalog::{
    checked_path, execute, library_root, Request, ANALYSIS_NOT_NEEDED, ANALYSIS_NOT_WANTED,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use uuid::Uuid;

pub use summary::summarize;
pub const ANALYSIS_VERSION: i64 = rmgr_analysis::ANALYSIS_VERSION as i64;

const PROGRESS_EVERY: Duration = Duration::from_millis(100);
const CHANGES_EVERY: Duration = Duration::from_secs(1);
const CHANGES_MAX: usize = 12;

/// What the webview's `AnalysisLane` wants of the job.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum State {
    Run,
    /// Paused or playing: drop the game in hand and wait.
    Hold,
    /// Let the game in hand finish, then end.
    Finish,
    /// Drop the game in hand and end.
    Cancel,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Failure {
    pub file: String,
    pub error: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum Event {
    Progress {
        done: usize,
        total: usize,
        file: String,
    },
    Changed {
        ids: Vec<String>,
    },
    /// Always the last event, and sent once nothing more will be written.
    Done {
        failures: Vec<Failure>,
        /// Recordings left unread: a path or file this won't or can't read, or one that has
        /// changed. The webview's own analyzer may still manage them.
        skipped: Vec<String>,
        /// Why the whole job ended early.
        error: Option<String>,
    },
}

pub trait Host: Send + 'static {
    /// Where the library databases are.
    fn data_dir(&self) -> &Path;
    /// Whether the folder at `root` is still the selected library.
    fn is_selected(&self, root: &str) -> bool;
    /// Whether the app may read this file.
    fn is_allowed(&self, path: &Path) -> bool;
    /// Held around each catalog write, never while computing.
    fn writing(&self) -> RwLockReadGuard<'_, ()>;
    fn emit(&self, event: Event);
    fn compute(
        &self,
        bytes: &[u8],
        source_name: &str,
        checkpoint: &mut dyn FnMut() -> bool,
    ) -> Result<Option<Value>, String> {
        summarize(bytes, source_name, checkpoint)
    }
}

#[derive(Default)]
struct Slot {
    job: u64,
    active: bool,
    state: Option<State>,
    /// Of the last control applied, since they may arrive out of order.
    seq: u64,
}

#[derive(Clone, Default)]
pub struct Jobs(Arc<(Mutex<Slot>, Condvar)>);

impl Jobs {
    fn lock(&self) -> MutexGuard<'_, Slot> {
        self.0 .0.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Returns the job's id at once. Its events go to `host`, which may get them all, `Done`
    /// included, before this returns.
    pub fn start(
        &self,
        host: impl Host,
        library: Uuid,
        ids: Vec<String>,
        state: State,
    ) -> Result<u64, String> {
        let job = {
            let mut slot = self.lock();
            if slot.active {
                return Err("Analysis is already running".into());
            }
            *slot = Slot {
                job: slot.job + 1,
                active: true,
                state: Some(state),
                seq: 0,
            };
            slot.job
        };
        let jobs = self.clone();
        std::thread::Builder::new()
            .name("analysis".into())
            .spawn(move || {
                let mut run = Run {
                    end: End {
                        jobs,
                        host,
                        failures: Vec::new(),
                        skipped: Vec::new(),
                        error: Some("Analysis stopped unexpectedly".into()),
                    },
                    library,
                    changed: Vec::new(),
                    flushed: None,
                    reported: None,
                };
                run.end.error = run.all(&ids).err();
                run.flush();
            })
            .map_err(|e| {
                self.release();
                e.to_string()
            })?;
        Ok(job)
    }

    pub fn control(&self, job: u64, seq: u64, state: State) {
        let mut slot = self.lock();
        if slot.active && slot.job == job && seq > slot.seq && slot.state != Some(State::Cancel) {
            slot.seq = seq;
            slot.state = Some(state);
            self.0 .1.notify_all();
        }
    }

    /// Ends whatever is running and returns once it can no longer write.
    pub fn cancel_and_wait(&self) {
        let mut slot = self.cancel();
        while slot.active {
            slot = self.0 .1.wait(slot).unwrap_or_else(|e| e.into_inner());
        }
    }

    /// For app exit: a read from a dead network folder must not keep the app open. Ending the
    /// process mid-write is safe, as SQLite rolls it back.
    pub fn cancel_and_wait_up_to(&self, limit: Duration) {
        let slot = self.cancel();
        let _ = self.0 .1.wait_timeout_while(slot, limit, |s| s.active);
    }

    fn cancel(&self) -> MutexGuard<'_, Slot> {
        let mut slot = self.lock();
        slot.state = Some(State::Cancel);
        self.0 .1.notify_all();
        slot
    }

    fn state(&self) -> State {
        self.lock().state.unwrap_or(State::Cancel)
    }

    fn wait_while_held(&self) -> State {
        let mut slot = self.lock();
        while slot.state == Some(State::Hold) {
            slot = self.0 .1.wait(slot).unwrap_or_else(|e| e.into_inner());
        }
        slot.state.unwrap_or(State::Cancel)
    }

    fn release(&self) {
        self.lock().active = false;
        self.0 .1.notify_all();
    }
}

/// Frees the slot and reports the end however the thread leaves, so the app never stays busy.
struct End<H: Host> {
    jobs: Jobs,
    host: H,
    failures: Vec<Failure>,
    skipped: Vec<String>,
    error: Option<String>,
}

impl<H: Host> Drop for End<H> {
    fn drop(&mut self) {
        // Free first: the webview may start the next job as soon as it hears of this one.
        self.jobs.release();
        self.host.emit(Event::Done {
            failures: std::mem::take(&mut self.failures),
            skipped: std::mem::take(&mut self.skipped),
            error: self.error.take(),
        });
    }
}

struct Run<H: Host> {
    end: End<H>,
    library: Uuid,
    changed: Vec<String>,
    flushed: Option<Instant>,
    reported: Option<Instant>,
}

enum Outcome {
    /// The catalog has current stats, saved now or earlier, for the webview to reload.
    Saved,
    /// Nothing to do, or the result is no longer wanted.
    Dropped,
    /// Not read, for the webview to try.
    Skipped,
    Interrupted,
}

impl<H: Host> Run<H> {
    fn all(&mut self, ids: &[String]) -> Result<(), String> {
        let root = library_root(self.end.host.data_dir(), self.library)?;
        for (done, id) in ids.iter().enumerate() {
            loop {
                if self.end.jobs.state() == State::Hold {
                    self.flush();
                }
                if matches!(
                    self.end.jobs.wait_while_held(),
                    State::Finish | State::Cancel
                ) {
                    return Ok(());
                }
                if !self.end.host.is_selected(&root) {
                    return Err("The library folder changed".into());
                }
                match self.one(&root, id, done, ids.len()) {
                    Ok(Outcome::Interrupted) => continue,
                    Ok(Outcome::Saved) => self.changed.push(id.clone()),
                    Ok(Outcome::Skipped) => self.end.skipped.push(id.clone()),
                    Ok(Outcome::Dropped) => {}
                    Err(failure) => self.end.failures.push(failure),
                }
                break;
            }
            if self.changed.len() >= CHANGES_MAX
                || self.flushed.is_none_or(|at| at.elapsed() >= CHANGES_EVERY)
            {
                self.flush();
            }
        }
        Ok(())
    }

    fn flush(&mut self) {
        if !self.changed.is_empty() {
            self.flushed = Some(Instant::now());
            self.end.host.emit(Event::Changed {
                ids: std::mem::take(&mut self.changed),
            });
        }
    }

    fn read(&self, request: Request) -> Result<Value, String> {
        execute(self.end.host.data_dir(), self.library, request)
    }

    fn write(&self, request: Request) -> Result<Value, String> {
        let _writing = self.end.host.writing();
        execute(self.end.host.data_dir(), self.library, request)
    }

    /// False once the game in hand should be dropped. `Finish` lets it complete.
    fn keep_going(&self) -> bool {
        !matches!(self.end.jobs.state(), State::Hold | State::Cancel)
    }

    fn one(&mut self, root: &str, id: &str, done: usize, total: usize) -> Result<Outcome, Failure> {
        let mut name = id.to_owned();
        self.analyze(root, id, &mut name, done, total)
            .map_err(|error| Failure { file: name, error })
    }

    fn analyze(
        &mut self,
        root: &str,
        id: &str,
        name: &mut String,
        done: usize,
        total: usize,
    ) -> Result<Outcome, String> {
        let Some(row) = self
            .read(Request::Get { id: id.to_owned() })?
            .as_array_mut()
            .and_then(Vec::pop)
        else {
            return Ok(Outcome::Dropped);
        };
        let relative = row["sourcePath"].as_str().ok_or("Missing path")?.to_owned();
        *name = relative.rsplit('/').next().unwrap_or(&relative).to_owned();
        if row["analysisVersion"].as_i64() >= Some(ANALYSIS_VERSION) {
            return Ok(Outcome::Saved);
        }
        if self
            .reported
            .is_none_or(|at| at.elapsed() >= PROGRESS_EVERY)
        {
            self.reported = Some(Instant::now());
            self.end.host.emit(Event::Progress {
                done,
                total,
                file: name.clone(),
            });
        }

        let Ok(path) = checked_path(root, &relative) else {
            return Ok(Outcome::Skipped);
        };
        if !self.end.host.is_allowed(&path) {
            return Ok(Outcome::Skipped);
        }
        let bytes = match fs::read(&path) {
            Ok(bytes) => bytes,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
                return Ok(Outcome::Skipped)
            }
            Err(error) => return Err(error.to_string()),
        };
        let hash = format!("{:x}", Sha256::digest(&bytes));
        if row["contentHash"] != hash.as_str() {
            return Ok(Outcome::Skipped);
        }
        if !self.keep_going() {
            return Ok(Outcome::Interrupted);
        }

        let ticket = match self.write(Request::BeginAnalysis {
            id: id.to_owned(),
            hash,
            version: ANALYSIS_VERSION,
        }) {
            Ok(value) => value
                .as_str()
                .and_then(|t| Uuid::parse_str(t).ok())
                .ok_or("Invalid analysis ticket")?,
            Err(error) if error == ANALYSIS_NOT_NEEDED => return Ok(Outcome::Dropped),
            Err(error) => return Err(error),
        };
        let result = self.finish(ticket, row, &bytes, name);
        if !matches!(result, Ok(Outcome::Saved)) {
            // Earlier stats stay as they were.
            let _ = self.write(Request::CancelAnalysis { ticket });
        }
        result
    }

    fn finish(
        &self,
        ticket: Uuid,
        mut row: Value,
        bytes: &[u8],
        name: &str,
    ) -> Result<Outcome, String> {
        if !self.keep_going() {
            return Ok(Outcome::Interrupted);
        }
        let summary = catch_unwind(AssertUnwindSafe(|| {
            self.end
                .host
                .compute(bytes, name, &mut || self.keep_going())
        }))
        .map_err(|_| "The analyzer crashed on this replay")??;
        let Some(summary) = summary else {
            return Ok(Outcome::Interrupted);
        };
        if summary["id"] != row["id"] {
            return Err("The replay no longer matches its library entry".into());
        }
        if !self.keep_going() {
            return Ok(Outcome::Interrupted);
        }
        row["analysisVersion"] = json!(ANALYSIS_VERSION);
        row["summary"] = summary;
        match self.write(Request::FinishAnalysis { ticket, game: row }) {
            Ok(_) => Ok(Outcome::Saved),
            Err(error) if error == ANALYSIS_NOT_WANTED => Ok(Outcome::Dropped),
            Err(error) => Err(error),
        }
    }
}
