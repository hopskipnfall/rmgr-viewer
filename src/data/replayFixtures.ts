import {
  parseReplay,
  serializeReplay,
  type SerializableReplay,
} from "@hopskipnfall/rmgr";

/**
 * Test helper: re-serializes a parsed replay (e.g. a bundled demo) with the library's own
 * serializer, to build v6 (`fileId: null`) and v7 (a given or freshly minted id) fixtures without
 * checking extra binary files in.
 */
export async function rewriteReplay(
  source: Uint8Array,
  options: {
    /** null writes a v6 file; a string writes a v7 file with that id. Always explicit. */
    fileId: string | null;
    /** Edits metadata (player names) - the "fixed later" case that changes bytes and hash. */
    playerNames?: readonly [string, string, string, string];
  },
): Promise<Uint8Array> {
  const replay = await parseReplay(source);
  const serializable: SerializableReplay = {
    gameFamily: replay.header.gameFamily,
    goodName: replay.header.goodName,
    clientName: "RMG-K test",
    fileId: options.fileId,
    recordedAtEpochMillis: replay.header.recordedAtEpochMillis,
    matchStart: {
      ...replay.matchStart,
      playerNames: options.playerNames ?? replay.matchStart.playerNames,
    },
    matchSettings: replay.matchSettings,
    frames: replay.frames,
    matchEnd: replay.matchEnd,
    matchResult: replay.matchResult,
  };
  return serializeReplay(serializable);
}

export const TEST_FILE_ID = "3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e";
