use super::*;
use sha2::{Digest, Sha256};
use std::fs;

pub fn trash_recording(
    parent: &Path,
    library: Uuid,
    id: &str,
    archive: bool,
    confirm: impl FnOnce(&str, &Path) -> Result<bool>,
) -> Result<bool> {
    recycle(parent, library, id, archive, confirm, |path| {
        trash::delete(path).map_err(message)
    })
}

/// The folder a library was opened for.
pub fn library_root(parent: &Path, library: Uuid) -> Result<String> {
    let registry = Connection::open_with_flags(
        parent.join("registry.sqlite3"),
        OpenFlags::SQLITE_OPEN_READ_ONLY,
    )
    .map_err(message)?;
    registry
        .query_row(
            "SELECT root FROM roots WHERE library=?",
            [library.to_string()],
            |row| row.get(0),
        )
        .map_err(message)
}

/// Resolves a recording inside `root`, refusing links and anything that escapes it.
pub fn checked_path(root: &str, relative: &str) -> Result<std::path::PathBuf> {
    let mut path = Path::new(root).to_path_buf();
    if !path.is_absolute()
        || relative.contains(['\\', ':'])
        || !relative.to_ascii_lowercase().ends_with(".rmgr")
    {
        return Err("Invalid replay path".into());
    }
    for part in relative.split('/') {
        if matches!(part, "" | "." | "..") {
            return Err("Invalid replay path".into());
        }
        path.push(part);
        if fs::symlink_metadata(&path).map_err(message)?.is_symlink() {
            return Err("Linked recordings are not supported".into());
        }
    }
    if !path.is_file()
        || !path
            .canonicalize()
            .map_err(message)?
            .starts_with(fs::canonicalize(root).map_err(message)?)
    {
        return Err("Recording outside library".into());
    }
    Ok(path)
}

fn recycle(
    parent: &Path,
    library: Uuid,
    id: &str,
    archive: bool,
    confirm: impl FnOnce(&str, &Path) -> Result<bool>,
    move_file: impl FnOnce(&Path) -> Result<()>,
) -> Result<bool> {
    let root = library_root(parent, library)?;
    let mut db = Connection::open_with_flags(
        parent.join(format!("{library}.sqlite3")),
        OpenFlags::SQLITE_OPEN_READ_WRITE,
    )
    .map_err(message)?;
    let lookup = |db: &Connection| -> Result<(String, String)> {
        let version: i64 = db
            .pragma_query_value(None, "user_version", |r| r.get(0))
            .map_err(message)?;
        if version != VERSION {
            return Err("Unsupported library schema".into());
        }
        let (path, hash, has_stats): (String, String, bool) = db
            .query_row(
                "SELECT path, hash, EXISTS(SELECT 1 FROM json_each(counters))
             FROM recordings LEFT JOIN analysis USING(id, hash, version) WHERE id=?",
                [id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .map_err(message)?;
        if archive && !has_stats {
            return Err("Analyze this replay before archiving it.".into());
        }
        Ok((path, hash))
    };
    let snapshot = lookup(&db)?;
    let path = checked_path(&root, &snapshot.0)?;
    // No write lock while the native dialog is open.
    if !confirm(&root, &path)? {
        return Ok(false);
    }
    let tx = db
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(message)?;
    if lookup(&tx)? != snapshot {
        return Err("Library changed. Try again.".into());
    }
    checked_path(&root, &snapshot.0)?;
    let mut digest = Sha256::new();
    std::io::copy(&mut fs::File::open(&path).map_err(message)?, &mut digest).map_err(message)?;
    if format!("{:x}", digest.finalize()) != snapshot.1 {
        return Err("Replay changed on disk. Rescan before trying again.".into());
    }
    let kind = if archive { "archived" } else { "removed" };
    tx.execute(
        "INSERT OR REPLACE INTO annotations VALUES(?,?,?)",
        params![kind, id, json!(snapshot.0).to_string()],
    )
    .map_err(message)?;
    move_file(&path)?;
    tx.commit().map_err(message)?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn archive_is_confirmed_verified_and_survives_rebuild() {
        let root = std::env::temp_dir().join(Uuid::new_v4().to_string());
        let parent = root.join("data");
        let library = open_library(&parent, root.to_str().unwrap().to_owned()).unwrap();
        let path = root.join("game.rmgr");
        fs::write(&path, b"original").unwrap();
        let run =
            |request| execute(&parent, library, serde_json::from_value(request).unwrap()).unwrap();
        let put_game = |stats: Value| {
            run(
                json!({"op":"put","games":[{"id":"g","sourcePath":"game.rmgr","contentHash":format!("{:x}",Sha256::digest(b"original")),"analysisVersion":24,"summary":{"id":"g","statsByPort":stats}}]}),
            )
        };
        put_game(json!({}));
        assert!(recycle(&parent, library, "g", true, |_, _| panic!(), |_| panic!()).is_err());
        put_game(json!({"0":{"hits":5}}));
        assert!(!recycle(&parent, library, "g", true, |_, _| Ok(false), |_| panic!()).unwrap());
        assert!(recycle(
            &parent,
            library,
            "g",
            true,
            |_, p| {
                fs::write(p, b"changed").unwrap();
                Ok(true)
            },
            |_| panic!()
        )
        .is_err());
        fs::write(&path, b"original").unwrap();
        assert!(recycle(
            &parent,
            library,
            "g",
            false,
            |_, _| Ok(true),
            |_| Err("No trash".into())
        )
        .is_err());
        assert_eq!(run(json!({"op":"readAnnotations"})), json!([]));
        assert!(recycle(
            &parent,
            library,
            "g",
            true,
            |_, p| Ok(p == path),
            |p| fs::rename(p, root.join("trash")).map_err(message)
        )
        .unwrap());
        run(json!({"op":"clear"}));
        assert_eq!(
            run(json!({"op":"get","id":"g"}))[0]["summary"]["statsByPort"]["0"]["hits"],
            5
        );
        assert_eq!(run(json!({"op":"readAnnotations"}))[0]["kind"], "archived");
        for bad in ["../game.rmgr", "/game.rmgr", "..\\file.rmgr", "trash"] {
            assert!(checked_path(root.to_str().unwrap(), bad).is_err());
        }
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(root.join("trash"), &path).unwrap();
            assert!(checked_path(root.to_str().unwrap(), "game.rmgr").is_err());
        }
        fs::remove_dir_all(root).unwrap();
    }
}
