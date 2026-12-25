fn main() {
    check_edition();
    tauri_build::build()
}

/// Compiles the edition ("prod" unless RMGR_EDITION says otherwise) into the app and refuses to
/// build when the Tauri config it is being packaged with belongs to the other one.
fn check_edition() {
    println!("cargo:rerun-if-env-changed=RMGR_EDITION");
    println!("cargo:rerun-if-env-changed=TAURI_CONFIG");
    println!("cargo:rerun-if-changed=tauri.conf.json");

    let edition = std::env::var("RMGR_EDITION").unwrap_or_else(|_| "prod".into());
    let expected = match edition.as_str() {
        "prod" => "dev.12cb.rmgr-viewer",
        "dev" => "dev.12cb.rmgr-viewer.dev",
        other => panic!("RMGR_EDITION must be prod or dev, not {other:?}"),
    };

    let parse = |text: &str| -> serde_json::Value {
        serde_json::from_str(text).expect("Tauri config is not valid JSON")
    };
    let base = parse(&std::fs::read_to_string("tauri.conf.json").expect("tauri.conf.json"));
    // `tauri build --config` passes its override to cargo through TAURI_CONFIG.
    let merge = std::env::var("TAURI_CONFIG").map(|text| parse(&text));
    let identifier = merge
        .ok()
        .and_then(|config| config.get("identifier").cloned())
        .unwrap_or_else(|| base["identifier"].clone());
    assert!(
        identifier == expected,
        "RMGR_EDITION={edition} needs identifier {expected}, but the Tauri config has {identifier}. \
         Set RMGR_EDITION=dev together with --config src-tauri/tauri.dev.conf.json, or neither."
    );
    println!("cargo:rustc-env=RMGR_EDITION={edition}");
}
