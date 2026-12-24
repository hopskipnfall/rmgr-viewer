/**
 * One-time migration: replaces the bundled demo replays in `public/replays/` with re-exported
 * versions from `replays/new public/` that have complete data (the current public/replays files
 * were recorded with an older recorder schema and some are missing jumpsRemaining/item data,
 * which skews the recovery classifier -- see recoveryHeuristics.ts in @hopskipnfall/rmgr-analysis's own doc comments on this
 * exact problem).
 *
 * Matches each old file to its new counterpart by (character pair, frame count) -- filenames and
 * recorded timestamps differ between the two sets, but those two fields are a reliable fingerprint
 * for "same underlying match." For each matched pair, writes the NEW file's full data (positions,
 * jumpsRemaining, items) but with `matchStart.playerNames` and the header's `recordedAtEpochMillis`
 * overwritten to the OLD file's values -- the new files carry real player handles (nue, kusora_JPN,
 * shidozz2, Wario, Player) that must never ship publicly. Output is written under the OLD file's
 * exact filename, so `src/data/demoReplayFiles.ts`'s `DEMO_REPLAY_FILENAMES` list needs no changes.
 *
 * Verified round-trip lossless beforehand: parse -> flatten -> serializeReplay -> parse reproduces
 * a byte-identical file when no fields are changed.
 *
 * Run: npx tsx scripts/replacePublicDemoReplays.ts
 * Then: npm run generate:demo-summaries
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  parseReplay,
  serializeReplay,
  getSeatedPorts,
  type Replay,
  type SerializableReplay,
} from "@hopskipnfall/rmgr";

const OLD_DIR = "public/replays";
const NEW_DIR = "replays/new public";

interface Loaded {
  filename: string;
  replay: Replay;
  chars: string;
  frameCount: number;
}

async function load(dir: string, filename: string): Promise<Loaded> {
  const bytes = readFileSync(join(dir, filename));
  const replay = await parseReplay(new Uint8Array(bytes));
  const seated = getSeatedPorts(replay);
  const chars = seated
    .map((p) => replay.matchSettings?.characterId[p] ?? -1)
    .sort((a, b) => a - b)
    .join(",");
  return { filename, replay, chars, frameCount: replay.frames.length };
}

/**
 * `serializeReplay` in `@hopskipnfall/rmgr` always writes the full `smash64`
 * family v1 layout (format v6, or v7 when given a `fileId`), zero-filling any optional fields absent
 * from legacy v5 schema-1 inputs (`scaleX`, `scaleY`, `characterSpecific`,
 * `shieldHealth`, `specialHitStatus`, `knockbackResist`, and item `scaleX`/
 * `scaleY`). The viewer treats `undefined` as "not recorded, use fallback" and
 * any number (including `0`) as a real measurement, so rewriting a schema-1
 * file breaks shield sizing, respawn invincibility, Yoshi double-jump armor,
 * and charge-shot rendering.
 */
function assertCompleteStateFrames(replay: Replay, filename: string): void {
  const missingSchema2Fields =
    (replay.header.version < 6 &&
      (replay.header.recorderSchemaVersion ?? 0) < 2) ||
    replay.frames.some(
      (frame) =>
        Object.values(frame.ports).some((port) => {
          const s = port?.state;
          if (!s) return false;
          return (
            s.scaleX === undefined ||
            s.scaleY === undefined ||
            s.characterSpecific === undefined ||
            s.shieldHealth === undefined ||
            s.specialHitStatus === undefined ||
            s.knockbackResist === undefined
          );
        }) ||
        (frame.items ?? []).some(
          (item) => item.scaleX === undefined || item.scaleY === undefined,
        ),
    );
  if (missingSchema2Fields) {
    throw new Error(
      `Refusing to rewrite ${filename}: StateFrames lack schema-2/family-v1 fields (shieldHealth, specialHitStatus, knockbackResist, scaleX/scaleY). Re-serializing as v6 would zero-fill those fields and disable renderer fallbacks.`,
    );
  }
}

async function main() {
  const oldFiles = readdirSync(OLD_DIR).filter((f) => f.endsWith(".rmgr"));
  const newFiles = readdirSync(NEW_DIR).filter((f) => f.endsWith(".rmgr"));

  const oldLoaded = await Promise.all(oldFiles.map((f) => load(OLD_DIR, f)));
  const newLoaded = await Promise.all(newFiles.map((f) => load(NEW_DIR, f)));
  for (const n of newLoaded) {
    assertCompleteStateFrames(n.replay, n.filename);
  }

  const usedNew = new Set<string>();
  const pairs: { old: Loaded; new: Loaded }[] = [];

  for (const o of oldLoaded) {
    const candidates = newLoaded.filter(
      (n) =>
        n.chars === o.chars &&
        n.frameCount === o.frameCount &&
        !usedNew.has(n.filename),
    );
    if (candidates.length === 0) {
      throw new Error(
        `No match found for ${o.filename} (chars=${o.chars}, frames=${o.frameCount}). Aborting -- fix the input set before re-running.`,
      );
    }
    const best = candidates[0]!;
    usedNew.add(best.filename);
    pairs.push({ old: o, new: best });
  }

  const unusedNew = newLoaded.filter((n) => !usedNew.has(n.filename));
  if (unusedNew.length > 0) {
    throw new Error(
      `Unused new file(s), input set doesn't cleanly match 1:1: ${unusedNew.map((n) => n.filename).join(", ")}`,
    );
  }

  console.log(
    `Matched ${pairs.length}/${pairs.length} pairs cleanly. Writing...\n`,
  );

  for (const { old: o, new: n } of pairs) {
    const serializable: SerializableReplay = {
      gameFamily: n.replay.header.gameFamily,
      goodName: n.replay.header.goodName,
      clientName: n.replay.header.clientName,
      // Keep the OLD demo file's identity (null keeps a v6 demo as v6), so each demo's library id
      // and anything keyed by it stay stable across the replacement.
      fileId: o.replay.header.fileId,
      // Anonymized identity, taken from the OLD file -- never the new file's real timestamp.
      recordedAtEpochMillis: o.replay.header.recordedAtEpochMillis,
      matchStart: {
        // Anonymized identity, taken from the OLD file -- never the new file's real player names.
        playerNames: o.replay.matchStart.playerNames,
        slotType: n.replay.matchStart.slotType,
      },
      matchSettings: n.replay.matchSettings,
      // Session settings, cheat codes and save data are deliberately not forwarded: this
      // script publishes anonymized demos, and save memory is the recorder's own.
      remixSettings: n.replay.remixSettings,
      hasRemixSettings: n.replay.hasRemixSettings,
      frames: n.replay.frames,
      countdownFrames: n.replay.countdownFrames,
      pauses: n.replay.pauses,
      hasPauseData: n.replay.hasPauseData,
      matchEnd: n.replay.matchEnd,
      matchResult: n.replay.matchResult,
    };

    const bytes = await serializeReplay(serializable);
    const outPath = join(OLD_DIR, o.filename);
    writeFileSync(outPath, bytes);
    console.log(
      `${o.filename}  <-  ${n.filename}  (${n.frameCount} frames, ${bytes.length} bytes)`,
    );
  }

  console.log(`\nWrote ${pairs.length} files to ${OLD_DIR}.`);
  console.log("Next: npm run generate:demo-summaries");
}

main();
