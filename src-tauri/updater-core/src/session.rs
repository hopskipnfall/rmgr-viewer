//! What the updater knows and what may happen next. The app holds one of these behind a lock.
//! Times are milliseconds since the epoch.
use crate::{is_newer, Delivery, Edition, Outcome, Version};
use serde::{Deserialize, Serialize};

const DAY: u64 = 24 * 60 * 60 * 1000;

/// Everything that outlives a restart.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Prefs {
    pub automatic: bool,
    /// Any check, successful or not. Limits automatic checks to one a day.
    pub last_attempt: Option<u64>,
    /// The last check that got a valid answer. Once set, a 404 is a failure.
    pub last_success: Option<u64>,
    deferred: Option<Deferred>,
    /// The newest release seen, so the indicator survives a restart.
    available: Option<Known>,
}

impl Default for Prefs {
    fn default() -> Self {
        Prefs {
            automatic: true,
            last_attempt: None,
            last_success: None,
            deferred: None,
            available: None,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct Deferred {
    version: String,
    until: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct Known {
    version: String,
    notes: String,
}

/// A check's answer without the plugin handle.
pub enum Finding {
    UpToDate,
    Available { version: Version, notes: String },
    NotFound,
    Offline,
    Failed,
}

impl<U> Outcome<U> {
    pub fn split(self) -> (Finding, Option<U>) {
        match self {
            Outcome::UpToDate => (Finding::UpToDate, None),
            Outcome::Available {
                version,
                notes,
                update,
            } => (Finding::Available { version, notes }, update),
            Outcome::NotFound => (Finding::NotFound, None),
            Outcome::Offline => (Finding::Offline, None),
            Outcome::Failed => (Finding::Failed, None),
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Activity {
    Idle,
    Checking,
    Downloading { received: u64, total: Option<u64> },
    Installing,
}

/// The result of the last thing the user (or a successful automatic check) did.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Notice {
    UpToDate,
    NoRelease,
    CheckFailed,
    Offline,
    Cancelled,
    DownloadFailed,
    InstallFailed,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Refused {
    Disabled,
    Playing,
    Busy,
    NotDue,
    /// The offer the user saw has been replaced.
    Stale,
    Manual,
    NotReady,
    NotApproved,
}

#[derive(Clone, Debug, Serialize)]
pub struct Offer {
    /// Names what the user saw, so a later command cannot act on something else.
    pub id: u64,
    pub version: String,
    pub notes: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub edition: Edition,
    pub version: String,
    pub enabled: bool,
    pub delivery: Delivery,
    pub automatic: bool,
    pub last_checked: Option<u64>,
    pub activity: Activity,
    pub notice: Option<Notice>,
    pub offer: Option<Offer>,
    /// The offered update has been downloaded and verified.
    pub ready: bool,
    pub indicator: bool,
}

pub struct Session {
    edition: Edition,
    current: String,
    delivery: Delivery,
    enabled: bool,
    prefs: Prefs,
    activity: Activity,
    notice: Option<Notice>,
    offer_id: u64,
    token: u64,
    ready: bool,
    approved: bool,
    playing: bool,
}

impl Session {
    pub fn new(
        edition: Edition,
        current: &str,
        delivery: Delivery,
        enabled: bool,
        mut prefs: Prefs,
    ) -> Self {
        if prefs
            .available
            .as_ref()
            .is_some_and(|known| !is_newer(&known.version, edition, current))
        {
            prefs.available = None;
        }
        Session {
            edition,
            current: current.into(),
            delivery,
            enabled,
            prefs,
            activity: Activity::Idle,
            notice: None,
            offer_id: 1,
            token: 0,
            ready: false,
            approved: false,
            playing: false,
        }
    }

    pub fn prefs(&self) -> &Prefs {
        &self.prefs
    }

    pub fn snapshot(&self, now: u64) -> Snapshot {
        let offer = self
            .prefs
            .available
            .as_ref()
            .filter(|_| self.enabled)
            .map(|known| Offer {
                id: self.offer_id,
                version: known.version.clone(),
                notes: known.notes.clone(),
            });
        let indicator = offer.as_ref().is_some_and(|offer| {
            !self
                .prefs
                .deferred
                .as_ref()
                .is_some_and(|d| d.version == offer.version && now < d.until)
        });
        Snapshot {
            edition: self.edition,
            version: self.current.clone(),
            enabled: self.enabled,
            delivery: self.delivery,
            automatic: self.prefs.automatic,
            last_checked: self.prefs.last_success,
            activity: self.activity,
            notice: self.notice,
            offer,
            ready: self.ready,
            indicator,
        }
    }

    pub fn set_automatic(&mut self, automatic: bool) {
        self.prefs.automatic = automatic;
    }

    pub fn defer(&mut self, now: u64) {
        if let Some(known) = &self.prefs.available {
            self.prefs.deferred = Some(Deferred {
                version: known.version.clone(),
                until: now + DAY,
            });
        }
    }

    /// Returns true when a running download has to be aborted.
    pub fn set_playback(&mut self, active: bool) -> bool {
        self.playing = active;
        if !active {
            return false;
        }
        self.approved = false;
        self.cancel()
    }

    /// Withdraws an unused approval too. Returns true when there was a download to abort.
    pub fn cancel(&mut self) -> bool {
        self.approved = false;
        if !matches!(self.activity, Activity::Downloading { .. }) {
            return false;
        }
        self.token += 1;
        self.activity = Activity::Idle;
        self.notice = Some(Notice::Cancelled);
        true
    }

    fn usable(&self) -> Result<(), Refused> {
        if !self.enabled {
            Err(Refused::Disabled)
        } else if self.activity != Activity::Idle {
            Err(Refused::Busy)
        } else {
            Ok(())
        }
    }

    pub fn begin_check(&mut self, manual: bool, now: u64) -> Result<(), Refused> {
        self.usable()?;
        if !manual {
            if self.playing {
                return Err(Refused::Playing);
            }
            // An attempt dated in the future means the clock moved back.
            let recent = self
                .prefs
                .last_attempt
                .is_some_and(|last| last <= now && now - last < DAY);
            if !self.prefs.automatic || recent {
                return Err(Refused::NotDue);
            }
        }
        self.prefs.last_attempt = Some(now);
        self.activity = Activity::Checking;
        self.notice = None;
        Ok(())
    }

    /// An automatic check that fails says nothing.
    pub fn finish_check(&mut self, finding: Finding, manual: bool, now: u64) {
        self.activity = Activity::Idle;
        let failure = match finding {
            Finding::UpToDate => {
                self.prefs.last_success = Some(now);
                self.replace_offer(None);
                self.notice = Some(Notice::UpToDate);
                return;
            }
            Finding::Available { version, notes } => {
                self.prefs.last_success = Some(now);
                self.replace_offer(Some(Known {
                    version: version.to_string(),
                    notes,
                }));
                return;
            }
            Finding::NotFound if self.prefs.last_success.is_none() => Notice::NoRelease,
            Finding::NotFound | Finding::Failed => Notice::CheckFailed,
            Finding::Offline => Notice::Offline,
        };
        self.notice = manual.then_some(failure);
    }

    fn replace_offer(&mut self, offer: Option<Known>) {
        let version = |known: &Option<Known>| known.as_ref().map(|k| k.version.clone());
        if version(&offer) != version(&self.prefs.available) {
            self.offer_id += 1;
            self.ready = false;
            self.approved = false;
        }
        self.prefs.available = offer;
    }

    fn offered(&self, id: u64) -> Result<(), Refused> {
        if self.prefs.available.is_none() || id != self.offer_id {
            Err(Refused::Stale)
        } else if self.delivery == Delivery::Manual {
            Err(Refused::Manual)
        } else if self.playing {
            Err(Refused::Playing)
        } else {
            Ok(())
        }
    }

    /// Returns a token that the download's progress and completion must present.
    pub fn begin_download(&mut self, id: u64) -> Result<u64, Refused> {
        self.usable()?;
        self.offered(id)?;
        self.ready = false;
        self.approved = false;
        self.token += 1;
        self.notice = None;
        self.activity = Activity::Downloading {
            received: 0,
            total: None,
        };
        Ok(self.token)
    }

    pub fn progress(&mut self, token: u64, received: u64, total: Option<u64>) {
        if token == self.token && matches!(self.activity, Activity::Downloading { .. }) {
            self.activity = Activity::Downloading { received, total };
        }
    }

    /// `verified` means the bytes arrived and their signature checked out. Returns false when
    /// the download was cancelled meanwhile and the bytes must be dropped.
    pub fn finish_download(&mut self, token: u64, verified: bool) -> bool {
        if token != self.token || !matches!(self.activity, Activity::Downloading { .. }) {
            return false;
        }
        self.activity = Activity::Idle;
        self.ready = verified;
        self.notice = (!verified).then_some(Notice::DownloadFailed);
        verified
    }

    /// The user said "Install and restart" to this offer.
    pub fn approve(&mut self, id: u64) -> Result<(), Refused> {
        self.usable()?;
        self.offered(id)?;
        if !self.ready {
            return Err(Refused::NotReady);
        }
        self.approved = true;
        self.notice = None;
        Ok(())
    }

    /// Uses up the approval.
    pub fn begin_install(&mut self, id: u64) -> Result<(), Refused> {
        self.usable()?;
        self.offered(id)?;
        if !self.ready {
            return Err(Refused::NotReady);
        }
        if !std::mem::take(&mut self.approved) {
            return Err(Refused::NotApproved);
        }
        self.activity = Activity::Installing;
        Ok(())
    }

    pub fn install_failed(&mut self) {
        self.activity = Activity::Idle;
        self.notice = Some(Notice::InstallFailed);
    }
}
