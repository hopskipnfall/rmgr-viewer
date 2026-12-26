//! The Rust twin of `readReplay` + `serializeGameSummary` in the TypeScript app. The catalog
//! keeps whichever one computed it, so the two must agree field for field.

use rmgr_analysis::{describe_match, detectors, improve_combo_meter, Game};
use serde_json::{json, Map, Value};

/// `None` if `checkpoint` asked to stop. It runs after parsing and between ports.
pub fn summarize(
    bytes: &[u8],
    source_name: &str,
    checkpoint: &mut dyn FnMut() -> bool,
) -> Result<Option<Value>, String> {
    let parsed = rmgr::parse_replay(bytes).map_err(|e| e.to_string())?;
    if !checkpoint() {
        return Ok(None);
    }
    let replay = improve_combo_meter(&parsed);
    let game = Game::new(&replay);
    let details = describe_match(&game);
    let millis = replay.header.recorded_at_epoch_millis;
    let frames = replay.frames.len();

    let ports: Vec<Value> = details
        .players
        .iter()
        .map(|p| {
            json!({
                "port": p.port,
                "playerName": p.name,
                "characterId": p.character_id.unwrap_or(0),
                "finalStocks": p.final_stocks,
                "startStocks": p.start_stocks,
            })
        })
        .collect();

    let one_on_one = details.players.len() == 2;
    let mut stats = Map::new();
    if one_on_one {
        for (i, player) in details.players.iter().enumerate() {
            if i > 0 && !checkpoint() {
                return Ok(None);
            }
            let counters = detectors::compute_raw_counters_for_port(&game, player.port);
            stats.insert(
                player.port.to_string(),
                serde_json::to_value(counters).map_err(|e| e.to_string())?,
            );
        }
    }

    let id = match &replay.header.file_id {
        Some(file_id) => format!("f_{file_id}"),
        None => format!("g_{}_{}", base36(millis), base36(frames as u64)),
    };
    let lobby: Vec<&String> = replay
        .match_start
        .player_names
        .iter()
        .filter(|name| !name.is_empty())
        .collect();
    let mut summary = json!({
        "id": id,
        "sourceName": source_name,
        "recordedAt": iso_date(millis)?,
        "stageId": details.stage_id.unwrap_or(0),
        "frameCount": frames,
        "isComplete": true,
        "ports": ports,
        "lobbyNames": lobby,
        "rules": details.rules,
        "statsByPort": stats,
        "isUnevenStockStart": one_on_one && details.uneven_stock_start,
    });
    // JSON.stringify leaves an undefined region out.
    if let Some(region) = details.region {
        summary["romRegion"] = json!(region);
    }
    Ok(Some(summary))
}

fn base36(mut n: u64) -> String {
    let mut digits = Vec::new();
    loop {
        digits.push(char::from_digit((n % 36) as u32, 36).unwrap_or('0'));
        n /= 36;
        if n == 0 {
            break;
        }
    }
    digits.iter().rev().collect()
}

/// `Date.prototype.toISOString` for a time since the epoch.
fn iso_date(millis: u64) -> Result<String, String> {
    // The largest time a JavaScript Date holds.
    if millis > 8_640_000_000_000_000 {
        return Err("Invalid time value".into());
    }
    let (days, rest) = (millis / 86_400_000, millis % 86_400_000);
    // Gregorian date from a day count, counting years from March so leap days come last.
    let z = days + 719_468;
    let (era, day_of_era) = (z / 146_097, z % 146_097);
    let year_of_era =
        (day_of_era - day_of_era / 1460 + day_of_era / 36_524 - day_of_era / 146_096) / 365;
    let day_of_year = day_of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
    let mp = (5 * day_of_year + 2) / 153;
    let day = day_of_year - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = year_of_era + era * 400 + u64::from(month <= 2);
    let year = if year > 9999 {
        format!("+{year:06}")
    } else {
        format!("{year:04}")
    };
    Ok(format!(
        "{year}-{month:02}-{day:02}T{:02}:{:02}:{:02}.{:03}Z",
        rest / 3_600_000,
        rest / 60_000 % 60,
        rest / 1000 % 60,
        rest % 1000,
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dates_and_ids_are_written_as_javascript_writes_them() {
        assert_eq!(iso_date(0).unwrap(), "1970-01-01T00:00:00.000Z");
        assert_eq!(
            iso_date(951_827_696_007).unwrap(),
            "2000-02-29T12:34:56.007Z"
        );
        assert_eq!(
            iso_date(4_107_542_399_999).unwrap(),
            "2100-02-28T23:59:59.999Z"
        );
        assert_eq!(
            iso_date(253_402_300_800_000).unwrap(),
            "+010000-01-01T00:00:00.000Z"
        );
        assert!(iso_date(u64::MAX).is_err());
        assert_eq!(
            (base36(0), base36(35), base36(36)),
            ("0".into(), "z".into(), "10".into())
        );
    }
}
