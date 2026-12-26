use rmgr_catalog::{execute, Request};
use serde_json::{json, Value};
use std::path::PathBuf;
use uuid::Uuid;

struct Library(PathBuf, Uuid);
impl Library {
    fn new() -> Self {
        let id = Uuid::new_v4();
        let library = Self(std::env::temp_dir().join(format!("rmgr-test-{id}")), id);
        library.run(json!({"op":"create"}));
        library
    }
    fn call(&self, request: Value) -> Result<Value, String> {
        execute(
            &self.0,
            self.1,
            serde_json::from_value::<Request>(request).unwrap(),
        )
    }
    fn run(&self, request: Value) -> Value {
        self.call(request).unwrap()
    }
    fn put(&self, game: Value) {
        self.run(json!({"op":"put","games":[game]}));
    }
    fn get(&self) -> Value {
        self.run(json!({"op":"get","id":"a"}))[0].clone()
    }
    fn begin(&self) -> Value {
        self.run(json!({"op":"beginAnalysis","id":"a","hash":"hash","version":20}))
    }
}
impl Drop for Library {
    fn drop(&mut self) {
        std::fs::remove_dir_all(&self.0).unwrap();
    }
}

fn game(id: &str) -> Value {
    json!({
        "id":id, "contentHash":"hash", "sourcePath":"same.rmgr",
        "formatVersion":7, "recorderSchemaVersion":2, "size":12, "lastModified":1234,
        "manualPerspectivePort":1, "analysisVersion":19,
        "summary":{
            "id":id, "stageId":6, "sourceName":"same.rmgr",
            "recordedAt":"2026-01-01T00:00:00.000Z", "frameCount":3600,
            "isComplete":true, "ports":[], "statsByPort":{"1":{"openingsWon":3}}
        }
    })
}

#[test]
fn library_id_isolates_identical_paths_and_survives_reopen() {
    let lib = Library::new();
    lib.put(game("a"));
    let other = Uuid::new_v4();
    assert!(execute(&lib.0, other, Request::Page { after: None }).is_err());
    execute(&lib.0, other, Request::Create).unwrap();
    assert_eq!(
        execute(
            &lib.0,
            other,
            Request::ByPath {
                path: "same.rmgr".into()
            }
        )
        .unwrap(),
        json!([])
    );
    assert_eq!(
        lib.run(json!({"op":"byPath","path":"same.rmgr"})),
        json!([game("a")])
    );
    assert!(lib.call(json!({"op":"create"})).is_err());
}

#[test]
fn bound_pages_and_atomic_batches() {
    let lib = Library::new();
    let games: Vec<Value> = (0..130).map(|n| game(&format!("{n:03}"))).collect();
    lib.run(json!({"op":"put","games":games}));
    assert_eq!(lib.run(json!({"op":"page"})), json!(games[..128]));
    assert_eq!(
        lib.run(json!({"op":"page","after":"127"})),
        json!(games[128..])
    );
    let mut invalid = game("b");
    invalid["summary"]["id"] = json!("a");
    assert!(lib
        .call(json!({"op":"put","games":[game("a"),invalid]}))
        .is_err());
    assert_eq!(lib.get(), Value::Null);
}

#[test]
fn reindexing_and_clearing_cannot_remove_user_data() {
    let lib = Library::new();
    let mut row = game("a");
    row["analysisVersion"] = json!(-1);
    row["summary"]["statsByPort"] = json!({});
    lib.put(row.clone());
    assert_eq!(lib.get(), row);
    let changes = json!([
        {"kind":"notes","key":"a","value":[{"frame":123,"text":"メモ"}]},
        {"kind":"perspectiveOverrides","key":"a","value":0},
        {"kind":"playerNames","key":"","value":{"aliases":{"nue":"Nue"},"overrides":{"a":{"0":"Nue"}}}}
    ]);
    lib.run(json!({"op":"editAnnotations","changes":changes}));
    lib.run(json!({"op":"delete","id":"a"}));
    lib.put(game("a"));
    lib.run(json!({"op":"clear"}));
    assert_eq!(lib.get(), Value::Null);
    assert_eq!(lib.run(json!({"op":"readAnnotations"})), changes);
    lib.run(json!({"op":"editAnnotations","changes":[{"kind":"notes","key":"a","value":null}]}));
    assert_eq!(
        lib.run(json!({"op":"readAnnotations"})),
        json!([changes[1], changes[2]])
    );
}

#[test]
fn perspective_edits_update_rows_and_annotations_atomically_with_reindexing() {
    let lib = Library::new();
    let stale = game("a");
    lib.put(stale.clone());
    lib.run(json!({"op":"editAnnotations","changes":[
        {"kind":"perspectiveOverrides","key":"a","value":0},
        {"kind":"perspectiveOverrides","key":"hash","value":1},
    ]}));

    assert!(lib
        .call(json!({"op":"setPerspectives","changes":[
            ["a","neither"], ["b","invalid"]
        ]}))
        .is_err());
    assert_eq!(lib.get()["manualPerspectivePort"], 1);
    assert_eq!(
        lib.run(json!({"op":"readAnnotations"}))
            .as_array()
            .unwrap()
            .len(),
        2
    );

    assert_eq!(
        lib.run(json!({"op":"setPerspectives","changes":[["a","neither"]]})),
        json!(["hash"])
    );
    assert_eq!(lib.get()["manualPerspectivePort"], "neither");
    assert_eq!(
        lib.run(json!({"op":"readAnnotations"})),
        json!([
            {"kind":"perspectiveOverrides","key":"a","value":"neither"}
        ])
    );

    let mut reindexed = stale.clone();
    reindexed["contentHash"] = json!("updated-hash");
    lib.run(json!({"op":"put","games":[reindexed],"preservePerspectives":true}));
    assert_eq!(lib.get()["manualPerspectivePort"], "neither");
    lib.run(json!({"op":"editAnnotations","changes":[
        {"kind":"perspectiveOverrides","key":"updated-hash","value":0},
    ]}));
    lib.run(json!({"op":"setPerspectives","changes":[["a",null]]}));
    lib.run(json!({"op":"put","games":[stale],"preservePerspectives":true}));
    assert_eq!(lib.get()["manualPerspectivePort"], Value::Null);
    assert_eq!(lib.run(json!({"op":"readAnnotations"})), json!([]));

    lib.run(json!({"op":"put","games":[stale],"preservePerspectives":false}));
    assert_eq!(lib.get()["manualPerspectivePort"], 1);
}

#[test]
fn reject_cancelled_superseded_or_changed_inputs_and_preserve_prior_stats() {
    let lib = Library::new();
    let original = game("a");
    lib.put(original.clone());
    let mut updated = original.clone();
    updated["summary"]["romRegion"] = json!("J");
    updated["analysisVersion"] = json!(20);
    updated["summary"]["statsByPort"]["1"]["openingsWon"] = json!(4);
    let finish =
        |ticket: Value| lib.call(json!({"op":"finishAnalysis","game":updated,"ticket":ticket}));
    let first = lib.begin();
    let second = lib.begin();
    assert!(finish(first).is_err());
    lib.run(json!({"op":"cancelAnalysis","ticket":second}));
    assert!(finish(second).is_err());
    assert_eq!(lib.get(), original);
    let third = lib.begin();
    let mut changed = original.clone();
    changed["contentHash"] = json!("replacement");
    lib.put(changed.clone());
    assert!(finish(third).is_err());
    assert_eq!(lib.get(), changed);
    lib.put(original.clone());
    let last = lib.begin();
    let mut moved = original;
    moved["summary"]["sourceName"] = json!("new.rmgr");
    moved["sourcePath"] = json!("new.rmgr");
    moved["manualPerspectivePort"] = json!(0);
    lib.put(moved.clone());
    finish(last.clone()).unwrap();
    assert!(finish(last).is_err());
    assert!(lib.call(json!({"op":"put","games":[moved]})).is_err());
    let actual = lib.get();
    assert_eq!(actual["sourcePath"], moved["sourcePath"]);
    assert_eq!(actual["manualPerspectivePort"], 0);
    updated["summary"]["sourceName"] = json!("new.rmgr");
    assert_eq!(actual["summary"], updated["summary"]);
    assert_eq!(actual["analysisVersion"], 20);
}

#[test]
fn rejects_unknown_schema_without_rewriting_it() {
    let lib = Library::new();
    let path = lib.0.join(format!("{}.sqlite3", lib.1));
    rusqlite::Connection::open(&path)
        .unwrap()
        .pragma_update(None, "user_version", 999)
        .unwrap();
    let before = std::fs::read(&path).unwrap();
    assert!(lib.call(json!({"op":"clear"})).unwrap_err().contains("999"));
    assert_eq!(std::fs::read(path).unwrap(), before);
}

#[test]
fn round_trip_bundled_serialized_game_summaries() {
    let lib = Library::new();
    let fixture: Value =
        serde_json::from_str(include_str!("../../../public/replays/demo-summaries.json")).unwrap();
    let mut rows = Vec::new();
    for summary in fixture["games"].as_array().unwrap() {
        let mut row = game(summary["id"].as_str().unwrap());
        row["summary"] = summary.clone();
        row["analysisVersion"] = fixture["analysisVersion"].clone();
        row["sourcePath"] = summary["sourceName"].clone();
        rows.push(row);
    }
    lib.run(json!({"op":"put","games":rows}));
    for row in rows {
        assert_eq!(lib.run(json!({"op":"get","id":row["id"]})), json!([row]));
    }
}

#[test]
fn opens_one_library_per_folder_and_never_replaces_a_missing_database() {
    let temp = Library::new();
    let open = |root: &str| rmgr_catalog::open_library(&temp.0, root.into());
    assert!(open("").is_err());
    let first = open("/replays").unwrap();
    assert_eq!(open("/replays").unwrap(), first);
    assert_ne!(open("/other").unwrap(), first);
    let path = temp.0.join(format!("{first}.sqlite3"));
    std::fs::remove_file(&path).unwrap();
    assert!(open("/replays").is_err());
    assert!(!path.exists());
}
