//! demo-summaries.json is what the TypeScript analyzer produces for the bundled replays
//! (src/data/demoSummaries.test.ts holds it to that). This holds Rust to the same file.

use std::{fs, path::Path};

use serde_json::Value;

fn replays() -> std::path::PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../public/replays")
}

#[test]
fn matches_the_typescript_summaries() {
    let expected: Value =
        serde_json::from_slice(&fs::read(replays().join("demo-summaries.json")).unwrap()).unwrap();
    // Both libraries have to move together, or one of them recomputes the other's results.
    assert_eq!(
        expected["analysisVersion"].as_i64(),
        Some(rmgr_batch::ANALYSIS_VERSION)
    );
    let games = expected["games"].as_array().unwrap();
    assert!(!games.is_empty());
    for game in games {
        let name = game["sourceName"].as_str().unwrap();
        let bytes = fs::read(replays().join(name)).unwrap();
        let summary = rmgr_batch::summarize(&bytes, name, &mut || true)
            .unwrap()
            .unwrap();
        assert_eq!(&summary, game, "{name}");
    }
}

#[test]
fn v7_files_are_identified_by_their_file_id() {
    let bytes = fs::read(replays().join("20260825-105731-George-Harold.rmgr")).unwrap();
    let mut replay = rmgr::parse_replay(&bytes).unwrap().to_serializable();
    let id = "3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e";
    replay.file_id = Some(rmgr::parse_file_id(id).unwrap());
    let v7 = rmgr::serialize_replay(&replay).unwrap();
    let summary = rmgr_batch::summarize(&v7, "v7.rmgr", &mut || true)
        .unwrap()
        .unwrap();
    assert_eq!(summary["id"], format!("f_{id}"));
}

/// The bundled replays have no region and are all 1v1. The expected value is what the TypeScript
/// summarizer gives for the same edit: a Japanese ROM and a third player.
#[test]
fn region_and_non_1v1_summaries_match_the_typescript_ones() {
    let bytes = fs::read(replays().join("20260825-105731-George-Harold.rmgr")).unwrap();
    let mut replay = rmgr::parse_replay(&bytes).unwrap().to_serializable();
    replay.good_name = rmgr::GoodName::SUPER_SMASH_BROS_J.into();
    for frame in &mut replay.frames {
        frame.ports[2] = frame.ports[0].clone();
    }
    let edited = rmgr::serialize_replay(&replay).unwrap();
    let summary = rmgr_batch::summarize(&edited, "three.rmgr", &mut || true)
        .unwrap()
        .unwrap();
    let player = |port: u8, name: &str, character: u8, stocks: u8| {
        serde_json::json!({"port": port, "playerName": name, "characterId": character,
            "finalStocks": stocks, "startStocks": 4})
    };
    assert_eq!(
        summary,
        serde_json::json!({
            "id": "g_mt80lxx4_7c9", "sourceName": "three.rmgr",
            "recordedAt": "2026-08-25T01:57:31.000Z", "stageId": 6, "frameCount": 9513,
            "isComplete": true,
            "ports": [player(0, "George", 7, 0), player(1, "Harold", 9, 2), player(2, "", 28, 0)],
            "lobbyNames": ["George", "Harold"], "romRegion": "J", "rules": "J",
            "statsByPort": {}, "isUnevenStockStart": false,
        })
    );
}
