# RMGR player workflows and product audit

Historical design proposal for the shared desktop and web app, based on the working tree on `pr-110`, December 14, 2026. The reproducible examples below use bundled replays. For longitudinal design checks, use nue’s own local recordings with nue as the player. Keep private recordings out of the bundled replays. Screen labels describe proposed behavior.

Saved clips and Library filters were deferred.

## Product structure

A recording should be useful before the player has any intention of studying it. Give the player a library, a player, and a place to follow a practice goal. Review is an action inside the player. Workshops are optional investigations opened from a specific question.

- **Library** opens on the most recent play session. Sessions, games and saved clips are the things you can retrieve.
- **Watch** opens a game at the beginning or a saved clip at its in-point. It needs no identity, detected event, statistic or character selection.
- **Review** opens a list of timestamps beside the game you’re watching. Choose “I got hit in neutral” to see those moments. Opening the list leaves playback alone. Selecting a timestamp takes you to the lead-in. Next and Previous move between matching moments, even across games if you chose the whole session.
- **Search** finds clips across recordings, including fun combos. It’s a shortcut in Library.
- **Progress** opens on a pinned character and exact matchup. A Neutral Score breakdown and the player's current focus lead back to recordings.
- **Workshop** starts with a question about a set of situations. Keep this experimental until players repeatedly use it to make and test a plan.

Show results where they help someone remember or describe a set. A compact W/L on each game, a session record and a win percentage with game count in matchup details are appropriate. Keep results out of progress headlines, practice recommendations and default rankings. Use Neutral Score with its breakdown to explore play, then measure the specific habit the player is working on.

### Classify the game separately from the fighters

Show the format beside the matchup and in Library filters. In game details, show the recorded settings and each fighter’s variant so players can see why the label was assigned.

| Evidence                                                                            | Proposed label                                                                                                  |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Confirmed J gameplay and applicable stage settings, both players using J characters | J                                                                                                               |
| Confirmed U gameplay and applicable stage settings, both players using U characters | U                                                                                                               |
| Mixed settings, mixed J/U fighters or a mismatch between settings and fighters      | Other                                                                                                           |
| A Remix fighter                                                                     | Keep Remix visible as a fighter group. Show the underlying rules separately, including Other for mixed settings |
| Insufficient evidence to establish the rules                                        | Unknown                                                                                                         |

The [current review model](../src/review/model.ts) uses fighter IDs alone. The [settings check](../src/remixSettingsLabels.ts) on this branch checks five J gameplay fields. A failed J check cannot establish U. Validate both presets explicitly and account for relevant stage settings such as Whispy on Dream Land. Persist this evidence with game summaries. Separate trends by game format and exact fighters. Keep older files watchable when rules are unknown.

## A concrete walkthrough

### Find a recording

    Library                              Games     Saved clips
    Aug 26 · 15:50   Harold              2 games · 6 min · 2W 0L
      01   Ness vs. DK           1:44   W
      02   Yoshi vs. Pikachu     2:51   W

    Session notes                        Review session
    [ … ]                                [I got hit in neutral] 19

Use date, start time, names, game number, fighters, version, stage and duration as retrieval cues. Preserve original game numbers under filtering. Keep rotations and 12-character battles intact. A session with mixed matchups can include all of them in review, but show each matchup separately for analysis. An unresolved perspective should only block actions that require knowing who “I” am. Games where I sat out should remain watchable.

The Aug 26 sample recordings identify J fighters but omit gameplay settings. Their game format is Unknown.

### Watch a whole game or clip

    Aug 26  /  Harold  /  Game 2 of 2                       Review
    ┌────────────────────── replay ─────────────────────────────┐
    └───────────────────────────────────────────────────────────┘
    Play   −1f  +1f     0:00 ────────│────────── 2:51    1×   Fullscreen
    Previous game   Next game                      Note   Save clip

Keep stock markers, hover previews and a precise frame readout. A saved clip should reference a game ID and editable start/end frames, plus a title and optional note. It should play immediately, loop at its boundaries and allow “Continue in game” without changing frames. A note is a point. A saved clip is a range. A search playlist is an ordered set of ranges. Video output is a separate export action.

### Review an actual session

For George's Aug 26 session starting at 15:50 Japan time, start with three player questions. Count after applying perspective and filters.

| Review shortcut                 | Game 1 · Ness vs. DK | Game 2 · Yoshi vs. Pikachu | Total |
| ------------------------------- | -------------------: | -------------------------: | ----: |
| I got hit or grabbed in neutral |                    6 |                         13 |    19 |
| My opponent made it back        |                    0 |                          5 |     5 |
| I missed my recovery            |                    2 |                          0 |     2 |

For example, while watching Yoshi vs. Pikachu, choose “My opponent made it back.” Five timestamps appear beside the video. Select 0:28.62 (frame 1717) to start watching at 0:26.62. Select Next to see the lead-in to 0:43.35 (frame 2601). Close the list and keep watching from there. Nothing automatically skips ahead during ordinary playback.

These counts come from the replay event stream. The current list combines both outcomes even though it stores the outcome of each event. The second and third rows use recoveries included by the current review classifier. An opponent returning does not imply an error. Let players include excluded situations when reviewing footage, with the scope visible.

Start a couple of seconds before the trigger. Keep a marker on the trigger and run through resolution with a short tail. Offer pause before contact, step, loop, next, previous, save clip and note. Closing the list should leave the video exactly where it is. Keep “All attempts” one click away to study decisions that worked. If a filter yields zero, show that and let the player widen it.

## Search is a shortcut in the library

Put **Find clips** beside the library search field. Searching for Harold should first return sessions, games and saved clips. Run a frame search only when requested. From a session, start with that session selected. From the library, make the scope explicit. Preserve the query, selected result and scroll position when the player returns.

| What the player remembers                                   | Existing filters to reuse                                                                                                                             |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| “That ridiculous string that didn’t even kill”              | Combos · attacker or victim · exact characters · minimum distinct attacks · no KO · optional joins across combo meter resets of at most half a second |
| “The times Pikachu came back from down here without a jump” | Edge guards · recovering character · zero jumps · drawn area mirrored on both sides of Dream Land · opponent recovered                                |

Use the existing [search controller](../src/search/searchView.ts) and [playlist builders](../src/playlist.ts). Let the player watch one, play all, or save a range. Show how many games were skipped because the browser has only summaries. An empty result with unavailable files is inconclusive.

The three review shortcuts should be useful without constructing a query. Search is for retrieving something specific or surprising. Workshop begins when a player wants to vary the conditions, examine alternatives and write a plan. For example, keep the same recovery region and jumps, clear the outcome filter, and inspect where the defender was standing in both sets. Search and Workshop should share filters, clip boundaries and playback.

## Neutral Score and the smaller change

Use the existing definition for a transparent starting point. Divide openings initiated by the player by all detected openings in the selected matchup. Pool counts across games. Show both directions, the number of observations and the sessions covered. This is an exchange-level measure. It does not establish how often a particular option was safe or how often it was available.

Example from [George's Fox vs. Harold's Pikachu](../public/replays/20260822-222803-Harold-George-37.rmgr), J fighters with unknown settings, Game 1 of the later Aug 26 session.

    Neutral Score     54%       14 initiated  ·  12 conceded
    Opening context                    Created     Conceded
    Whiff punish                           3           4  → watch four
    Startup interrupted                    4           3
    Caught standing or moving              5           1
    Other contexts                         2           4

Each count should play exactly its underlying exchanges. Offer move, stage position and opponent breakdowns where available. Show reversals as an overlapping filter. In this game 3 created and 6 conceded were also tagged as reversals. Adding these to the totals would count them twice. Let players isolate fresh neutral starts and label any changed denominator. Keep damage per opening, advantage lost, recovery and edge guarding as supporting detail. Blending those into one number would obscure which part changed.

Progress should compare the latest session with previous sessions of the same directed matchup. Separate J, U, Remix, Other and unknown rules according to the format evidence above. Allow an opponent filter, show missing data explicitly and keep sample sizes beside rates. A mixed-session overview can show a separate Neutral Score for each matchup. Do not average percentages across games or pool unrelated matchups to fill empty space.

### Worked example · Pikachu underneath a side platform

Practice intention in the player's words — “When they’re above me, I’ll move toward center instead of reflexively up tilting.”

I checked [Harold's Pikachu vs. George's Yoshi](../public/replays/20260822-222803-Harold-George-23.rmgr). The recording has 12 up-tilt starts. The current micro stat flags two as followed by a hit or grab. Both numbers describe moves that happened. Neither counts opportunities to make another choice.

A deliberately broad position search found five candidate entries. I used Dream Land's actual platform spans, Pikachu grounded on the main floor, the opponent at or above the same platform within its horizontal span, and a gap of more than 30 frames before counting another entry. These are exploratory rules. They do not establish freedom to act, intent or the end of an exchange.

| Frame index at 60 fps | What the recording shows                    | Why review it                                |
| --------------------- | ------------------------------------------- | -------------------------------------------- |
| 806 · 0:13.43         | Pikachu is already in an action             | Check whether a choice was available         |
| 4745 · 1:19.08        | Up tilt starts 32 frames later              | A fixed 30-frame cutoff misses it            |
| 4798 · 1:19.97        | That same up tilt is still underway         | A position match can double-count a decision |
| 7069 · 1:57.82        | Up tilt begins at 7083, no punish flag      | Include choices that went unpunished         |
| 7567 · 2:06.12        | Up tilt begins at 7575, punish flag at 7611 | Inspect the lead-in and response             |

The second flagged up tilt starts at 9895, outside these candidate windows. A search for punished moves alone would miss one of the most useful comparison clips.

Start with player-confirmed tagging. Show the lead-in. Ask “Was this the situation?” and allow skip or merge. For accepted opportunities record first meaningful choice with **Moved inward**, **Up tilt**, **Other** or **Unclear**. Direction is relative to stage center. An inward step followed by an up tilt needs an agreed interpretation. Keep the original clip so the player can revise the tag.

Track **moved inward / confirmed opportunities with a clear choice** per session. Show other choices, unclear cases and unreviewed candidates separately. Require a consistent review sample across sessions. A reduction in up tilts alone does not establish that inward movement increased. Let the player decide when to archive the focus. Automate detection only after manual labels show which situations belong together.

### Experiment · a query a player can inspect

Try a few saved searches before committing to a language. An optional skill could help a player translate “show me when I’m under the side platform” into a query. The viewer should run it locally and display each condition as an editable filter. The player can do the same thing without AI. This sketch is illustrative, not executable syntax.

    stage = Dream Land
    me = Pikachu, grounded on main floor, under either side platform
    opponent = at or above that same platform, within its horizontal span
    show = first entry, with 2 seconds before and the full exchange after

Keep “did I up tilt?” and “did I get punished?” out of the search conditions. They belong in the results so the search still finds alternatives and unpunished attempts. Preview a few inclusions and near misses, then let the player refine the rule. Save the rule version alongside reviewed examples to keep later comparisons consistent.

A skill author would need a field dictionary, units and coordinate conventions, definitions of detected events and unsupported cases, timing and repeat rules, a query validator and worked examples with expected frame indices. The skill should need only the schema and player’s description. Keep replay data local. The first test is whether the rule can find the two contrasting up tilts above without counting the already-active one as a new decision.

## Inventory and proposed homes

| Player question                                  | Existing implementation                                                                                                                                                                                                                                                                                                                                                                                       | Proposed home and gap                                                                                                                                                                                                                                    |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where is the game I remember?                    | [Session grouping](../src/data/session.ts), [12CB](../src/data/twelveCharacterBattle.ts), [game list](../src/library/gameList.ts), [identity](../src/data/identity.ts)                                                                                                                                                                                                                                        | Library with search, chronology and perspective-independent viewing. The new [session model](../src/review/model.ts) drops unresolved games.                                                                                                             |
| Where are my recordings and notes?               | [Browser cache](../src/data/libraryPersistence.ts), [folder watcher](../src/desktop/libraryFolder.ts), [project sync](../src/desktop/projectSync.ts), [project import/export](../src/data/projectFile.ts)                                                                                                                                                                                                     | Library settings for folder, aliases, rescan, backup and restore. Show missing files where playback is requested. Cached summaries alone cannot play a recording.                                                                                        |
| Can I just watch?                                | [Playback](../src/playback.ts), [camera](../src/camera.ts), [timeline](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/matchTimeline.ts), [scrubber](../src/scrubberBar.ts), [match controller](../src/match/matchView.ts)                                                                                                                                                                   | One player. Keep camera, controller pads, DI, action states, playback speed, theme, shortcuts, and match metadata available on demand. The separate [review player](../src/review/main.ts) currently opens at the first event and uses a fixed loop end. |
| Can I find or share a clip?                      | [Frame notes](../src/notes.ts), [playlist ranges](../src/playlist.ts), [YouTube sync](../src/video/youtubeSync.ts), [VOD annotations](../src/video/vodAnnotatorExport.ts), [FFmpeg commands](../src/search/ffmpegClips.ts), [workshop video export](../src/workshop/edgeGuardVideoExport.ts)                                                                                                                  | Saved clips in Library. Add named ranges and persistence. Keep linked VOD, offsets, picture-in-picture and exports in player actions. Do not require a linked video.                                                                                     |
| When did I get opened up?                        | [Neutral events](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/neutralHits.ts), [move attribution](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/neutralMoves.ts), [position heatmap](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/neutralHeatmap.ts)                                                                                               | Review with perspective and initiating player first, then context and move. Existing heatmap measures time spent in positions, not where hits occurred. Plot event locations separately.                                                                 |
| When did either of us return?                    | [Edge guard](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/edgeGuard.ts), [classified situations](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/classifiedSituations.ts), [verdict spans](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/recoveryVerdicts.ts), [DI](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/di.ts)           | Review by role and outcome. Preserve entry, jump and resolution frames. Separate observed outcomes from modeled reachability. Unclassified cases stay visible.                                                                                           |
| What follows the opening?                        | [Combos](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/combos.ts), [ledge](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/ledgeTrap.ts), [respawn invincibility](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/angelInvincibility.ts), [character-specific events](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/characterMeta.ts) | Secondary review filters. Keep combo length, kill, reset gaps, ledge percentage, shield interactions and character-specific details relevant to the selected exchange.                                                                                   |
| Did my habit change?                             | [Aggregate counters](../src/data/aggregate.ts), [Neutral Score panel](../src/library/neutralScorePanel.ts), [micro stats](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/microStats.ts), [matchup notes](../src/matchupComments.ts)                                                                                                                                                         | Progress. Reuse counters and reason breakdown. Add player-defined opportunities, choices and clip evidence. The existing score panel is not mounted in the new UI.                                                                                       |
| How should I handle this recovery?               | [Edge guard workshop](../src/workshop/edgeGuardWorkshopView.ts), [trajectory data](../src/workshop/edgeGuardData.ts), [area search](../src/search/startingAreaModal.ts), [search](../src/search/searchView.ts)                                                                                                                                                                                                | Open from a selected recovery or matchup. Carry exact characters, jumps, side and stage region into a playlist. Make mirroring explicit. Include both outcomes.                                                                                          |
| Was my approach punishable even when it worked?  | [Opening reasons](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/neutralHits.ts), [opponent estimates](../src/data/opponentStrength.ts)                                                                                                                                                                                                                                                     | Experimental workshop. Collect attempts independent of being hit, inspect spacing and timing, then let the player mark suspected risk. Stock-margin estimates cannot prove what another opponent would have done.                                        |
| How do I change settings or troubleshoot a file? | [Desktop UI](../src/desktop/desktopUi.ts), [replay info](../src/match/matchView.ts), [translations](../src/i18n.ts), [theme](../src/theme.ts)                                                                                                                                                                                                                                                                 | App preferences for language, theme, sound and shortcuts. File details in the player. Keep debug overlays and character previews outside everyday review.                                                                                                |

## Implementation order and acceptance checks

1. **Library and one player.** Open a match with no identity at frame zero. Seek precisely, save a range, reopen it after restart, then continue watching the game. Verify original recordings remain untouched. Keep the current app's supported controls, languages and themes accessible.
2. **Three review shortcuts.** Start from a game or session. Every count opens the corresponding events, with the same inclusion rules as the displayed count. Verify switching games, toggling analysis, and returning from detailed inspection preserves the frame, note, timestamp list and scope.
3. **Neutral breakdown and one practice focus.** Open a reason count, review the underlying clips, and separately sample the same situation regardless of outcome. Verify a session with no opportunities shows no rate. Keep both the denominator and unreviewed count visible.
4. **Search.** Restore direct access to combo and edge guard queries with results in the same player. Expand only as people identify clips they cannot find.
5. **Workshop experiments.** Test position and jump filters on actual edge guards first. For approaches, ask a player to label examples before building a detector. Keep an experiment only if it helps them name a plan and revisit it next session.
