# Desktop review and playback

## Findings and changes

| Where players lost time                                                  | Change in the app                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sample data made the first visit look like someone else's library.       | Offer folder setup or standalone playback on first launch. Reopen the saved folder on subsequent launches. The platform sketch introduces the visual language of the stage and trajectory overlays.                                                      |
| Finding the right game meant reading names repeatedly.                   | Use the session opponent and time as the heading. Keep the player's fighter first when known, mark it “You”, and put matchup details inside each game row. Remember the session and last watched game.                                                   |
| Importing recordings could disturb a session note or move the game list. | Preserve selection and scroll position as results arrive. Show the active folder and any reconnect or outdated stats warning in Library.                                                                                                                 |
| Watching and studying competed for space.                                | Start with the stage, game switcher and transport controls. Review brings up timestamps beside the same recording. Inspect and Neutral reveal more detail on demand. Hidden panels skip their live updates.                                              |
| Reviewing a long session involved repetitive seeking.                    | Jump to a neutral hit, an opponent returning or a missed recovery. Replay, loop or continue from there. Events are study prompts. A successful recovery by an opponent says nothing by itself about the decision that preceded it.                       |
| A match result says little about a small habit.                          | Lead Progress with the share of detected openings initiated and the underlying counts. Separate sessions, opponents and exact matchups. Connect the breakdown to footage and leave room to write the next practice goal.                                 |
| A generic collection of cards made the screens hard to distinguish.      | Use a condensed scoreboard typeface, tabular times, a two-color rewind mark, and a consistent highlight for the selected recording or event. Package fonts for offline use. Keep Search and the edge guard workshop available for deeper investigations. |

## Desktop import behavior

The folder watcher starts before enumeration. A scan matches files by relative path, size and modification time. Unchanged current recordings need no replay reads. A healthy cached summary from a previous analysis version can be reattached for playback before its statistics are refreshed. Known bad encodings remain excluded.

A single worker parses and hashes new or changed recordings one at a time. Indexing skips stats detectors. Separate actions start analysis of new games and replacement of older results. Neither action runs automatically on restart or rescan. The first result is saved immediately, then batches of up to twelve. The importer defers ambiguous recording ID migrations until it knows which versions are present. On restart, completed entries are reused.

Entering playback suspends background work for the entire player visit, including pause, seek and clip transitions. The app terminates an active worker and retries that file on return. It can finish an already issued filesystem request. The watcher remembers incoming paths and waits to sample them. A missing-file dialog permits the scan needed to reconnect that recording. Deliberately opening a recording or requesting a review is foreground work.

## Release checks

1. Open a large library, start a game while indexing and add another recording during playback. Check that no analysis job starts while watching, including during pause and seek. Return to Library and verify that the interrupted and newly added files appear once.
2. Restart with unchanged files. Verify zero analysis jobs. Change the analysis version on a disposable cache, add one new recording and restart. Play an older recording and verify that its saved version survives both a rescan and Analyze new. Choose Update older stats, pause, enter and leave playback, then confirm the job is still paused. Stop it and verify a restart reuses completed summaries without starting more analysis.
3. Move a recording, try to open it and reconnect it using Rescan. Confirm that personal notes and perspective still belong to the correct game.
4. For a frame pacing check, run a packaged app on a 60 Hz display. Record presentation intervals with an idle library and again during a pending rebuild using the same game. Compare missed refreshes, the 99th percentile frame time and sustained playback against the 16.67 ms budget. Repeat with Inspect visible and while stepping between review moments. Worker interruption and a successful Rust check alone cannot establish display cadence.
