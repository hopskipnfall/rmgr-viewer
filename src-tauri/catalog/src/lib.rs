//! Storage for one desktop library. The caller supplies an app-owned parent
//! directory. The caller cannot choose the database path.
use rusqlite::{params, Connection, OpenFlags, OptionalExtension, TransactionBehavior};
use serde::Deserialize;
use serde_json::{json, Value};
use std::path::Path;
use uuid::Uuid;

const VERSION: i64 = 1;
const SCHEMA: &str = include_str!("schema.sql");

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "camelCase", deny_unknown_fields)]
pub enum Request {
    Create,
    Publish {
        root: String,
        games: usize,
        annotations: usize,
        recovery: String,
    },
    Page {
        after: Option<String>,
    },
    Get {
        id: String,
    },
    ByPath {
        path: String,
    },
    Put {
        games: Vec<Value>,
    },
    Delete {
        id: String,
    },
    Clear,
    ReadAnnotations,
    ReadRecovery,
    EditAnnotations {
        changes: Vec<Change>,
    },
    BeginAnalysis {
        id: String,
        hash: String,
        version: i64,
    },
    FinishAnalysis {
        ticket: Uuid,
        game: Value,
    },
    CancelAnalysis {
        ticket: Uuid,
    },
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Change {
    kind: Kind,
    key: String,
    // null removes this key. Other keys never change as a side effect.
    value: Value,
}

#[derive(Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase")]
enum Kind {
    Identity,
    Notes,
    SessionComments,
    MatchupComments,
    VideoLinks,
    PerspectiveOverrides,
    Pins,
    Practice,
}

type Result<T> = std::result::Result<T, String>;
fn message(err: impl std::fmt::Display) -> String {
    err.to_string()
}

/// An absent binding means the legacy writer is still authoritative.
/// Never treat a registry error as an invitation to initialize another writer.
pub fn lookup(parent: &Path, root: String) -> Result<Option<String>> {
    let path = parent.join("registry.sqlite3");
    if !path.try_exists().map_err(message)? {
        return Ok(None);
    }
    let db =
        Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY).map_err(message)?;
    db.query_row("SELECT library FROM roots WHERE root=?", [root], |row| {
        row.get(0)
    })
    .optional()
    .map_err(message)
}

pub fn execute(parent: &Path, library: Uuid, request: Request) -> Result<Value> {
    let path = parent.join(format!("{library}.sqlite3"));
    if matches!(request, Request::Create) {
        std::fs::create_dir_all(parent).map_err(message)?;
        // An explicit create must never initialize an existing or newer file.
        std::fs::File::create_new(&path).map_err(message)?;
        let mut db = Connection::open(&path).map_err(message)?;
        let tx = db.transaction().map_err(message)?;
        tx.execute_batch(SCHEMA).map_err(message)?;
        tx.pragma_update(None, "user_version", VERSION)
            .map_err(message)?;
        tx.commit().map_err(message)?;
        return Ok(Value::Null);
    }
    let mut db =
        Connection::open_with_flags(&path, OpenFlags::SQLITE_OPEN_READ_WRITE).map_err(message)?;
    db.pragma_update(None, "foreign_keys", true)
        .map_err(message)?;
    let read = matches!(
        request,
        Request::Get { .. }
            | Request::Page { .. }
            | Request::ByPath { .. }
            | Request::ReadRecovery
            | Request::ReadAnnotations
    );
    let tx = db
        .transaction_with_behavior(if read {
            TransactionBehavior::Deferred
        } else {
            TransactionBehavior::Immediate
        })
        .map_err(message)?;
    let version: i64 = tx
        .pragma_query_value(None, "user_version", |r| r.get(0))
        .map_err(message)?;
    if version != VERSION {
        return Err(format!("Unsupported library schema {version}"));
    }
    if let Request::Publish {
        root,
        games,
        annotations,
        recovery,
    } = request
    {
        if root.is_empty() {
            return Err("Missing library folder".into());
        }
        let counts: (usize, usize) = tx
            .query_row(
                "SELECT (SELECT count(*) FROM catalog), (SELECT count(*) FROM annotations)",
                [],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .map_err(message)?;
        if counts != (games, annotations) {
            return Err("Migration count mismatch".into());
        }
        tx.execute_batch(
            "CREATE TABLE recovery (snapshot TEXT NOT NULL CHECK(json_valid(snapshot))) STRICT;",
        )
        .map_err(message)?;
        tx.execute("INSERT INTO recovery VALUES (?)", [recovery])
            .map_err(message)?;
        tx.commit().map_err(message)?;
        db.close().map_err(|(_, err)| message(err))?;
        let checked = Connection::open_with_flags(&path, OpenFlags::SQLITE_OPEN_READ_ONLY)
            .map_err(message)?;
        let status: String = checked
            .query_row("PRAGMA integrity_check", [], |r| r.get(0))
            .map_err(message)?;
        if status != "ok"
            || checked
                .prepare("PRAGMA foreign_key_check")
                .map_err(message)?
                .exists([])
                .map_err(message)?
        {
            return Err("Library failed integrity check".into());
        }
        checked.close().map_err(|(_, err)| message(err))?;
        // Publishing the pointer is the final operation. Duplicate roots cannot replace a library.
        let registry = Connection::open(parent.join("registry.sqlite3")).map_err(message)?;
        registry
            .execute_batch(
                "CREATE TABLE IF NOT EXISTS roots (
            root TEXT PRIMARY KEY, library TEXT UNIQUE NOT NULL
        ) STRICT;",
            )
            .map_err(message)?;
        registry
            .execute(
                "INSERT INTO roots VALUES (?,?)",
                params![root, library.to_string()],
            )
            .map_err(message)?;
        return Ok(Value::Null);
    }
    let result = run(&tx, request)?;
    tx.commit().map_err(message)?;
    Ok(result)
}

fn run(db: &Connection, request: Request) -> Result<Value> {
    use Request::*;
    match request {
        Create | Publish { .. } => unreachable!(),
        Page { after } => {
            return rows(
                db,
                "SELECT game FROM catalog WHERE id > ? ORDER BY id LIMIT 128",
                &after.unwrap_or_default(),
            )
        }
        Get { id } => return rows(db, "SELECT game FROM catalog WHERE id=?", &id),
        ByPath { path } => {
            return rows(
                db,
                "SELECT game FROM catalog WHERE path=? ORDER BY id",
                &path,
            )
        }
        Put { games } => {
            for game in games {
                put(db, game)?;
            }
        }
        Delete { id } => {
            db.execute("DELETE FROM recordings WHERE id=?", [id])
                .map_err(message)?;
        }
        Clear => {
            db.execute("DELETE FROM recordings", []).map_err(message)?;
        }
        ReadRecovery => {
            let snapshot: String = db
                .query_row("SELECT snapshot FROM recovery", [], |r| r.get(0))
                .map_err(message)?;
            return Ok(Value::String(snapshot));
        }
        ReadAnnotations => {
            let mut stmt = db
                .prepare("SELECT kind, key, value FROM annotations ORDER BY kind, key")
                .map_err(message)?;
            let items = stmt
                .query_map([], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                    ))
                })
                .map_err(message)?;
            let mut result = Vec::new();
            for item in items {
                let (kind, key, raw) = item.map_err(message)?;
                let value: Value = serde_json::from_str(&raw).map_err(message)?;
                result.push(json!({"kind":kind,"key":key,"value":value}));
            }
            return Ok(Value::Array(result));
        }
        EditAnnotations { changes } => {
            for Change { kind, key, value } in changes {
                let kind = serde_json::to_value(kind).map_err(message)?;
                let kind = kind.as_str().ok_or("Invalid annotation kind")?;
                if value.is_null() {
                    db.execute(
                        "DELETE FROM annotations WHERE kind=? AND key=?",
                        [kind, &key],
                    )
                    .map_err(message)?;
                } else {
                    db.execute(
                        "INSERT OR REPLACE INTO annotations VALUES(?,?,?)",
                        params![kind, key, value.to_string()],
                    )
                    .map_err(message)?;
                }
            }
        }
        BeginAnalysis { id, hash, version } => {
            let ticket = Uuid::new_v4().to_string();
            let n = db
                .execute(
                    "INSERT OR REPLACE INTO jobs(id,hash,version,ticket)
                SELECT id, hash, ?1, ?2 FROM recordings WHERE id=?3 AND hash=?4 AND version < ?1",
                    params![version, ticket, id, hash],
                )
                .map_err(message)?;
            if n == 0 {
                return Err("Recording or analysis version changed".into());
            }
            return Ok(Value::String(ticket));
        }
        CancelAnalysis { ticket } => {
            db.execute("DELETE FROM jobs WHERE ticket=?", [ticket.to_string()])
                .map_err(message)?;
        }
        FinishAnalysis { ticket, game } => {
            let id = game["id"].as_str().ok_or("Missing recording id")?;
            let hash = game["contentHash"].as_str().ok_or("Missing hash")?;
            let version = game["analysisVersion"]
                .as_i64()
                .ok_or("Missing analysis version")?;
            if game["summary"]["id"] != id {
                return Err("Summary id mismatch".into());
            }
            let current: Option<String> = db
                .query_row(
                    "SELECT game FROM catalog JOIN jobs USING(id)
                 WHERE ticket=? AND id=? AND jobs.hash=? AND jobs.version=?",
                    params![ticket.to_string(), id, hash, version],
                    |row| row.get(0),
                )
                .optional()
                .map_err(message)?;
            let mut row: Value =
                serde_json::from_str(&current.ok_or("Analysis no longer requested")?)
                    .map_err(message)?;
            // A move or user edit during analysis wins over the worker's copy.
            row["analysisVersion"] = json!(version);
            let name = row["summary"]["sourceName"].take();
            row["summary"] = game["summary"].clone();
            row["summary"]["sourceName"] = name;
            put(db, row)?;
        }
    }
    Ok(Value::Null)
}

fn rows(db: &Connection, sql: &str, param: &str) -> Result<Value> {
    let mut stmt = db.prepare(sql).map_err(message)?;
    let mut out = Vec::new();
    for raw in stmt
        .query_map([param], |r| r.get::<_, String>(0))
        .map_err(message)?
    {
        out.push(serde_json::from_str(&raw.map_err(message)?).map_err(message)?);
    }
    Ok(Value::Array(out))
}

fn put(db: &Connection, mut game: Value) -> Result<()> {
    let stats = game["summary"]
        .as_object_mut()
        .and_then(|s| s.remove("statsByPort"))
        .filter(Value::is_object)
        .ok_or("Invalid stats")?;
    let id = game["id"]
        .as_str()
        .filter(|s| !s.is_empty())
        .ok_or("Invalid recording id")?;
    if game["summary"]["id"] != id {
        return Err("Summary id mismatch".into());
    }
    let version = game["analysisVersion"]
        .as_i64()
        .ok_or("Invalid analysis version")?;
    let hash = game["contentHash"]
        .as_str()
        .filter(|s| !s.is_empty())
        .ok_or("Missing hash")?;
    let path = game["sourcePath"].as_str().ok_or("Missing path")?;
    let changed = db
        .execute(
            "INSERT INTO recordings(id,path,hash,version,metadata) VALUES(?,?,?,?,?)
         ON CONFLICT(id) DO UPDATE SET
            path=excluded.path, hash=excluded.hash,
            version=excluded.version, metadata=excluded.metadata
         WHERE hash<>excluded.hash OR version<=excluded.version",
            params![id, path, hash, version, game.to_string()],
        )
        .map_err(message)?;
    if changed == 0 {
        return Err("A newer analysis is already available".into());
    }
    db.execute(
        "DELETE FROM jobs WHERE id=? AND (hash<>? OR version<=?)",
        params![id, hash, version],
    )
    .map_err(message)?;
    db.execute(
        "DELETE FROM analysis WHERE id=? AND hash<>?",
        params![id, hash],
    )
    .map_err(message)?;
    if version >= 0 {
        db.execute(
            "INSERT OR REPLACE INTO analysis VALUES(?,?,?,?)",
            params![id, hash, version, stats.to_string()],
        )
        .map_err(message)?;
    } else if stats != json!({}) {
        return Err("Unanalyzed game has counters".into());
    }
    Ok(())
}
