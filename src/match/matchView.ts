import {
  replayFormat,
  rawCoverage,
  selectDisplayedInput,
  type InputViewMode,
  collectHeatmapPoints,
  classifyMatchFrames,
  findStockLossFrames,
  computeKillCombos,
  computeMicroStats,
  extractAllHitsWithDI,
  type HitDIResult,
  computeNeutralHitEvents,
  computeNeutralHitsStats,
  type NeutralHitEvent,
  computeEdgeGuardEvents,
  computeEdgeGuardStats,
  type EdgeGuardEvent,
  computeLedgeTrapEvents,
  computeLedgeTrapStats,
  type LedgeTrapEvent,
  computeClassifiedSituations,
  computeClassifiedSituationEvents,
  hopelessEnteredFrameIndices,
  averageEdgeGuardEffectiveness,
  edgeGuardEffectivenessScore,
  edgeGuardEffectivenessGrade,
  type ClassifiedSituation,
  type ClassifiedSituationEvent,
  computeAngelInvincibilityEvents,
  computeAngelInvincibilityStats,
  type AngelInvincibilityEvent,
  computeJigglypuffFThrowEvents,
  computeJigglypuffFThrowStats,
  computeShieldPressureEvents,
  computeShieldPressureStats,
  getJigglypuffFThrowSituations,
  getShieldPressureSituations,
  type JigglypuffFThrowEvent,
  type ShieldPressureEvent,
} from "@hopskipnfall/rmgr-analysis/detectors";
import { characterSize } from "@hopskipnfall/rmgr-analysis/drawing";
import {
  supportsNeutralAnalysis,
  type MicroStatId,
  type NeutralMoveId,
  type SituationCategory,
} from "@hopskipnfall/rmgr-analysis";
import {
  getSeatedPorts,
  getRemixSettingValueName,
  type Frame,
  type PortIndex,
  type Replay,
  type RemixSettingField,
  isJigglypuffCharacter,
  isNessCharacter,
  isYoshiCharacter,
} from "@hopskipnfall/rmgr";
import { Camera } from "../camera.js";
import {
  ALL_NEW_POSE_TOGGLE_KEYS,
  NEW_POSE_TOGGLE_GROUPS,
  loadDisabledNewPoseKeys,
  saveDisabledNewPoseKeys,
} from "../renderer/characters/poseToggleFilter.js";
import { OriginalCameraSimulator } from "../originalCamera.js";
import { ControllerPad } from "../controllerPad.js";
import { getStoredInputViewMode, storeInputViewMode } from "../inputView.js";
import { PlaybackController, type FrameChangeReason } from "../playback.js";
import {
  extractPauseMarkers,
  findPauseNearFrame,
  formatElapsed,
  formatPausingPlayer,
  formatPlaybackFrameLabel,
  formatScrubberPreviewLabel,
  formatSignedElapsed,
  getActivePauseForDisplay,
  getDisplayFrameNumber,
  getPlaybackFrame,
  getPlaybackTimelineBounds,
  type PauseMarker,
} from "../playbackTimeline.js";
import { PortHud } from "./portHud";
import { PORT_LABELS, getPlayerColor } from "../players.js";
import { renderNeutralHeatmap } from "../neutralHeatmapRenderer.js";
import { ScrubberBar } from "../scrubberBar.js";
import {
  playAttackSfx,
  playGrabSfx,
  playJumpSfx,
  playMatchStartSfx,
  playStockTakenSfx,
  playTauntSfx,
} from "../sfx.js";
import {
  StageRenderer,
  type BackgroundTheme,
  isCrouchState,
  isDeadState,
  isPikachuCharacter,
  extractAllQuickAttackPaths,
} from "../renderer.js";
import { sessionNeighbors } from "../data/sessionNavigation.js";
import { ActionStateId, characterName } from "../lookups.js";
import {
  remixSettingFieldLabel,
  REMIX_GAMEPLAY_SETTING_FIELD_ORDER,
  REMIX_STAGE_SETTING_FIELD_ORDER,
} from "../remixSettingsLabels.js";
import { t, getLanguage } from "../i18n.js";
import { DI_ARROW_GLYPHS, formatNeutralMove } from "../analysisLabels.js";
import { getCharacterIconicColor } from "../characterColors.js";
import type { LoadedReplay } from "../replaySource.js";
import type { DerivedRates } from "../data/aggregate.js";
import type { PlaylistClip } from "../playlist.js";
import { summarizeReplay, type GameSummary } from "../data/gameSummary.js";
import {
  compute12CbMatchState,
  STANDARD_12CB_ROSTER_SIZE,
} from "../data/twelveCharacterBattle.js";
import { createDefaultIdentity, type Identity } from "../data/identity.js";
import {
  YouTubeSyncController,
  type VideoLinkData,
  type VideoViewMode,
  parseYouTubeUrl,
  parseYouTubeTimestamp,
  formatVideoTime,
  loadVideoLink,
  isOffsetManual,
  attachVideoToSession,
  recomputeInferredOffsets,
  clearVideoOffsetOverride,
  unlinkVideoFromSession,
} from "../video/youtubeSync.js";
import {
  buildVodMemos,
  buildVodAnnotatorUrl,
} from "../video/vodAnnotatorExport.js";
import {
  type MatchNote,
  loadMatchNotes,
  upsertAnchoredNote,
  addFreeformNote,
  updateNoteText,
  deleteMatchNote,
} from "../notes.js";

export type MatchEvent =
  | EdgeGuardEvent
  | NeutralHitEvent
  | LedgeTrapEvent
  | AngelInvincibilityEvent
  | JigglypuffFThrowEvent
  | ShieldPressureEvent
  | ClassifiedSituationEvent;

interface PlayerPanel {
  port: PortIndex;
  pad: ControllerPad;
  panelEl: HTMLElement;
  noteEl: HTMLElement;
}

function escapeHtml(s: string): string {
  const div = document.createElement("div");
  div.textContent = s;
  return div.innerHTML;
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export class MatchViewController {
  private stageCanvas: HTMLCanvasElement;
  private stageWrap: HTMLDivElement;
  private portHud: PortHud;
  private playersEl: HTMLDivElement;
  /** Null while the library sidebar (which owns this element) isn't mounted. */
  private loadStatus: HTMLSpanElement | null;
  private stepBackBtn: HTMLButtonElement;
  private playPauseBtn: HTMLButtonElement;
  private stepForwardBtn: HTMLButtonElement;
  private scrubberBar: ScrubberBar;
  private scrubberBarEl: HTMLElement;
  private scrubberPreviewTooltip: HTMLElement;
  private scrubberPreviewCanvas: HTMLCanvasElement;
  private scrubberPreviewFrameLabel: HTMLElement;
  private scrubberPreviewPauseLabel: HTMLElement | null;
  private playbackStatusBadge: HTMLElement | null;
  private scrubberPreviewRenderer: StageRenderer | null = null;
  private scrubberPreviewCamera: Camera | null = null;
  private frameLabel: HTMLSpanElement;
  private speedMenuContainer: HTMLElement;
  private speedToggleBtn: HTMLButtonElement;
  private speedDropdown: HTMLElement;
  private speedOptionButtons: HTMLButtonElement[] = [];
  private currentPlaybackSpeed = 1;
  private twelveCbMatchWidget: HTMLElement;
  private twelveCbWidgetHeaderTitle: HTMLHeadingElement;
  private twelveCbCollapseBtn: HTMLButtonElement;
  private twelveCbPlayersContainerEl: HTMLDivElement;
  private twelveCbPrevMatchBtn: HTMLButtonElement;
  private twelveCbNextMatchBtn: HTMLButtonElement;
  private sessionNavWidget: HTMLElement | null = null;
  private sessionPrevGameBtn: HTMLButtonElement | null = null;
  private sessionNextGameBtn: HTMLButtonElement | null = null;
  private sessionNavLabel: HTMLAnchorElement | null = null;
  private twelveCbPrevMatchLabel: HTMLSpanElement;
  private twelveCbNextMatchLabel: HTMLSpanElement;
  private twelveCbCollapsed = false;
  private identity: Identity | null = null;
  private matchStatsHeaderTitle: HTMLHeadingElement;
  private matchupLinkWrap: HTMLDivElement;
  private matchupLinkBtn: HTMLButtonElement;
  private onViewMatchupCb?: (myChar: number, oppChar: number) => void;
  private statsCollapseBtn: HTMLButtonElement;
  private statsPanel: HTMLDivElement;
  private neutralHeatmapSection: HTMLElement;
  private neutralHeatmapCollapseBtn: HTMLButtonElement;
  private neutralHeatmapHeaderTitle: HTMLHeadingElement;
  private neutralHeatmapPanelBody: HTMLDivElement;
  private neutralHeatmapTargetMeBtn: HTMLButtonElement;
  private neutralHeatmapTargetOpponentBtn: HTMLButtonElement;
  private neutralHeatmapTarget: "me" | "opponent" = "me";
  private neutralHeatmapAngelToggleLabelText: HTMLSpanElement;
  private neutralHeatmapAngelToggle: HTMLInputElement;
  private neutralHeatmapCanvas: HTMLCanvasElement;
  private neutralHeatmapCollapsed = false;
  private statsEmpty: HTMLParagraphElement;
  private characterMetaWidget: HTMLElement;
  private characterMetaHeaderTitle: HTMLHeadingElement;
  private characterMetaCollapseBtn: HTMLButtonElement;
  private characterMetaPanel: HTMLDivElement;
  private logFilterWidget: HTMLElement;
  private logFilterHeaderTitle: HTMLHeadingElement;
  private logFilterCollapseBtn: HTMLButtonElement;
  private logFilterPanel: HTMLDivElement;
  private logFilterChips: HTMLDivElement;
  private stageOverlay: HTMLDivElement;
  private stageOverlayList: HTMLDivElement;
  private qaOverlayExitBtn: HTMLButtonElement;
  private hudToggleBtn: HTMLButtonElement;
  private fpsToggleBtn: HTMLButtonElement;
  private zoneToggleBtn: HTMLButtonElement;
  /** Draw the edge-guard zone boundary on the stage ("Zone" toggle). */
  private zoneOverlayEnabled = false;
  private skeletonToggleBtn: HTMLButtonElement;
  /** Draw characters' real bone skeleton (where defined) instead of the normal art. */
  private skeletonModeEnabled = false;
  private animationToggleBtn: HTMLButtonElement;
  /** Play animated attacks (where defined) instead of a still pose. */
  private animationModeEnabled = false;
  /** Hold attack pose from hitbox onset through end of attack (default on). */
  private holdAttackPoseBtn: HTMLButtonElement | null;
  private holdAttackPoseUntilEnd = true;
  private poseFilterCollapseBtn: HTMLButtonElement | null;
  private poseFilterPanel: HTMLDivElement | null;
  private poseFilterList: HTMLDivElement | null;
  private poseFilterCountEl: HTMLSpanElement | null;
  private poseFilterAllOnBtn: HTMLButtonElement | null;
  private poseFilterAllOffBtn: HTMLButtonElement | null;
  private poseFilterCollapsed = false;
  private disabledNewPoseKeys: Set<string> = new Set();
  private fpsDisplay: HTMLDivElement;
  private recoveryWidget: HTMLElement;
  private recoveryCollapseBtn: HTMLButtonElement;
  private recoveryWidgetTitleEl: HTMLHeadingElement;
  private recoveryList: HTMLDivElement;
  private edgeGuardWidget: HTMLElement;
  private edgeGuardCollapseBtn: HTMLButtonElement;
  private edgeGuardWidgetTitleEl: HTMLHeadingElement;
  private edgeGuardList: HTMLDivElement;
  private ledgeGetupWidget: HTMLElement;
  private ledgeGetupCollapseBtn: HTMLButtonElement;
  private ledgeGetupWidgetTitleEl: HTMLHeadingElement;
  private ledgeGetupList: HTMLDivElement;
  private ledgeTrapWidget: HTMLElement;
  private ledgeTrapCollapseBtn: HTMLButtonElement;
  private ledgeTrapWidgetTitleEl: HTMLHeadingElement;
  private ledgeTrapList: HTMLDivElement;
  private neutralSidebar: HTMLElement;
  private neutralHitsWidget: HTMLElement;
  private sidebar: HTMLElement;
  private collapseLeftSidebarBtn: HTMLButtonElement;
  private expandLeftSidebarBtn: HTMLButtonElement;
  private expandLeftSidebarLabel: HTMLSpanElement;
  private collapseRightSidebarBtn: HTMLButtonElement;
  private expandRightSidebarBtn: HTMLButtonElement;
  private expandRightSidebarLabel: HTMLSpanElement;
  private statsSidebarHeaderTitle: HTMLHeadingElement;
  private stageExpandBtn: HTMLButtonElement;
  private stageBgBtn: HTMLButtonElement;
  private playlistBar: HTMLDivElement;
  private playlistLabel: HTMLSpanElement;
  private playlistPrevBtn: HTMLButtonElement;
  private playlistNextBtn: HTMLButtonElement;
  private playlistAutoplayToggle: HTMLInputElement;
  private playlistCloseBtn: HTMLButtonElement;
  private playlistClips: PlaylistClip[] | null = null;
  private playlistIndex = 0;
  private playlistLoader:
    ((gameId: string) => Promise<LoadedReplay | null>) | null = null;
  private playlistAutoplay = true;
  private neutralHitsWidgetTitleEl: HTMLHeadingElement;
  private neutralHitsList: HTMLDivElement;
  private neutralHitEvents: NeutralHitEvent[] = [];
  private neutralShowWin = false;
  private neutralShowLoss = true;
  private neutralShowComments = true;
  private neutralMoveFilter: NeutralMoveId | null = null;
  private matchNotes: MatchNote[] = [];
  private pendingAnchoredNoteFrameIndex: number | null = null;
  private pendingFreeformNoteFrameIndex: number | null = null;
  private addNoteBtn: HTMLButtonElement;
  private wasPlayingBeforeScrub = false;
  private leftSidebarCollapsed = false;
  private rightSidebarCollapsed = false;
  private lastScrolledNeutralRow: HTMLElement | null = null;
  private combosWidget: HTMLElement;
  private combosCollapseBtn: HTMLButtonElement;
  private combosWidgetTitleEl: HTMLHeadingElement;
  private combosList: HTMLDivElement;
  private microStatsWidget: HTMLElement;
  private microStatsCollapseBtn: HTMLButtonElement;
  private microStatsWidgetTitleEl: HTMLHeadingElement;
  private microStatsList: HTMLDivElement;
  private diWidget: HTMLElement;
  private diCollapseBtn: HTMLButtonElement;
  private diWidgetTitleEl: HTMLHeadingElement;
  private diList: HTMLDivElement;
  private selectedDIHitId: string | null = null;
  private recoveryCollapsed = false;
  private edgeGuardCollapsed = false;
  private ledgeGetupCollapsed = false;
  private ledgeTrapCollapsed = false;
  private combosCollapsed = false;
  private microStatsCollapsed = true;
  private diCollapsed = false;
  private diEvents: HitDIResult[] = [];
  private cameraWidget: HTMLElement;
  private cameraWidgetTitleEl: HTMLHeadingElement;
  private cameraCollapseBtn: HTMLButtonElement;
  private cameraPanelBodyEl: HTMLElement;
  private inputViewRawBtn: HTMLButtonElement;
  private inputViewAppliedBtn: HTMLButtonElement;
  private inputViewMode: InputViewMode = getStoredInputViewMode();
  private cameraLockBtn: HTMLButtonElement;
  private cameraControls: HTMLElement;
  private cameraZoomOutBtn: HTMLButtonElement;
  private cameraZoomInBtn: HTMLButtonElement;
  private cameraZoomSlider: HTMLInputElement;
  private cameraPanUpBtn: HTMLButtonElement;
  private cameraPanLeftBtn: HTMLButtonElement;
  private cameraPanRightBtn: HTMLButtonElement;
  private cameraPanDownBtn: HTMLButtonElement;
  private cameraPanResetBtn: HTMLButtonElement;
  /** True while dragging the stage canvas to pan (mousedown -> mousemove* -> mouseup). */
  private cameraDragging = false;

  private replayInfoWidget: HTMLElement;
  private replayInfoCollapseBtn: HTMLButtonElement;
  private replayInfoHeaderTitle: HTMLHeadingElement;
  private replayInfoPanel: HTMLDivElement;
  private replayInfoFileLabel: HTMLSpanElement;
  private replayInfoFileName: HTMLSpanElement;
  private replayInfoDateLabel: HTMLSpanElement;
  private replayInfoDateLocal: HTMLSpanElement;
  private replayInfoGoodNameLabel: HTMLSpanElement;
  private replayInfoGoodName: HTMLSpanElement;
  private replayInfoSpecVersionLabel: HTMLSpanElement;
  private replayInfoSpecVersion: HTMLSpanElement;
  private replayInfoSchemaVersionLabel: HTMLSpanElement;
  private replayInfoSchemaVersion: HTMLSpanElement;
  private replayInfoGameFamilyLabel: HTMLSpanElement;
  private replayInfoGameFamily: HTMLSpanElement;
  private replayInfoClientNameLabel: HTMLSpanElement;
  private replayInfoClientName: HTMLSpanElement;
  private replayInfoDurationLabel: HTMLSpanElement;
  private replayInfoDuration: HTMLSpanElement;
  private replayInfoEndReasonLabel: HTMLSpanElement;
  private replayInfoEndReason: HTMLSpanElement;
  private replayInfoSizeLabel: HTMLSpanElement;
  private replayInfoSize: HTMLSpanElement;
  private replayInfoVideoLabel: HTMLSpanElement;
  private replayInfoVideoValue: HTMLSpanElement;
  private replayInfoRngSeedRow: HTMLDivElement;
  private replayInfoRngSeedLabel: HTMLSpanElement;
  private replayInfoRngSeed: HTMLSpanElement;
  private replayInfoRegionRow: HTMLDivElement;
  private replayInfoRegionLabel: HTMLSpanElement;
  private replayInfoRegion: HTMLSpanElement;
  /** Set by renderReplayInfo(), null when the row is hidden (schema <3) - lets a language switch re-translate the region VALUE (not just its label) without re-deriving it. */

  private replayInfoRemixSettingsDetails: HTMLDetailsElement;
  private replayInfoRemixSettingsHeading: HTMLElement;
  private replayInfoGameplaySettingsSubheading: HTMLElement;
  private replayInfoGameplaySettingsRows: HTMLDivElement;
  private replayInfoStageSettingsSubheading: HTMLElement;
  private replayInfoStageSettingsRows: HTMLDivElement;
  private replayInfoCollapsed = false;

  private youtubeSync: YouTubeSyncController;
  private youtubePlayerWrap: HTMLDivElement;
  private vodWidget: HTMLElement;
  private vodWidgetHeaderTitle: HTMLHeadingElement;
  private vodModeLabel: HTMLSpanElement;
  private vodSyncLabel: HTMLSpanElement;
  private vodYoutubeLink: HTMLAnchorElement;
  private vodAnnotatorBtn: HTMLButtonElement;
  private viewModePipBtn: HTMLButtonElement;
  private viewModeVideoBtn: HTMLButtonElement;
  private viewModeCanvasMutedBtn: HTMLButtonElement;
  private nudgeMinus1sBtn: HTMLButtonElement;
  private nudgeMinus1fBtn: HTMLButtonElement;
  private nudgePlus1fBtn: HTMLButtonElement;
  private nudgePlus1sBtn: HTMLButtonElement;
  private pipCloseBtn: HTMLButtonElement;
  private pipVideoCatcher: HTMLDivElement;
  private pipPrimary: "video" | "canvas" = "video";

  private vodLinkDisplayRow: HTMLDivElement;
  private vodEditLinkBtn: HTMLButtonElement;
  private vodLinkEditRow: HTMLDivElement;
  private videoUrlInput: HTMLInputElement;
  private videoOffsetInput: HTMLInputElement;
  private offsetManualBadge: HTMLSpanElement;
  private offsetManualBadgeLabel: HTMLSpanElement;
  private clearOffsetOverrideBtn: HTMLButtonElement;
  private videoLinkError: HTMLDivElement;
  private videoUnlinkBtn: HTMLButtonElement;
  private unlinkSessionBtn: HTMLButtonElement;
  private videoLinkCancelBtn: HTMLButtonElement;
  private videoLinkSaveBtn: HTMLButtonElement;
  private vodSyncBanner: HTMLDivElement;
  private vodSyncBannerText: HTMLSpanElement;
  private syncSessionVideosBtn: HTMLButtonElement;
  private vodSyncBannerDismissBtn: HTMLButtonElement;
  private currentVideoViewMode: VideoViewMode = "canvas-muted";
  private sessionSummaries: GameSummary[] = [];
  private currentReplayId: string | null = null;

  private stageRenderer: StageRenderer;
  private camera!: Camera;
  private originalCamera: OriginalCameraSimulator | null = null;
  private currentReplay: Replay | null = null;
  private currentLoaded: LoadedReplay | null = null;
  private panels: PlayerPanel[] = [];
  private playback: PlaybackController | null = null;
  private pauseMarkers: PauseMarker[] = [];
  private totalPlaybackFrames = 0;
  private lastFrame: Frame | undefined;
  private matchEvents: MatchEvent[] = [];
  private currentLogEvents: MatchEvent[] = [];
  private perspectivePort: PortIndex | null = null;
  private statsCollapsed = false;
  private characterMetaCollapsed = false;
  private logFilterCollapsed = false;
  private activeLogCategories: Set<
    "recovery" | "ledge" | "angel" | "neutral" | "character" | "debug"
  >;
  private hudOverlayEnabled = false;
  private fpsEnabled = false;
  private fpsIntervalId: number | null = null;
  private fpsFrameCount = 0;
  private lastFpsTimestamp = 0;
  private matchupBaseline: DerivedRates | null = null;
  private onPerspectiveChangedCb?: (port: PortIndex) => void;

  private boundOnKeyDown: (e: KeyboardEvent) => void;
  private boundOnResize: () => void;

  constructor() {
    this.stageCanvas = document.getElementById("stage") as HTMLCanvasElement;
    this.stageWrap = document.getElementById("stageWrap") as HTMLDivElement;
    this.portHud = new PortHud(document.getElementById("stageTopControls")!);
    this.playersEl = document.getElementById("players") as HTMLDivElement;
    this.loadStatus = document.getElementById(
      "loadStatus",
    ) as HTMLSpanElement | null;
    this.stepBackBtn = document.getElementById("stepBack") as HTMLButtonElement;
    this.playPauseBtn = document.getElementById(
      "playPause",
    ) as HTMLButtonElement;
    this.stepForwardBtn = document.getElementById(
      "stepForward",
    ) as HTMLButtonElement;
    this.addNoteBtn = document.getElementById(
      "addNoteBtn",
    ) as HTMLButtonElement;
    this.scrubberBarEl = document.getElementById("scrubberBar") as HTMLElement;
    const scrubberTimelineCanvas = document.getElementById(
      "matchTimelineCanvas",
    ) as HTMLCanvasElement;
    const scrubberThumb = document.getElementById(
      "scrubberThumb",
    ) as HTMLElement;
    this.scrubberPreviewTooltip = document.getElementById(
      "scrubberPreviewTooltip",
    ) as HTMLElement;
    this.scrubberPreviewCanvas = document.getElementById(
      "scrubberPreviewCanvas",
    ) as HTMLCanvasElement;
    this.scrubberPreviewFrameLabel = document.getElementById(
      "scrubberPreviewFrameLabel",
    ) as HTMLElement;
    this.scrubberPreviewPauseLabel = document.getElementById(
      "scrubberPreviewPauseLabel",
    );
    this.playbackStatusBadge = document.getElementById("playbackStatusBadge");
    this.scrubberBar = new ScrubberBar(
      this.scrubberBarEl,
      scrubberTimelineCanvas,
      scrubberThumb,
      {
        onScrubStart: () => {
          this.wasPlayingBeforeScrub = this.playback?.isPlaying ?? false;
          if (this.wasPlayingBeforeScrub) {
            this.playback?.pause();
          }
        },
        onScrubCancel: () => {
          if (this.wasPlayingBeforeScrub) {
            this.playback?.play();
          }
          this.wasPlayingBeforeScrub = false;
        },
        onSeek: (index) => {
          this.dismissQuickAttackOverlay();
          const shouldResume =
            this.wasPlayingBeforeScrub || (this.playback?.isPlaying ?? false);
          this.wasPlayingBeforeScrub = false;
          if (shouldResume) {
            this.playback?.seekAndPlay(index);
          } else {
            this.playback?.seek(index);
          }
        },
        onPreview: (index, clientX) => {
          if (index === null) {
            this.hideScrubberPreview();
          } else {
            this.showScrubberPreview(index, clientX);
          }
        },
      },
    );
    this.frameLabel = document.getElementById("frameLabel") as HTMLSpanElement;
    this.speedMenuContainer = document.getElementById(
      "speedMenuContainer",
    ) as HTMLElement;
    this.speedToggleBtn = document.getElementById(
      "speedToggleBtn",
    ) as HTMLButtonElement;
    this.speedDropdown = document.getElementById(
      "speedDropdown",
    ) as HTMLElement;
    this.speedOptionButtons = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        "#speedDropdown .speed-option-btn",
      ),
    );
    this.twelveCbMatchWidget = document.getElementById(
      "twelveCbMatchWidget",
    ) as HTMLElement;
    this.twelveCbWidgetHeaderTitle = document.getElementById(
      "twelveCbHeaderTitle",
    ) as HTMLHeadingElement;
    this.twelveCbCollapseBtn = document.getElementById(
      "twelveCbCollapseBtn",
    ) as HTMLButtonElement;
    this.twelveCbPlayersContainerEl = document.getElementById(
      "twelveCbPlayersContainer",
    ) as HTMLDivElement;
    this.twelveCbPrevMatchBtn = document.getElementById(
      "twelveCbPrevMatchBtn",
    ) as HTMLButtonElement;
    this.twelveCbNextMatchBtn = document.getElementById(
      "twelveCbNextMatchBtn",
    ) as HTMLButtonElement;
    this.sessionNavWidget = document.getElementById("sessionNavWidget");
    this.sessionPrevGameBtn = document.getElementById(
      "sessionPrevGameBtn",
    ) as HTMLButtonElement | null;
    this.sessionNextGameBtn = document.getElementById(
      "sessionNextGameBtn",
    ) as HTMLButtonElement | null;
    this.sessionNavLabel = document.getElementById(
      "sessionNavLabel",
    ) as HTMLAnchorElement | null;
    this.twelveCbPrevMatchLabel = document.getElementById(
      "twelveCbPrevMatchLabel",
    ) as HTMLSpanElement;
    this.twelveCbNextMatchLabel = document.getElementById(
      "twelveCbNextMatchLabel",
    ) as HTMLSpanElement;

    this.twelveCbCollapseBtn.addEventListener("click", () => {
      this.twelveCbCollapsed = !this.twelveCbCollapsed;
      this.twelveCbMatchWidget.classList.toggle(
        "collapsed",
        this.twelveCbCollapsed,
      );
    });

    this.matchStatsHeaderTitle = document.querySelector(
      "#matchStatsHeader h2",
    ) as HTMLHeadingElement;
    this.matchupLinkWrap = document.getElementById(
      "matchupLinkWrap",
    ) as HTMLDivElement;
    this.matchupLinkBtn = document.getElementById(
      "matchupLinkBtn",
    ) as HTMLButtonElement;
    this.statsCollapseBtn = document.getElementById(
      "statsCollapseBtn",
    ) as HTMLButtonElement;
    this.statsPanel = document.getElementById("statsPanel") as HTMLDivElement;
    this.neutralHeatmapSection = document.getElementById(
      "neutralHeatmapSection",
    ) as HTMLElement;
    this.neutralHeatmapCollapseBtn = document.getElementById(
      "neutralHeatmapCollapseBtn",
    ) as HTMLButtonElement;
    this.neutralHeatmapHeaderTitle = document.querySelector(
      "#neutralHeatmapHeader h2",
    ) as HTMLHeadingElement;
    this.neutralHeatmapPanelBody = document.getElementById(
      "neutralHeatmapPanelBody",
    ) as HTMLDivElement;
    this.neutralHeatmapTargetMeBtn = document.getElementById(
      "neutralHeatmapTargetMeBtn",
    ) as HTMLButtonElement;
    this.neutralHeatmapTargetOpponentBtn = document.getElementById(
      "neutralHeatmapTargetOpponentBtn",
    ) as HTMLButtonElement;
    this.neutralHeatmapAngelToggleLabelText = document.querySelector(
      "#neutralHeatmapAngelToggleLabel span",
    ) as HTMLSpanElement;
    this.neutralHeatmapAngelToggle = document.getElementById(
      "neutralHeatmapAngelToggle",
    ) as HTMLInputElement;
    this.neutralHeatmapCanvas = document.getElementById(
      "neutralHeatmapCanvas",
    ) as HTMLCanvasElement;
    this.statsEmpty = document.getElementById(
      "statsEmpty",
    ) as HTMLParagraphElement;
    this.characterMetaWidget = document.getElementById(
      "characterMetaWidget",
    ) as HTMLElement;
    this.characterMetaHeaderTitle = document.getElementById(
      "characterMetaHeaderTitle",
    ) as HTMLHeadingElement;
    this.characterMetaCollapseBtn = document.getElementById(
      "characterMetaCollapseBtn",
    ) as HTMLButtonElement;
    this.characterMetaPanel = document.getElementById(
      "characterMetaPanel",
    ) as HTMLDivElement;
    this.logFilterWidget = document.getElementById(
      "logFilterWidget",
    ) as HTMLElement;
    this.logFilterHeaderTitle = document.getElementById(
      "logFilterHeaderTitle",
    ) as HTMLHeadingElement;
    this.logFilterCollapseBtn = document.getElementById(
      "logFilterCollapseBtn",
    ) as HTMLButtonElement;
    this.logFilterPanel = document.getElementById(
      "logFilterPanel",
    ) as HTMLDivElement;
    this.logFilterChips = document.getElementById(
      "logFilterChips",
    ) as HTMLDivElement;
    this.stageOverlay = document.getElementById(
      "stageOverlay",
    ) as HTMLDivElement;
    this.stageOverlayList = document.getElementById(
      "stageOverlayList",
    ) as HTMLDivElement;
    this.qaOverlayExitBtn = document.getElementById(
      "qaOverlayExitBtn",
    ) as HTMLButtonElement;
    this.qaOverlayExitBtn.addEventListener("click", () => {
      this.dismissQuickAttackOverlay();
    });
    this.hudToggleBtn = document.getElementById(
      "hudToggleBtn",
    ) as HTMLButtonElement;
    this.fpsToggleBtn = document.getElementById(
      "fpsToggleBtn",
    ) as HTMLButtonElement;
    this.zoneToggleBtn = document.getElementById(
      "zoneToggleBtn",
    ) as HTMLButtonElement;
    this.skeletonToggleBtn = document.getElementById(
      "skeletonToggleBtn",
    ) as HTMLButtonElement;
    this.animationToggleBtn = document.getElementById(
      "animationToggleBtn",
    ) as HTMLButtonElement;
    this.holdAttackPoseBtn = document.getElementById(
      "holdAttackPoseBtn",
    ) as HTMLButtonElement | null;
    this.poseFilterCollapseBtn = document.getElementById(
      "poseFilterCollapseBtn",
    ) as HTMLButtonElement | null;
    this.poseFilterPanel = document.getElementById(
      "poseFilterPanel",
    ) as HTMLDivElement | null;
    this.poseFilterList = document.getElementById(
      "poseFilterList",
    ) as HTMLDivElement | null;
    this.poseFilterCountEl = document.getElementById(
      "poseFilterCount",
    ) as HTMLSpanElement | null;
    this.poseFilterAllOnBtn = document.getElementById(
      "poseFilterAllOnBtn",
    ) as HTMLButtonElement | null;
    this.poseFilterAllOffBtn = document.getElementById(
      "poseFilterAllOffBtn",
    ) as HTMLButtonElement | null;
    this.fpsDisplay = document.getElementById("fpsDisplay") as HTMLDivElement;

    this.recoveryWidget = document.getElementById(
      "recoveryWidget",
    ) as HTMLElement;
    this.recoveryCollapseBtn = document.getElementById(
      "recoveryCollapseBtn",
    ) as HTMLButtonElement;
    this.recoveryWidgetTitleEl = document.getElementById(
      "recoveryWidgetTitle",
    ) as HTMLHeadingElement;
    this.recoveryList = document.getElementById(
      "recoveryList",
    ) as HTMLDivElement;

    this.edgeGuardWidget = document.getElementById(
      "edgeGuardWidget",
    ) as HTMLElement;
    this.edgeGuardCollapseBtn = document.getElementById(
      "edgeGuardCollapseBtn",
    ) as HTMLButtonElement;
    this.edgeGuardWidgetTitleEl = document.getElementById(
      "edgeGuardWidgetTitle",
    ) as HTMLHeadingElement;
    this.edgeGuardList = document.getElementById(
      "edgeGuardList",
    ) as HTMLDivElement;

    this.ledgeGetupWidget = document.getElementById(
      "ledgeGetupWidget",
    ) as HTMLElement;
    this.ledgeGetupCollapseBtn = document.getElementById(
      "ledgeGetupCollapseBtn",
    ) as HTMLButtonElement;
    this.ledgeGetupWidgetTitleEl = document.getElementById(
      "ledgeGetupWidgetTitle",
    ) as HTMLHeadingElement;
    this.ledgeGetupList = document.getElementById(
      "ledgeGetupList",
    ) as HTMLDivElement;

    this.ledgeTrapWidget = document.getElementById(
      "ledgeTrapWidget",
    ) as HTMLElement;
    this.ledgeTrapCollapseBtn = document.getElementById(
      "ledgeTrapCollapseBtn",
    ) as HTMLButtonElement;
    this.ledgeTrapWidgetTitleEl = document.getElementById(
      "ledgeTrapWidgetTitle",
    ) as HTMLHeadingElement;
    this.ledgeTrapList = document.getElementById(
      "ledgeTrapList",
    ) as HTMLDivElement;

    this.neutralSidebar = document.getElementById(
      "neutralSidebar",
    ) as HTMLElement;
    this.neutralHitsWidget = document.getElementById(
      "neutralHitsWidget",
    ) as HTMLElement;
    this.sidebar = document.getElementById("sidebar") as HTMLElement;
    this.collapseLeftSidebarBtn = document.getElementById(
      "collapseLeftSidebarBtn",
    ) as HTMLButtonElement;
    this.expandLeftSidebarBtn = document.getElementById(
      "expandLeftSidebarBtn",
    ) as HTMLButtonElement;
    this.expandLeftSidebarLabel = document.getElementById(
      "expandLeftSidebarLabel",
    ) as HTMLSpanElement;
    this.collapseRightSidebarBtn = document.getElementById(
      "collapseRightSidebarBtn",
    ) as HTMLButtonElement;
    this.expandRightSidebarBtn = document.getElementById(
      "expandRightSidebarBtn",
    ) as HTMLButtonElement;
    this.expandRightSidebarLabel = document.getElementById(
      "expandRightSidebarLabel",
    ) as HTMLSpanElement;
    this.statsSidebarHeaderTitle = document.getElementById(
      "statsSidebarHeaderTitle",
    ) as HTMLHeadingElement;
    this.stageExpandBtn = document.getElementById(
      "stageExpandBtn",
    ) as HTMLButtonElement;
    this.stageBgBtn = document.getElementById(
      "stageBgBtn",
    ) as HTMLButtonElement;
    this.playlistBar = document.getElementById("playlistBar") as HTMLDivElement;
    this.playlistLabel = document.getElementById(
      "playlistLabel",
    ) as HTMLSpanElement;
    this.playlistPrevBtn = document.getElementById(
      "playlistPrevBtn",
    ) as HTMLButtonElement;
    this.playlistNextBtn = document.getElementById(
      "playlistNextBtn",
    ) as HTMLButtonElement;
    this.playlistAutoplayToggle = document.getElementById(
      "playlistAutoplayToggle",
    ) as HTMLInputElement;
    this.playlistCloseBtn = document.getElementById(
      "playlistCloseBtn",
    ) as HTMLButtonElement;
    this.neutralHitsWidgetTitleEl = document.getElementById(
      "neutralHitsWidgetTitle",
    ) as HTMLHeadingElement;
    this.neutralHitsList = document.getElementById(
      "neutralHitsList",
    ) as HTMLDivElement;

    this.combosWidget = document.getElementById("combosWidget") as HTMLElement;
    this.combosCollapseBtn = document.getElementById(
      "combosCollapseBtn",
    ) as HTMLButtonElement;
    this.combosWidgetTitleEl = document.getElementById(
      "combosWidgetTitle",
    ) as HTMLHeadingElement;
    this.combosList = document.getElementById("combosList") as HTMLDivElement;

    this.microStatsWidget = document.getElementById(
      "microStatsWidget",
    ) as HTMLElement;
    this.microStatsCollapseBtn = document.getElementById(
      "microStatsCollapseBtn",
    ) as HTMLButtonElement;
    this.microStatsWidgetTitleEl = document.getElementById(
      "microStatsWidgetTitle",
    ) as HTMLHeadingElement;
    this.microStatsList = document.getElementById(
      "microStatsList",
    ) as HTMLDivElement;

    this.diWidget = document.getElementById("diWidget") as HTMLElement;
    this.diCollapseBtn = document.getElementById(
      "diCollapseBtn",
    ) as HTMLButtonElement;
    this.diWidgetTitleEl = document.getElementById(
      "diWidgetTitle",
    ) as HTMLHeadingElement;
    this.diList = document.getElementById("diList") as HTMLDivElement;

    this.cameraWidget = document.getElementById("cameraWidget") as HTMLElement;
    this.cameraWidgetTitleEl = document.getElementById(
      "cameraWidgetTitle",
    ) as HTMLHeadingElement;
    this.cameraCollapseBtn = document.getElementById(
      "cameraCollapseBtn",
    ) as HTMLButtonElement;
    this.cameraPanelBodyEl = document.getElementById(
      "cameraPanelBody",
    ) as HTMLElement;
    this.inputViewRawBtn = document.getElementById(
      "inputViewRawBtn",
    ) as HTMLButtonElement;
    this.inputViewAppliedBtn = document.getElementById(
      "inputViewAppliedBtn",
    ) as HTMLButtonElement;
    this.inputViewRawBtn.addEventListener("click", () => {
      this.setInputViewMode("raw");
    });
    this.inputViewAppliedBtn.addEventListener("click", () => {
      this.setInputViewMode("applied");
    });
    this.applyInputViewMode();
    this.cameraLockBtn = document.getElementById(
      "cameraLockBtn",
    ) as HTMLButtonElement;
    this.cameraControls = document.getElementById(
      "cameraControls",
    ) as HTMLElement;
    this.cameraZoomOutBtn = document.getElementById(
      "cameraZoomOutBtn",
    ) as HTMLButtonElement;
    this.cameraZoomInBtn = document.getElementById(
      "cameraZoomInBtn",
    ) as HTMLButtonElement;
    this.cameraZoomSlider = document.getElementById(
      "cameraZoomSlider",
    ) as HTMLInputElement;
    // Derived from Camera.MAX_ZOOM_LEVEL rather than trusting index.html's
    // static max attribute to stay in sync with it by hand.
    this.cameraZoomSlider.max = String(Camera.MAX_ZOOM_LEVEL);
    this.cameraZoomSlider.min = String(Camera.MIN_ZOOM_LEVEL);
    this.cameraPanUpBtn = document.getElementById(
      "cameraPanUpBtn",
    ) as HTMLButtonElement;
    this.cameraPanLeftBtn = document.getElementById(
      "cameraPanLeftBtn",
    ) as HTMLButtonElement;
    this.cameraPanRightBtn = document.getElementById(
      "cameraPanRightBtn",
    ) as HTMLButtonElement;
    this.cameraPanDownBtn = document.getElementById(
      "cameraPanDownBtn",
    ) as HTMLButtonElement;
    this.cameraPanResetBtn = document.getElementById(
      "cameraPanResetBtn",
    ) as HTMLButtonElement;
    this.cameraCollapseBtn.addEventListener("click", () => {
      const collapsed = this.cameraCollapseBtn.classList.toggle("collapsed");
      this.cameraPanelBodyEl.hidden = collapsed;
      this.cameraCollapseBtn.setAttribute("aria-expanded", String(!collapsed));
    });
    this.cameraLockBtn.addEventListener("click", () => {
      this.toggleCameraLock();
    });
    this.cameraZoomOutBtn.addEventListener("click", () => {
      this.camera.setZoomLevel(
        this.camera.getZoomLevel() / Camera.ZOOM_STEP_FACTOR,
      );
      this.syncCameraZoomSlider();
      this.rerenderCurrentFrame();
    });
    this.cameraZoomInBtn.addEventListener("click", () => {
      this.camera.setZoomLevel(
        this.camera.getZoomLevel() * Camera.ZOOM_STEP_FACTOR,
      );
      this.syncCameraZoomSlider();
      this.rerenderCurrentFrame();
    });
    this.cameraZoomSlider.addEventListener("input", () => {
      this.camera.setZoomLevel(Number(this.cameraZoomSlider.value));
      this.rerenderCurrentFrame();
    });
    const panStep = (dx: number, dy: number) => {
      this.camera.panByViewFraction(dx, dy);
      this.rerenderCurrentFrame();
    };
    this.cameraPanUpBtn.addEventListener("click", () => panStep(0, 0.15));
    this.cameraPanLeftBtn.addEventListener("click", () => panStep(-0.15, 0));
    this.cameraPanRightBtn.addEventListener("click", () => panStep(0.15, 0));
    this.cameraPanDownBtn.addEventListener("click", () => panStep(0, -0.15));
    this.cameraPanResetBtn.addEventListener("click", () => {
      this.recenterCamera();
    });
    this.stageCanvas.addEventListener("mousedown", (e) => {
      if (!this.camera.isLocked()) return;
      e.preventDefault();
      this.cameraDragging = true;
    });
    window.addEventListener("mousemove", (e) => {
      if (!this.cameraDragging) return;
      // movementX/Y (not offsetX/Y, which are relative to whatever element
      // the cursor happens to be over) is the raw pixel delta since the
      // last mousemove - exactly what a drag-to-pan needs, and this
      // listener is on window so dragging isn't clipped to the canvas.
      this.camera.panByScreenDelta(e.movementX, e.movementY);
      this.rerenderCurrentFrame();
    });
    window.addEventListener("mouseup", () => {
      this.cameraDragging = false;
    });
    this.stageCanvas.addEventListener(
      "wheel",
      (e) => {
        if (!this.camera.isLocked()) return;
        e.preventDefault();
        const rect = this.stageCanvas.getBoundingClientRect();
        const screenX = e.clientX - rect.left;
        const screenY = e.clientY - rect.top;
        // A flat factor per wheel event (the previous approach) ignores how
        // much was actually scrolled - a trackpad fires many small events
        // per gesture where a mouse wheel fires few large ones, so a flat
        // 10%/event compounded far too fast on a trackpad. Scale instead by
        // deltaY's own magnitude (clamped so one freak large delta can't
        // jump zoom too far), exponentially so it composes smoothly across
        // many small events without overshooting.
        const clampedDeltaY = Math.max(-100, Math.min(100, e.deltaY));
        const factor = Math.exp(-clampedDeltaY * 0.0015);
        this.camera.zoomAtScreenPoint(factor, screenX, screenY);
        this.syncCameraZoomSlider();
        this.rerenderCurrentFrame();
      },
      { passive: false },
    );

    this.replayInfoWidget = document.getElementById(
      "replayInfoWidget",
    ) as HTMLElement;
    this.replayInfoCollapseBtn = document.getElementById(
      "replayInfoCollapseBtn",
    ) as HTMLButtonElement;
    this.replayInfoHeaderTitle = document.getElementById(
      "replayInfoHeaderTitle",
    ) as HTMLHeadingElement;
    this.replayInfoPanel = document.getElementById(
      "replayInfoPanel",
    ) as HTMLDivElement;
    this.replayInfoFileLabel = document.getElementById(
      "replayInfoFileLabel",
    ) as HTMLSpanElement;
    this.replayInfoFileName = document.getElementById(
      "replayInfoFileName",
    ) as HTMLSpanElement;
    this.replayInfoDateLabel = document.getElementById(
      "replayInfoDateLabel",
    ) as HTMLSpanElement;
    this.replayInfoDateLocal = document.getElementById(
      "replayInfoDateLocal",
    ) as HTMLSpanElement;
    this.replayInfoGoodNameLabel = document.getElementById(
      "replayInfoGoodNameLabel",
    ) as HTMLSpanElement;
    this.replayInfoGoodName = document.getElementById(
      "replayInfoGoodName",
    ) as HTMLSpanElement;
    this.replayInfoSpecVersionLabel = document.getElementById(
      "replayInfoSpecVersionLabel",
    ) as HTMLSpanElement;
    this.replayInfoSpecVersion = document.getElementById(
      "replayInfoSpecVersion",
    ) as HTMLSpanElement;
    this.replayInfoSchemaVersionLabel = document.getElementById(
      "replayInfoSchemaVersionLabel",
    ) as HTMLSpanElement;
    this.replayInfoSchemaVersion = document.getElementById(
      "replayInfoSchemaVersion",
    ) as HTMLSpanElement;
    this.replayInfoGameFamilyLabel = document.getElementById(
      "replayInfoGameFamilyLabel",
    ) as HTMLSpanElement;
    this.replayInfoGameFamily = document.getElementById(
      "replayInfoGameFamily",
    ) as HTMLSpanElement;
    this.replayInfoClientNameLabel = document.getElementById(
      "replayInfoClientNameLabel",
    ) as HTMLSpanElement;
    this.replayInfoClientName = document.getElementById(
      "replayInfoClientName",
    ) as HTMLSpanElement;
    this.replayInfoDurationLabel = document.getElementById(
      "replayInfoDurationLabel",
    ) as HTMLSpanElement;
    this.replayInfoDuration = document.getElementById(
      "replayInfoDuration",
    ) as HTMLSpanElement;
    this.replayInfoEndReasonLabel = document.getElementById(
      "replayInfoEndReasonLabel",
    ) as HTMLSpanElement;
    this.replayInfoEndReason = document.getElementById(
      "replayInfoEndReason",
    ) as HTMLSpanElement;
    this.replayInfoSizeLabel = document.getElementById(
      "replayInfoSizeLabel",
    ) as HTMLSpanElement;
    this.replayInfoSize = document.getElementById(
      "replayInfoSize",
    ) as HTMLSpanElement;
    this.replayInfoVideoLabel = document.getElementById(
      "replayInfoVideoLabel",
    ) as HTMLSpanElement;
    this.replayInfoVideoValue = document.getElementById(
      "replayInfoVideoValue",
    ) as HTMLSpanElement;
    this.replayInfoRngSeedRow = document.getElementById(
      "replayInfoRngSeedRow",
    ) as HTMLDivElement;
    this.replayInfoRngSeedLabel = document.getElementById(
      "replayInfoRngSeedLabel",
    ) as HTMLSpanElement;
    this.replayInfoRngSeed = document.getElementById(
      "replayInfoRngSeed",
    ) as HTMLSpanElement;
    this.replayInfoRegionRow = document.getElementById(
      "replayInfoRegionRow",
    ) as HTMLDivElement;
    this.replayInfoRegionLabel = document.getElementById(
      "replayInfoRegionLabel",
    ) as HTMLSpanElement;
    this.replayInfoRegion = document.getElementById(
      "replayInfoRegion",
    ) as HTMLSpanElement;
    this.replayInfoRemixSettingsDetails = document.getElementById(
      "replayInfoRemixSettingsDetails",
    ) as HTMLDetailsElement;
    this.replayInfoRemixSettingsHeading = document.getElementById(
      "replayInfoRemixSettingsHeading",
    ) as HTMLElement;
    this.replayInfoGameplaySettingsSubheading = document.getElementById(
      "replayInfoGameplaySettingsSubheading",
    ) as HTMLElement;
    this.replayInfoGameplaySettingsRows = document.getElementById(
      "replayInfoGameplaySettingsRows",
    ) as HTMLDivElement;
    this.replayInfoStageSettingsSubheading = document.getElementById(
      "replayInfoStageSettingsSubheading",
    ) as HTMLElement;
    this.replayInfoStageSettingsRows = document.getElementById(
      "replayInfoStageSettingsRows",
    ) as HTMLDivElement;

    this.youtubePlayerWrap = document.getElementById(
      "youtubePlayerWrap",
    ) as HTMLDivElement;
    this.vodWidget = document.getElementById("vodWidget") as HTMLElement;
    this.vodWidgetHeaderTitle = document.getElementById(
      "vodHeaderTitle",
    ) as HTMLHeadingElement;
    this.vodModeLabel = document.getElementById(
      "vodModeLabel",
    ) as HTMLSpanElement;
    this.vodSyncLabel = document.getElementById(
      "vodSyncLabel",
    ) as HTMLSpanElement;
    this.vodAnnotatorBtn = document.getElementById(
      "vodAnnotatorBtn",
    ) as HTMLButtonElement;
    this.vodAnnotatorBtn.addEventListener("click", () => {
      const link = this.currentReplayId
        ? loadVideoLink(this.currentReplayId)
        : null;
      if (link) this.openInVodAnnotator(link.videoId, link.offsetSeconds);
    });
    this.vodYoutubeLink = document.getElementById(
      "vodYoutubeLink",
    ) as HTMLAnchorElement;
    this.viewModePipBtn = document.getElementById(
      "viewModePipBtn",
    ) as HTMLButtonElement;
    this.viewModeVideoBtn = document.getElementById(
      "viewModeVideoBtn",
    ) as HTMLButtonElement;
    this.viewModeCanvasMutedBtn = document.getElementById(
      "viewModeCanvasMutedBtn",
    ) as HTMLButtonElement;
    this.nudgeMinus1sBtn = document.getElementById(
      "nudgeMinus1sBtn",
    ) as HTMLButtonElement;
    this.nudgeMinus1fBtn = document.getElementById(
      "nudgeMinus1fBtn",
    ) as HTMLButtonElement;
    this.nudgePlus1fBtn = document.getElementById(
      "nudgePlus1fBtn",
    ) as HTMLButtonElement;
    this.nudgePlus1sBtn = document.getElementById(
      "nudgePlus1sBtn",
    ) as HTMLButtonElement;
    this.pipCloseBtn = document.getElementById(
      "pipCloseBtn",
    ) as HTMLButtonElement;
    this.pipVideoCatcher = document.getElementById(
      "pipVideoCatcher",
    ) as HTMLDivElement;

    this.vodLinkDisplayRow = document.getElementById(
      "vodLinkDisplayRow",
    ) as HTMLDivElement;
    this.vodEditLinkBtn = document.getElementById(
      "vodEditLinkBtn",
    ) as HTMLButtonElement;
    this.vodLinkEditRow = document.getElementById(
      "vodLinkEditRow",
    ) as HTMLDivElement;
    this.videoUrlInput = document.getElementById(
      "videoUrlInput",
    ) as HTMLInputElement;
    this.videoOffsetInput = document.getElementById(
      "videoOffsetInput",
    ) as HTMLInputElement;
    this.offsetManualBadge = document.getElementById(
      "offsetManualBadge",
    ) as HTMLSpanElement;
    this.offsetManualBadgeLabel = document.getElementById(
      "offsetManualBadgeLabel",
    ) as HTMLSpanElement;
    this.clearOffsetOverrideBtn = document.getElementById(
      "clearOffsetOverrideBtn",
    ) as HTMLButtonElement;
    this.videoLinkError = document.getElementById(
      "videoLinkError",
    ) as HTMLDivElement;
    this.videoUnlinkBtn = document.getElementById(
      "videoUnlinkBtn",
    ) as HTMLButtonElement;
    this.unlinkSessionBtn = document.getElementById(
      "unlinkSessionBtn",
    ) as HTMLButtonElement;
    this.videoLinkCancelBtn = document.getElementById(
      "videoLinkCancelBtn",
    ) as HTMLButtonElement;
    this.videoLinkSaveBtn = document.getElementById(
      "videoLinkSaveBtn",
    ) as HTMLButtonElement;
    this.vodSyncBanner = document.getElementById(
      "vodSyncBanner",
    ) as HTMLDivElement;
    this.vodSyncBannerText = document.getElementById(
      "vodSyncBannerText",
    ) as HTMLSpanElement;
    this.syncSessionVideosBtn = document.getElementById(
      "syncSessionVideosBtn",
    ) as HTMLButtonElement;
    this.vodSyncBannerDismissBtn = document.getElementById(
      "vodSyncBannerDismissBtn",
    ) as HTMLButtonElement;

    this.youtubeSync = new YouTubeSyncController(
      "youtubePlayerContainer",
      () => this.playback?.currentIndex ?? 0,
      (targetFrame) => {
        if (this.playback) {
          this.playback.seek(targetFrame);
        }
      },
      (playing) => {
        if (!this.playback) return;
        if (playing && !this.playback.isPlaying) {
          this.playback.play();
        } else if (!playing && this.playback.isPlaying) {
          this.playback.pause();
        }
      },
      (mode) => {
        this.applyVideoViewMode(mode);
      },
      (data) => {
        this.updateVideoSyncUI(data);
      },
      () => this.playback?.minIndex ?? 0,
      () => this.pauseMarkers,
    );

    this.stageRenderer = new StageRenderer(this.stageCanvas, { portHud: true });
    this.stageRenderer.setMagnifierEnabled(true);

    try {
      const savedBg = localStorage.getItem(
        "rmgr-viewer-bg",
      ) as BackgroundTheme | null;
      if (
        savedBg === "grid" ||
        savedBg === "mountain" ||
        savedBg === "beach" ||
        savedBg === "autumn"
      ) {
        this.stageRenderer.setBackgroundTheme(savedBg);
      }
    } catch {
      // Ignore localStorage read error
    }
    this.updateBackgroundBtnState();

    try {
      // Defaults OFF (only "true" turns it on) - this used to default ON
      // for anyone who'd never touched the toggle, which is exactly what
      // we don't want.
      this.hudOverlayEnabled =
        localStorage.getItem("rmgr-viewer-hud") === "true";
    } catch {
      // Ignore localStorage read error
    }

    try {
      const savedCats = localStorage.getItem("rmgr-viewer-log-categories");
      if (savedCats) {
        this.activeLogCategories = new Set(JSON.parse(savedCats));
      } else {
        this.activeLogCategories = new Set([
          "recovery",
          "ledge",
          "angel",
          "neutral",
          "character",
        ]);
      }
    } catch {
      this.activeLogCategories = new Set([
        "recovery",
        "ledge",
        "angel",
        "neutral",
        "character",
      ]);
    }

    this.boundOnKeyDown = (e: KeyboardEvent) => this.handleKeyDown(e);
    this.boundOnResize = () => {
      // Re-resolve from the persisted preference (not currentVideoViewMode,
      // which may already be a mobile-forced-down value) so resizing back
      // up past the mobile breakpoint restores PiP instead of getting
      // stuck on whatever it was downgraded to.
      const desiredMode = this.youtubeSync.getLinkData()?.viewMode;
      if (desiredMode) {
        this.applyVideoViewMode(desiredMode);
      } else {
        this.resizeStageCanvas();
      }
    };

    this.initEventListeners();
  }

  private initEventListeners(): void {
    this.statsCollapseBtn.addEventListener("click", () => {
      this.statsCollapsed = !this.statsCollapsed;
      this.statsPanel.hidden = this.statsCollapsed;
      this.statsCollapseBtn.classList.toggle("collapsed", this.statsCollapsed);
    });

    this.neutralHeatmapCollapseBtn.addEventListener("click", () => {
      this.neutralHeatmapCollapsed = !this.neutralHeatmapCollapsed;
      this.neutralHeatmapPanelBody.hidden = this.neutralHeatmapCollapsed;
      this.neutralHeatmapCollapseBtn.classList.toggle(
        "collapsed",
        this.neutralHeatmapCollapsed,
      );
    });

    this.neutralHeatmapTargetMeBtn.addEventListener("click", () => {
      if (this.neutralHeatmapTarget === "me") return;
      this.neutralHeatmapTarget = "me";
      this.neutralHeatmapTargetMeBtn.classList.add("active");
      this.neutralHeatmapTargetOpponentBtn.classList.remove("active");
      this.updateNeutralHeatmapAngelToggleLabel();
      if (this.currentReplay) {
        this.renderNeutralHeatmapPanel(this.currentReplay);
      }
    });

    this.neutralHeatmapTargetOpponentBtn.addEventListener("click", () => {
      if (this.neutralHeatmapTarget === "opponent") return;
      this.neutralHeatmapTarget = "opponent";
      this.neutralHeatmapTargetOpponentBtn.classList.add("active");
      this.neutralHeatmapTargetMeBtn.classList.remove("active");
      this.updateNeutralHeatmapAngelToggleLabel();
      if (this.currentReplay) {
        this.renderNeutralHeatmapPanel(this.currentReplay);
      }
    });

    this.neutralHeatmapAngelToggle.addEventListener("change", () => {
      if (this.currentReplay) {
        this.renderNeutralHeatmapPanel(this.currentReplay);
      }
    });

    // Re-render the heatmap and stage scenery whenever the theme changes so the
    // stage/platform outlines and day/night scenery switch immediately.
    const themeObserver = new MutationObserver(() => {
      this.stageRenderer.invalidateBackground();
      if (this.currentReplay) {
        if (!this.neutralHeatmapSection.hidden) {
          this.renderNeutralHeatmapPanel(this.currentReplay);
        }
        if (this.lastFrame && !(this.playback?.isPlaying ?? false)) {
          this.renderFrame(this.lastFrame, this.playback?.currentIndex ?? 0);
        }
      }
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    this.recoveryCollapseBtn.addEventListener("click", () => {
      this.recoveryCollapsed = !this.recoveryCollapsed;
      this.recoveryList.hidden = this.recoveryCollapsed;
      this.recoveryCollapseBtn.classList.toggle(
        "collapsed",
        this.recoveryCollapsed,
      );
    });

    this.edgeGuardCollapseBtn.addEventListener("click", () => {
      this.edgeGuardCollapsed = !this.edgeGuardCollapsed;
      this.edgeGuardList.hidden = this.edgeGuardCollapsed;
      this.edgeGuardCollapseBtn.classList.toggle(
        "collapsed",
        this.edgeGuardCollapsed,
      );
    });

    this.ledgeGetupCollapseBtn.addEventListener("click", () => {
      this.ledgeGetupCollapsed = !this.ledgeGetupCollapsed;
      this.ledgeGetupList.hidden = this.ledgeGetupCollapsed;
      this.ledgeGetupCollapseBtn.classList.toggle(
        "collapsed",
        this.ledgeGetupCollapsed,
      );
    });

    this.ledgeTrapCollapseBtn.addEventListener("click", () => {
      this.ledgeTrapCollapsed = !this.ledgeTrapCollapsed;
      this.ledgeTrapList.hidden = this.ledgeTrapCollapsed;
      this.ledgeTrapCollapseBtn.classList.toggle(
        "collapsed",
        this.ledgeTrapCollapsed,
      );
    });

    this.combosCollapseBtn.addEventListener("click", () => {
      this.combosCollapsed = !this.combosCollapsed;
      this.combosList.hidden = this.combosCollapsed;
      this.combosCollapseBtn.classList.toggle(
        "collapsed",
        this.combosCollapsed,
      );
    });

    this.microStatsCollapseBtn.addEventListener("click", () => {
      this.microStatsCollapsed = !this.microStatsCollapsed;
      this.microStatsList.hidden = this.microStatsCollapsed;
      this.microStatsCollapseBtn.classList.toggle(
        "collapsed",
        this.microStatsCollapsed,
      );
    });

    this.diCollapseBtn.addEventListener("click", () => {
      this.diCollapsed = !this.diCollapsed;
      this.diList.hidden = this.diCollapsed;
      this.diCollapseBtn.classList.toggle("collapsed", this.diCollapsed);
    });

    this.characterMetaCollapseBtn.addEventListener("click", () => {
      this.characterMetaCollapsed = !this.characterMetaCollapsed;
      this.characterMetaPanel.hidden = this.characterMetaCollapsed;
      this.characterMetaCollapseBtn.classList.toggle(
        "collapsed",
        this.characterMetaCollapsed,
      );
    });

    this.logFilterCollapseBtn.addEventListener("click", () => {
      this.logFilterCollapsed = !this.logFilterCollapsed;
      this.logFilterPanel.hidden = this.logFilterCollapsed;
      this.logFilterCollapseBtn.classList.toggle(
        "collapsed",
        this.logFilterCollapsed,
      );
    });

    this.poseFilterCollapseBtn?.addEventListener("click", () => {
      this.poseFilterCollapsed = !this.poseFilterCollapsed;
      if (this.poseFilterPanel) {
        this.poseFilterPanel.hidden = this.poseFilterCollapsed;
      }
      this.poseFilterCollapseBtn?.classList.toggle(
        "collapsed",
        this.poseFilterCollapsed,
      );
    });

    this.replayInfoCollapseBtn.addEventListener("click", () => {
      this.replayInfoCollapsed = !this.replayInfoCollapsed;
      this.replayInfoPanel.hidden = this.replayInfoCollapsed;
      this.replayInfoCollapseBtn.classList.toggle(
        "collapsed",
        this.replayInfoCollapsed,
      );
    });

    this.hudToggleBtn.addEventListener("click", () => {
      this.hudOverlayEnabled = !this.hudOverlayEnabled;
      this.hudToggleBtn.classList.toggle("active", this.hudOverlayEnabled);
      try {
        localStorage.setItem("rmgr-viewer-hud", String(this.hudOverlayEnabled));
      } catch {
        // Ignore localStorage write error
      }
      this.updateEventLogHighlight(this.playback?.currentIndex ?? 0);
    });

    this.hudToggleBtn.classList.toggle("active", this.hudOverlayEnabled);

    try {
      this.fpsEnabled = localStorage.getItem("rmgr-viewer-fps") === "true";
    } catch {
      this.fpsEnabled = false;
    }
    this.fpsToggleBtn.classList.toggle("active", this.fpsEnabled);
    this.fpsDisplay.hidden = !this.fpsEnabled;
    this.fpsDisplay.textContent = "0.0 FPS";

    this.fpsToggleBtn.addEventListener("click", () => {
      this.fpsEnabled = !this.fpsEnabled;
      this.fpsToggleBtn.classList.toggle("active", this.fpsEnabled);
      this.fpsDisplay.hidden = !this.fpsEnabled;
      try {
        localStorage.setItem("rmgr-viewer-fps", String(this.fpsEnabled));
      } catch {
        // Ignore localStorage write error
      }
      if (this.fpsEnabled) {
        this.startFpsTracking();
      } else {
        this.stopFpsTracking();
      }
    });

    try {
      this.zoneOverlayEnabled =
        localStorage.getItem("rmgr-viewer-zone") === "true";
    } catch {
      this.zoneOverlayEnabled = false;
    }
    this.zoneToggleBtn.classList.toggle("active", this.zoneOverlayEnabled);
    this.stageRenderer.setShowRecoveryZone(this.zoneOverlayEnabled);
    this.zoneToggleBtn.addEventListener("click", () => {
      this.zoneOverlayEnabled = !this.zoneOverlayEnabled;
      this.zoneToggleBtn.classList.toggle("active", this.zoneOverlayEnabled);
      this.stageRenderer.setShowRecoveryZone(this.zoneOverlayEnabled);
      try {
        localStorage.setItem(
          "rmgr-viewer-zone",
          String(this.zoneOverlayEnabled),
        );
      } catch {
        // Ignore localStorage write error
      }
      // Redraw now, so it shows even while paused.
      if (this.lastFrame && this.currentReplay) {
        this.renderFrame(this.lastFrame, this.playback?.currentIndex ?? 0);
      }
    });

    try {
      this.animationModeEnabled =
        localStorage.getItem("rmgr-viewer-animation") === "true";
    } catch {
      this.animationModeEnabled = false;
    }
    this.animationToggleBtn.classList.toggle(
      "active",
      this.animationModeEnabled,
    );
    this.stageRenderer.setAnimationMode(this.animationModeEnabled);
    this.animationToggleBtn.addEventListener("click", () => {
      this.animationModeEnabled = !this.animationModeEnabled;
      this.animationToggleBtn.classList.toggle(
        "active",
        this.animationModeEnabled,
      );
      this.stageRenderer.setAnimationMode(this.animationModeEnabled);
      try {
        localStorage.setItem(
          "rmgr-viewer-animation",
          String(this.animationModeEnabled),
        );
      } catch {
        // Ignore localStorage write error
      }
      // Redraw now, so it shows even while paused.
      if (this.lastFrame && this.currentReplay) {
        this.renderFrame(this.lastFrame, this.playback?.currentIndex ?? 0);
      }
    });

    try {
      this.skeletonModeEnabled =
        localStorage.getItem("rmgr-viewer-skeleton") === "true";
    } catch {
      this.skeletonModeEnabled = false;
    }
    this.skeletonToggleBtn.classList.toggle("active", this.skeletonModeEnabled);
    this.stageRenderer.setSkeletonMode(this.skeletonModeEnabled);
    this.skeletonToggleBtn.addEventListener("click", () => {
      this.skeletonModeEnabled = !this.skeletonModeEnabled;
      this.skeletonToggleBtn.classList.toggle(
        "active",
        this.skeletonModeEnabled,
      );
      this.stageRenderer.setSkeletonMode(this.skeletonModeEnabled);
      try {
        localStorage.setItem(
          "rmgr-viewer-skeleton",
          String(this.skeletonModeEnabled),
        );
      } catch {
        // Ignore localStorage write error
      }
      // Redraw now, so it shows even while paused.
      if (this.lastFrame && this.currentReplay) {
        this.renderFrame(this.lastFrame, this.playback?.currentIndex ?? 0);
      }
    });

    if (this.holdAttackPoseBtn) {
      try {
        this.holdAttackPoseUntilEnd =
          localStorage.getItem("rmgr-viewer-hold-attack-pose") !== "false";
      } catch {
        this.holdAttackPoseUntilEnd = true;
      }
      this.holdAttackPoseBtn.classList.toggle(
        "active",
        this.holdAttackPoseUntilEnd,
      );
      this.stageRenderer.setHoldAttackPoseUntilEnd(this.holdAttackPoseUntilEnd);
      this.holdAttackPoseBtn.addEventListener("click", () => {
        this.holdAttackPoseUntilEnd = !this.holdAttackPoseUntilEnd;
        this.holdAttackPoseBtn?.classList.toggle(
          "active",
          this.holdAttackPoseUntilEnd,
        );
        this.stageRenderer.setHoldAttackPoseUntilEnd(
          this.holdAttackPoseUntilEnd,
        );
        try {
          localStorage.setItem(
            "rmgr-viewer-hold-attack-pose",
            String(this.holdAttackPoseUntilEnd),
          );
        } catch {
          // Ignore localStorage write error
        }
        if (this.lastFrame && this.currentReplay) {
          this.renderFrame(this.lastFrame, this.playback?.currentIndex ?? 0);
        }
      });
    }

    this.setupPoseFilterPanel();

    this.addNoteBtn.addEventListener("click", () => {
      if (!this.currentReplay) return;
      this.pendingFreeformNoteFrameIndex = this.playback?.currentIndex ?? 0;
      this.renderNeutralHitsPanel(this.currentReplay);
    });

    this.playPauseBtn.addEventListener("click", () => {
      this.dismissQuickAttackOverlay();
      this.playback?.toggle();
    });
    this.stepBackBtn.addEventListener("click", () => {
      this.dismissQuickAttackOverlay();
      this.playback?.stepBackward();
    });
    this.stepForwardBtn.addEventListener("click", () => {
      this.dismissQuickAttackOverlay();
      this.playback?.stepForward();
    });

    let speedCloseTimer: number | null = null;

    const cancelSpeedClose = () => {
      if (speedCloseTimer !== null) {
        clearTimeout(speedCloseTimer);
        speedCloseTimer = null;
      }
    };

    const scheduleSpeedClose = () => {
      cancelSpeedClose();
      speedCloseTimer = window.setTimeout(() => {
        this.closeSpeedMenu();
        speedCloseTimer = null;
      }, 250);
    };

    this.speedToggleBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      cancelSpeedClose();
      this.toggleSpeedMenu();
    });

    this.speedMenuContainer.addEventListener("mouseenter", () => {
      cancelSpeedClose();
      this.openSpeedMenu();
    });
    this.speedMenuContainer.addEventListener("mouseleave", () => {
      scheduleSpeedClose();
    });

    document.addEventListener("click", (e) => {
      if (!this.speedMenuContainer.contains(e.target as Node)) {
        cancelSpeedClose();
        this.closeSpeedMenu();
      }
    });

    this.speedOptionButtons.forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        cancelSpeedClose();
        const speed = parseFloat(btn.dataset.speed || "1");
        this.setPlaybackSpeed(speed);
        this.closeSpeedMenu();
      });
    });

    this.collapseLeftSidebarBtn.addEventListener("click", () => {
      this.setLeftSidebarCollapsed(true);
    });
    this.expandLeftSidebarBtn.addEventListener("click", () => {
      this.setLeftSidebarCollapsed(false);
    });
    this.collapseRightSidebarBtn.addEventListener("click", () => {
      this.setRightSidebarCollapsed(true);
    });
    this.expandRightSidebarBtn.addEventListener("click", () => {
      this.setRightSidebarCollapsed(false);
    });
    this.stageExpandBtn.addEventListener("click", () => {
      this.toggleBothSidebars();
    });
    if (this.stageBgBtn) {
      this.stageBgBtn.addEventListener("click", () => {
        this.toggleBackgroundTheme();
      });
    }
    this.playlistPrevBtn.addEventListener("click", () => {
      void this.goToPlaylistClip(this.playlistIndex - 1);
    });
    this.playlistNextBtn.addEventListener("click", () => {
      void this.goToPlaylistClip(this.playlistIndex + 1);
    });
    this.playlistAutoplayToggle.addEventListener("change", () => {
      this.playlistAutoplay = this.playlistAutoplayToggle.checked;
    });
    this.playlistCloseBtn.addEventListener("click", () => {
      this.exitPlaylist();
    });

    this.viewModePipBtn.addEventListener("click", () => {
      this.youtubeSync.setViewMode("video-pip");
    });
    this.viewModeVideoBtn.addEventListener("click", () => {
      this.youtubeSync.setViewMode("video-only");
    });
    this.viewModeCanvasMutedBtn.addEventListener("click", () => {
      this.youtubeSync.setViewMode("canvas-muted");
    });

    this.nudgeMinus1sBtn.addEventListener("click", () => {
      this.youtubeSync.nudgeOffset(-1, this.playback?.currentIndex ?? 0);
      this.showSyncBannerIfApplicable();
    });
    this.nudgeMinus1fBtn.addEventListener("click", () => {
      this.youtubeSync.nudgeOffset(-1 / 60, this.playback?.currentIndex ?? 0);
      this.showSyncBannerIfApplicable();
    });
    this.nudgePlus1fBtn.addEventListener("click", () => {
      this.youtubeSync.nudgeOffset(1 / 60, this.playback?.currentIndex ?? 0);
      this.showSyncBannerIfApplicable();
    });
    this.nudgePlus1sBtn.addEventListener("click", () => {
      this.youtubeSync.nudgeOffset(1, this.playback?.currentIndex ?? 0);
      this.showSyncBannerIfApplicable();
    });
    this.videoOffsetInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        this.videoOffsetInput.blur();
      } else if (e.key === "Escape") {
        e.preventDefault();
        this.updateVideoSyncUI(this.youtubeSync.getLinkData());
        this.videoOffsetInput.blur();
      }
    });
    this.videoOffsetInput.addEventListener("blur", () => {
      this.handleOffsetInputCommit();
    });
    this.clearOffsetOverrideBtn.addEventListener("click", () => {
      this.handleClearOffsetOverride();
    });

    this.vodEditLinkBtn.addEventListener("click", () => {
      this.openLinkEdit();
    });
    this.videoLinkCancelBtn.addEventListener("click", () => {
      this.closeLinkEdit();
    });
    this.videoUnlinkBtn.addEventListener("click", () => {
      this.youtubeSync.setLinkData(null);
      this.closeLinkEdit();
    });
    this.unlinkSessionBtn.addEventListener("click", () => {
      this.handleUnlinkSessionVideos();
    });
    this.videoLinkSaveBtn.addEventListener("click", () => {
      this.handleVideoLinkSave();
    });
    this.videoUrlInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        this.handleVideoLinkSave();
      } else if (e.key === "Escape") {
        e.preventDefault();
        this.closeLinkEdit();
      }
    });
    this.syncSessionVideosBtn.addEventListener("click", () => {
      this.handleSyncSessionVideos();
    });
    this.vodSyncBannerDismissBtn.addEventListener("click", () => {
      this.vodSyncBanner.hidden = true;
    });

    this.stageCanvas.addEventListener("click", () => {
      if (
        this.currentVideoViewMode === "video-pip" &&
        this.pipPrimary === "video"
      ) {
        this.setPipPrimary("canvas");
      }
    });
    this.pipVideoCatcher.addEventListener("click", () => {
      if (
        this.currentVideoViewMode === "video-pip" &&
        this.pipPrimary === "canvas"
      ) {
        this.setPipPrimary("video");
      }
    });
    this.pipCloseBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.exitPipMode();
    });
  }

  public activate(): void {
    window.addEventListener("keydown", this.boundOnKeyDown);
    window.addEventListener("resize", this.boundOnResize);
    this.resizeStageCanvas();
    if (this.fpsEnabled) {
      this.startFpsTracking();
    }
  }

  public deactivate(): void {
    this.playback?.pause();
    this.youtubeSync.onReplayPlayStateChange(
      false,
      this.playback?.currentIndex ?? 0,
    );
    window.removeEventListener("keydown", this.boundOnKeyDown);
    window.removeEventListener("resize", this.boundOnResize);
    this.stopFpsTracking();
  }

  private startFpsTracking(): void {
    this.stopFpsTracking();
    this.fpsFrameCount = 0;
    this.lastFpsTimestamp = performance.now();
    this.fpsDisplay.textContent = "0.0 FPS";
    this.fpsIntervalId = window.setInterval(() => {
      const now = performance.now();
      const elapsed = now - this.lastFpsTimestamp;
      if (elapsed > 0) {
        const fps = (this.fpsFrameCount * 1000) / elapsed;
        this.fpsDisplay.textContent = `${fps.toFixed(1)} FPS`;
      }
      this.fpsFrameCount = 0;
      this.lastFpsTimestamp = now;
    }, 500);
  }

  private stopFpsTracking(): void {
    if (this.fpsIntervalId !== null) {
      window.clearInterval(this.fpsIntervalId);
      this.fpsIntervalId = null;
    }
  }

  public setLeftSidebarCollapsed(collapsed: boolean): void {
    this.leftSidebarCollapsed = collapsed;
    this.updateSidebarVisibility();
  }

  public setRightSidebarCollapsed(collapsed: boolean): void {
    this.rightSidebarCollapsed = collapsed;
    this.updateSidebarVisibility();
  }

  public toggleBothSidebars(): void {
    if (this.leftSidebarCollapsed && this.rightSidebarCollapsed) {
      this.leftSidebarCollapsed = false;
      this.rightSidebarCollapsed = false;
    } else {
      this.leftSidebarCollapsed = true;
      this.rightSidebarCollapsed = true;
    }
    this.updateSidebarVisibility();
  }

  private updateSidebarVisibility(): void {
    const hasNeutralHits =
      Boolean(this.currentReplay) &&
      (this.currentReplay?.frames.length ?? 0) > 0 &&
      (this.neutralHitEvents.length > 0 || this.matchNotes.length > 0);

    if (this.neutralHitsWidget) {
      this.neutralHitsWidget.hidden = !hasNeutralHits;
    }
    if (this.neutralSidebar) {
      this.neutralSidebar.hidden = !hasNeutralHits || this.leftSidebarCollapsed;
      if (!this.neutralSidebar.hidden && this.playback)
        this.updateNeutralHitsHighlight(this.playback.currentIndex);
    }
    if (this.expandLeftSidebarBtn) {
      this.expandLeftSidebarBtn.hidden =
        !hasNeutralHits || !this.leftSidebarCollapsed;
    }
    if (this.sidebar) {
      this.sidebar.hidden = this.rightSidebarCollapsed;
      if (!this.sidebar.hidden && this.playback) {
        for (const panel of this.panels)
          this.renderPanelPad(panel, this.lastFrame);
        this.updateDILiveMonitor(this.playback.currentIndex);
      }
    }
    if (this.expandRightSidebarBtn) {
      this.expandRightSidebarBtn.hidden = !this.rightSidebarCollapsed;
    }
    if (this.stageExpandBtn) {
      const isExpanded =
        this.leftSidebarCollapsed && this.rightSidebarCollapsed;
      this.stageExpandBtn.classList.toggle("active", isExpanded);
      const tr = t();
      this.stageExpandBtn.title = isExpanded
        ? tr.showSidebarsTooltip
        : tr.hideSidebarsTooltip;
    }

    window.requestAnimationFrame(() => {
      this.resizeStageCanvas();
      if (this.lastFrame && this.currentReplay) {
        this.renderFrame(this.lastFrame, this.playback?.currentIndex ?? 0);
      }
    });
  }

  public toggleBackgroundTheme(): void {
    const current = this.stageRenderer.getBackgroundTheme();
    const themes: BackgroundTheme[] = ["mountain", "beach", "autumn", "grid"];
    const nextIndex = (themes.indexOf(current) + 1) % themes.length;
    const next: BackgroundTheme = themes[nextIndex] ?? "mountain";
    this.stageRenderer.setBackgroundTheme(next);
    try {
      localStorage.setItem("rmgr-viewer-bg", next);
    } catch {
      // Ignore
    }
    this.updateBackgroundBtnState();
    if (this.lastFrame && this.currentReplay) {
      this.renderFrame(this.lastFrame, this.playback?.currentIndex ?? 0);
    }
  }

  private updateBackgroundBtnState(): void {
    if (!this.stageBgBtn) return;
    const theme = this.stageRenderer.getBackgroundTheme();
    this.stageBgBtn.classList.toggle("active", theme !== "grid");
    if (theme === "mountain") {
      this.stageBgBtn.textContent = "🏔️";
      this.stageBgBtn.title = "Theme: Mountain Night Sky (b)";
    } else if (theme === "beach") {
      this.stageBgBtn.textContent = "🏖️";
      this.stageBgBtn.title = "Theme: Tropical Beach (b)";
    } else if (theme === "autumn") {
      this.stageBgBtn.textContent = "🍁";
      this.stageBgBtn.title = "Theme: Enchanted Autumn (b)";
    } else {
      this.stageBgBtn.textContent = "⊞";
      this.stageBgBtn.title = "Theme: Grid (b)";
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.defaultPrevented || e.target instanceof HTMLSelectElement) return;
    if (
      e.target instanceof HTMLTextAreaElement ||
      (e.target instanceof HTMLInputElement && e.target.type !== "range")
    ) {
      return;
    }
    const shortcutsModal = document.getElementById("shortcutsModal");
    const aboutModal = document.getElementById("aboutModal");
    const modalContainer = document.getElementById("modalContainer");
    if (
      (shortcutsModal && !shortcutsModal.hidden) ||
      (aboutModal && !aboutModal.hidden) ||
      (modalContainer && !modalContainer.hidden)
    ) {
      return;
    }
    if (e.code === "KeyT") {
      e.preventDefault();
      this.toggleBothSidebars();
      return;
    }
    if (e.code === "KeyB") {
      e.preventDefault();
      this.toggleBackgroundTheme();
      return;
    }
    if (e.code === "KeyP") {
      e.preventDefault();
      const currentData = this.youtubeSync.getLinkData();
      if (currentData) {
        const nextMode: VideoViewMode =
          currentData.viewMode === "video-pip"
            ? "video-only"
            : currentData.viewMode === "video-only"
              ? "canvas-muted"
              : "video-pip";
        this.youtubeSync.setViewMode(nextMode);
      }
      return;
    }
    if (
      e.code === "Escape" &&
      (this.leftSidebarCollapsed || this.rightSidebarCollapsed)
    ) {
      e.preventDefault();
      this.toggleBothSidebars();
      return;
    }
    if (e.code === "Space" || e.code === "KeyK") {
      e.preventDefault();
      this.playback?.toggle();
    } else if (e.code === "ArrowLeft" || e.code === "KeyJ") {
      e.preventDefault();
      if (this.isYouTubeVideoActive()) {
        this.playback?.jumpBackward(60);
      } else {
        this.playback?.jumpBackwardAnimated(60);
      }
    } else if (e.code === "ArrowRight" || e.code === "KeyL") {
      e.preventDefault();
      if (this.isYouTubeVideoActive()) {
        this.playback?.jumpForward(60);
      } else {
        this.playback?.jumpForwardAnimated(60);
      }
    } else if (e.code === "Comma" || e.key === ",") {
      e.preventDefault();
      this.playback?.stepBackward();
    } else if (e.code === "Period" || e.key === ".") {
      e.preventDefault();
      this.playback?.stepForward();
    }
  }

  public updateStaticTranslations(): void {
    const tr = t();
    // Rebuilds "Game 3 of 9" and the prev/next titles in the new language.
    this.renderSessionNav();
    this.updatePlaybackStatusBadge(
      this.playback?.currentIndex ?? 0,
      this.playback?.isPlaying ?? false,
    );
    if (!this.matchupLinkWrap.hidden) {
      this.matchupLinkBtn.textContent = tr.matchupViewLinkLabel;
    }
    if (this.twelveCbWidgetHeaderTitle) {
      this.twelveCbWidgetHeaderTitle.textContent =
        tr.twelveCharacterBattleTitle;
    }
    if (this.twelveCbCollapseBtn) {
      this.twelveCbCollapseBtn.title = tr.situationCollapseTitle(
        tr.twelveCharacterBattleTitle,
      );
    }
    if (this.cameraWidgetTitleEl) {
      this.cameraWidgetTitleEl.textContent = tr.cameraWidgetTitle;
    }
    if (this.cameraCollapseBtn) {
      this.cameraCollapseBtn.title = tr.situationCollapseTitle(
        tr.cameraWidgetTitle,
      );
    }
    this.inputViewRawBtn.textContent = tr.inputViewRawBtn;
    this.inputViewAppliedBtn.textContent = tr.inputViewAppliedBtn;
    this.updateInputViewTitles();
    if (this.cameraLockBtn && this.camera) this.updateCameraLockUI();
    if (this.cameraZoomOutBtn)
      this.cameraZoomOutBtn.title = tr.cameraZoomOutTitle;
    if (this.cameraZoomInBtn) this.cameraZoomInBtn.title = tr.cameraZoomInTitle;
    if (this.cameraPanUpBtn) this.cameraPanUpBtn.title = tr.cameraPanUpTitle;
    if (this.cameraPanLeftBtn)
      this.cameraPanLeftBtn.title = tr.cameraPanLeftTitle;
    if (this.cameraPanRightBtn)
      this.cameraPanRightBtn.title = tr.cameraPanRightTitle;
    if (this.cameraPanDownBtn)
      this.cameraPanDownBtn.title = tr.cameraPanDownTitle;
    if (this.cameraPanResetBtn)
      this.cameraPanResetBtn.title = tr.cameraPanResetTitle;
    if (this.twelveCbPrevMatchLabel) {
      this.twelveCbPrevMatchLabel.textContent = tr.twelveCbPrevMatch;
    }
    if (this.twelveCbNextMatchLabel) {
      this.twelveCbNextMatchLabel.textContent = tr.twelveCbNextMatch;
    }
    if (this.twelveCbPrevMatchBtn) {
      this.twelveCbPrevMatchBtn.title = tr.twelveCbPrevMatchTitle;
    }
    if (this.twelveCbNextMatchBtn) {
      this.twelveCbNextMatchBtn.title = tr.twelveCbNextMatchTitle;
    }
    document.getElementById("perspectiveHeaderTitle")!.textContent =
      tr.perspectiveTitle;
    if (this.matchStatsHeaderTitle)
      this.matchStatsHeaderTitle.textContent = tr.matchStats;
    if (this.statsEmpty) this.statsEmpty.textContent = tr.statsEmpty;
    if (this.statsCollapseBtn)
      this.statsCollapseBtn.title = tr.statsCollapseTitle;
    if (this.neutralHeatmapCollapseBtn)
      this.neutralHeatmapCollapseBtn.title = tr.neutralHeatmapCollapseTitle;
    if (this.neutralHeatmapHeaderTitle)
      this.neutralHeatmapHeaderTitle.textContent = tr.neutralHeatmapTitle;
    if (this.neutralHeatmapTargetMeBtn)
      this.neutralHeatmapTargetMeBtn.textContent = tr.neutralHeatmapTargetMe;
    if (this.neutralHeatmapTargetOpponentBtn)
      this.neutralHeatmapTargetOpponentBtn.textContent =
        tr.neutralHeatmapTargetOpponent;
    this.updateNeutralHeatmapAngelToggleLabel();
    if (this.recoveryWidgetTitleEl)
      this.recoveryWidgetTitleEl.textContent = tr.recoveryWidgetTitle;
    if (this.recoveryCollapseBtn)
      this.recoveryCollapseBtn.title = tr.situationCollapseTitle(
        tr.recoveryWidgetTitle,
      );
    if (this.edgeGuardWidgetTitleEl)
      this.edgeGuardWidgetTitleEl.textContent = tr.edgeGuardWidgetTitle;
    if (this.edgeGuardCollapseBtn)
      this.edgeGuardCollapseBtn.title = tr.situationCollapseTitle(
        tr.edgeGuardWidgetTitle,
      );
    if (this.ledgeGetupWidgetTitleEl)
      this.ledgeGetupWidgetTitleEl.textContent = tr.ledgeGetupWidgetTitle;
    if (this.ledgeGetupCollapseBtn)
      this.ledgeGetupCollapseBtn.title = tr.situationCollapseTitle(
        tr.ledgeGetupWidgetTitle,
      );
    if (this.ledgeTrapWidgetTitleEl)
      this.ledgeTrapWidgetTitleEl.textContent = tr.ledgeTrapWidgetTitle;
    if (this.ledgeTrapCollapseBtn)
      this.ledgeTrapCollapseBtn.title = tr.situationCollapseTitle(
        tr.ledgeTrapWidgetTitle,
      );
    if (this.collapseLeftSidebarBtn)
      this.collapseLeftSidebarBtn.title = tr.collapseLeftSidebarTitle;
    if (this.expandLeftSidebarBtn)
      this.expandLeftSidebarBtn.title = tr.expandLeftSidebarTitle;
    if (this.expandLeftSidebarLabel)
      this.expandLeftSidebarLabel.textContent = tr.expandLeftSidebarLabel;
    if (this.collapseRightSidebarBtn)
      this.collapseRightSidebarBtn.title = tr.collapseRightSidebarTitle;
    if (this.expandRightSidebarBtn)
      this.expandRightSidebarBtn.title = tr.expandRightSidebarTitle;
    if (this.expandRightSidebarLabel)
      this.expandRightSidebarLabel.textContent = tr.expandRightSidebarLabel;
    if (this.statsSidebarHeaderTitle)
      this.statsSidebarHeaderTitle.textContent = tr.statsSidebarHeaderTitle;

    if (this.neutralHitsWidgetTitleEl)
      this.neutralHitsWidgetTitleEl.textContent = tr.neutralHitsWidgetTitle;
    if (this.combosWidgetTitleEl)
      this.combosWidgetTitleEl.textContent = tr.combosWidgetTitle;
    if (this.combosCollapseBtn)
      this.combosCollapseBtn.title = tr.situationCollapseTitle(
        tr.combosWidgetTitle,
      );
    if (this.microStatsWidgetTitleEl)
      this.microStatsWidgetTitleEl.textContent = tr.microStatsWidgetTitle;
    if (this.microStatsCollapseBtn)
      this.microStatsCollapseBtn.title = tr.situationCollapseTitle(
        tr.microStatsWidgetTitle,
      );
    if (this.diWidgetTitleEl)
      this.diWidgetTitleEl.textContent = tr.diWidgetTitle;
    if (this.diCollapseBtn)
      this.diCollapseBtn.title = tr.situationCollapseTitle(tr.diWidgetTitle);
    if (this.hudToggleBtn) {
      this.hudToggleBtn.textContent = tr.hudOverlay;
      this.hudToggleBtn.title = tr.hudOverlayTitle;
    }
    if (this.fpsToggleBtn) {
      this.fpsToggleBtn.textContent = tr.fpsToggle;
      this.fpsToggleBtn.title = tr.fpsToggleTitle;
    }
    if (this.zoneToggleBtn) {
      this.zoneToggleBtn.textContent = tr.zoneToggle;
      this.zoneToggleBtn.title = tr.zoneToggleTitle;
    }
    if (this.skeletonToggleBtn) {
      this.skeletonToggleBtn.textContent = tr.skeletonToggle;
      this.skeletonToggleBtn.title = tr.skeletonToggleTitle;
    }
    if (this.animationToggleBtn) {
      this.animationToggleBtn.textContent = tr.animationToggle;
      this.animationToggleBtn.title = tr.animationToggleTitle;
    }
    if (this.logFilterHeaderTitle) {
      this.logFilterHeaderTitle.textContent = tr.logFiltersTitle;
    }
    if (this.logFilterCollapseBtn) {
      this.logFilterCollapseBtn.title = tr.situationCollapseTitle(
        tr.logFiltersTitle,
      );
    }
    if (this.qaOverlayExitBtn) {
      this.qaOverlayExitBtn.textContent = "✕ " + tr.hideQuickAttackOverlayBtn;
    }
    if (this.replayInfoHeaderTitle)
      this.replayInfoHeaderTitle.textContent = tr.replayInfoWidgetTitle;
    if (this.replayInfoCollapseBtn)
      this.replayInfoCollapseBtn.title = tr.situationCollapseTitle(
        tr.replayInfoWidgetTitle,
      );
    if (this.replayInfoFileLabel)
      this.replayInfoFileLabel.textContent = tr.replayInfoFileLabel;
    if (this.replayInfoDateLabel)
      this.replayInfoDateLabel.textContent = tr.replayInfoRecordedLabel;
    if (this.replayInfoGoodNameLabel)
      this.replayInfoGoodNameLabel.textContent = tr.replayInfoGoodNameLabel;
    if (this.replayInfoSpecVersionLabel)
      this.replayInfoSpecVersionLabel.textContent =
        tr.replayInfoSpecVersionLabel;
    if (this.replayInfoSchemaVersionLabel)
      this.replayInfoSchemaVersionLabel.textContent =
        tr.replayInfoSchemaVersionLabel;
    if (this.replayInfoGameFamilyLabel)
      this.replayInfoGameFamilyLabel.textContent = tr.replayInfoGameFamilyLabel;
    if (this.replayInfoClientNameLabel)
      this.replayInfoClientNameLabel.textContent = tr.replayInfoClientNameLabel;
    if (this.replayInfoDurationLabel)
      this.replayInfoDurationLabel.textContent = tr.replayInfoDurationLabel;
    if (this.replayInfoEndReasonLabel)
      this.replayInfoEndReasonLabel.textContent = tr.replayInfoEndReasonLabel;
    if (this.replayInfoSizeLabel)
      this.replayInfoSizeLabel.textContent = tr.replayInfoSizeLabel;
    if (this.replayInfoVideoLabel)
      this.replayInfoVideoLabel.textContent = tr.youtubeVideoTitle;
    if (this.replayInfoRngSeedLabel)
      this.replayInfoRngSeedLabel.textContent = tr.replayInfoRngSeedLabel;
    if (this.replayInfoRemixSettingsHeading)
      this.replayInfoRemixSettingsHeading.textContent =
        tr.replayInfoRemixSettingsHeading;
    if (this.replayInfoGameplaySettingsSubheading)
      this.replayInfoGameplaySettingsSubheading.textContent =
        tr.replayInfoGameplaySettingsSubheading;
    if (this.replayInfoStageSettingsSubheading)
      this.replayInfoStageSettingsSubheading.textContent =
        tr.replayInfoStageSettingsSubheading;
    if (this.replayInfoRegionLabel)
      this.replayInfoRegionLabel.textContent = tr.replayInfoRegionLabel;
    if (this.videoUrlInput)
      this.videoUrlInput.placeholder = tr.youtubeVideoUrlPlaceholder;
    if (this.videoLinkSaveBtn)
      this.videoLinkSaveBtn.textContent = tr.youtubeSaveLinkBtn;
    if (this.videoUnlinkBtn)
      this.videoUnlinkBtn.textContent = tr.youtubeUnlinkBtn;
    if (this.unlinkSessionBtn)
      this.unlinkSessionBtn.textContent = tr.unlinkSessionBtn;
    if (this.videoLinkCancelBtn) this.videoLinkCancelBtn.textContent = tr.close;
    if (this.vodEditLinkBtn) {
      this.vodEditLinkBtn.textContent = tr.vodEditLinkBtn;
      this.vodEditLinkBtn.title = tr.vodEditLinkTitle;
    }
    if (this.syncSessionVideosBtn)
      this.syncSessionVideosBtn.textContent = tr.syncSessionVideosBtn;
    if (this.viewModePipBtn)
      this.viewModePipBtn.title = tr.youtubeViewModeVideoPip;
    if (this.viewModeVideoBtn)
      this.viewModeVideoBtn.title = tr.youtubeViewModeVideoOnly;
    if (this.viewModeCanvasMutedBtn)
      this.viewModeCanvasMutedBtn.title = tr.youtubeViewModeCanvasMuted;
    if (this.nudgeMinus1sBtn)
      this.nudgeMinus1sBtn.title = tr.youtubeNudgeMinus1s;
    if (this.nudgeMinus1fBtn)
      this.nudgeMinus1fBtn.title = tr.youtubeNudgeMinus1f;
    if (this.nudgePlus1fBtn) this.nudgePlus1fBtn.title = tr.youtubeNudgePlus1f;
    if (this.nudgePlus1sBtn) this.nudgePlus1sBtn.title = tr.youtubeNudgePlus1s;
    if (this.vodWidgetHeaderTitle)
      this.vodWidgetHeaderTitle.textContent = tr.vodWidgetTitle;
    if (this.vodModeLabel)
      this.vodModeLabel.textContent = tr.vodPlaybackModeLabel;
    if (this.vodSyncLabel) this.vodSyncLabel.textContent = tr.vodFixSyncLabel;
    if (this.vodYoutubeLink)
      this.vodYoutubeLink.textContent = `▶ ${tr.vodYouTubeLabel} ↗`;
    if (this.vodAnnotatorBtn) {
      this.vodAnnotatorBtn.textContent = `▶ ${tr.vodAnnotatorLabel} ↗`;
      this.updateVodAnnotatorBtn();
    }
    if (this.pipCloseBtn) this.pipCloseBtn.title = tr.pipCloseBtnTitle;
    const shortcutsTogglePipEl = document.getElementById("shortcutsTogglePip");
    if (shortcutsTogglePipEl)
      shortcutsTogglePipEl.textContent = tr.shortcutsTogglePip;
    const shortcutsToggleBgEl = document.getElementById(
      "shortcutsToggleBackground",
    );
    if (shortcutsToggleBgEl)
      shortcutsToggleBgEl.textContent = tr.shortcutsToggleBackground;
    this.updateBackgroundBtnState();

    if (this.stepBackBtn) this.stepBackBtn.title = tr.prevFrameTooltip;
    if (this.playPauseBtn) this.playPauseBtn.title = tr.playPauseTooltip;
    if (this.stepForwardBtn) this.stepForwardBtn.title = tr.nextFrameTooltip;
    if (this.addNoteBtn) this.addNoteBtn.title = tr.addNoteButtonTitle;
    if (this.stageExpandBtn) {
      const isExpanded =
        this.leftSidebarCollapsed && this.rightSidebarCollapsed;
      this.stageExpandBtn.title = isExpanded
        ? tr.showSidebarsTooltip
        : tr.hideSidebarsTooltip;
    }

    if (this.currentReplay && this.currentLoaded) {
      this.renderReplayInfo(this.currentLoaded);
      this.buildPlayerPanels(this.currentReplay);
      this.renderStatsPanel(this.currentReplay);
      this.renderNeutralHeatmapPanel(this.currentReplay);
      this.buildEventLog();
      this.onFrameChange(
        this.playback?.currentIndex ?? 0,
        this.playback?.isPlaying ?? false,
        "jump",
      );
    }
  }

  private dismissQuickAttackOverlay(): void {
    if (this.stageRenderer.isQuickAttackOverlayActive()) {
      this.stageRenderer.setQuickAttackOverlay(null);
      this.stageRenderer.setHoveredQuickAttackIndex(null);
      if (this.qaOverlayExitBtn) {
        this.qaOverlayExitBtn.hidden = true;
      }
      if (this.currentReplay) {
        this.renderCharacterMetaPanel(this.currentReplay);
      }
      if (this.lastFrame !== undefined) {
        const currIdx = this.playback?.currentIndex ?? 0;
        this.renderFrame(this.lastFrame, currIdx);
      }
    }
  }

  /** Forces the current frame to redraw immediately - used by the Camera panel's controls, which change what's visible without necessarily advancing playback. */
  private rerenderCurrentFrame(): void {
    if (this.lastFrame === undefined) return;
    this.renderFrame(this.lastFrame, this.playback?.currentIndex ?? 0);
  }

  /**
   * Camera panel (see index.html's #cameraWidget): manual pan/zoom, only
   * possible while locked (Camera.lockView()) - normal player-tracking
   * framing would otherwise fight any manual adjustment every frame.
   */
  private toggleCameraLock(): void {
    if (this.camera.isLocked()) {
      this.camera.unlockView();
    } else {
      this.camera.lockView();
    }
    this.updateCameraLockUI();
    this.rerenderCurrentFrame();
  }

  private updateCameraLockUI(): void {
    const tr = t();
    const locked = this.camera.isLocked();
    this.cameraLockBtn.textContent = locked
      ? tr.cameraLockBtnActive
      : tr.cameraLockBtn;
    this.cameraLockBtn.classList.toggle("active", locked);
    this.cameraControls.hidden = !locked;
    this.stageCanvas.classList.toggle("camera-pannable", locked);
    if (locked) this.syncCameraZoomSlider();
  }

  private syncCameraZoomSlider(): void {
    this.cameraZoomSlider.value = String(this.camera.getZoomLevel());
  }

  /**
   * Snaps back to wherever normal player-tracking would currently frame the
   * match (briefly unlocking so the rerender recomputes it, then re-locking),
   * clearing any manual pan/zoom without leaving lock mode entirely.
   */
  private recenterCamera(): void {
    if (!this.camera.isLocked()) return;
    this.camera.unlockView();
    this.rerenderCurrentFrame();
    this.camera.lockView();
    this.syncCameraZoomSlider();
  }

  /** Syncs the input-view buttons with the current mode (no persistence, no rerender). */
  private applyInputViewMode(): void {
    const mode = this.inputViewMode;
    this.inputViewRawBtn.classList.toggle("active", mode === "raw");
    this.inputViewRawBtn.setAttribute("aria-pressed", String(mode === "raw"));
    this.inputViewAppliedBtn.classList.toggle("active", mode === "applied");
    this.inputViewAppliedBtn.setAttribute(
      "aria-pressed",
      String(mode === "applied"),
    );
  }

  /** Switches the pad display between raw and game-applied input and remembers the choice. */
  private setInputViewMode(mode: InputViewMode): void {
    this.inputViewMode = mode;
    this.applyInputViewMode();
    storeInputViewMode(mode);
    this.rerenderCurrentFrame();
  }

  /** Help tooltips, and disabling the toggle when the replay has no raw input at all. */
  private updateInputViewTitles(): void {
    const tr = t();
    const noRaw =
      this.currentReplay !== null && rawCoverage(this.currentReplay) === "none";
    this.inputViewRawBtn.disabled = noRaw;
    this.inputViewAppliedBtn.disabled = noRaw;
    const title = noRaw ? tr.inputViewNoRawTitle : tr.inputViewHelp;
    this.inputViewRawBtn.title = title;
    this.inputViewAppliedBtn.title = title;
  }

  private renderPanelPad(panel: PlayerPanel, frame: Frame | undefined): void {
    const replay = this.currentReplay;
    const recorded = frame?.ports[panel.port]?.input;
    const tr = t();
    if (!replay) {
      panel.pad.render(recorded, undefined, tr.padNoInput);
      return;
    }
    const shown = selectDisplayedInput(replay, recorded, this.inputViewMode);
    panel.pad.render(shown.input, shown.stickMax, tr.padNoInput);
    let text = "";
    let title = "";
    if (shown.note === "processed-source") {
      // With no raw frames the toggle is disabled and explains itself.
      if (rawCoverage(replay) === "none") {
        panel.noteEl.textContent = "";
        panel.noteEl.title = "";
        panel.noteEl.hidden = true;
        return;
      }
      text = tr.inputNoteProcessed;
      title = tr.inputNoteProcessedTitle;
    } else if (shown.note === "applied-unavailable") {
      text = tr.inputNoteUnavailable;
      title = tr.inputNoteUnavailableTitle;
    } else if (shown.note === "controls-locked") {
      text = tr.inputNoteLocked;
      title = tr.inputNoteLockedTitle;
    } else if (shown.cpuPadOnly) {
      text = tr.inputNoteCpu;
      title = tr.inputNoteCpuTitle;
    }
    panel.noteEl.textContent = text;
    panel.noteEl.title = title;
    panel.noteEl.hidden = text === "";
  }

  private diUnavailableText(reason: "cpu" | "dpad"): string {
    const tr = t();
    return reason === "cpu" ? tr.diUnavailableCpu : tr.diUnavailableDpad;
  }

  private updatePlayerPanelColors(): void {
    for (const panel of this.panels) {
      panel.panelEl.style.setProperty(
        "--player-color",
        getPlayerColor(panel.port, this.perspectivePort),
      );
    }
  }

  private buildPlayerPanels(replay: Replay): void {
    this.playersEl.innerHTML = "";

    this.panels = getSeatedPorts(replay).map((port) => {
      const characterId = replay.matchSettings?.characterId[port] ?? 0;
      const color = getPlayerColor(port, this.perspectivePort);

      const panel = document.createElement("div");
      panel.className = "player-panel";
      panel.style.setProperty("--player-color", color);

      const name = replay.matchStart.playerNames[port] || PORT_LABELS[port];
      panel.innerHTML = `
        <div class="player-name">${escapeHtml(name)} <span class="character">— ${escapeHtml(characterName(characterId))} (${escapeHtml(PORT_LABELS[port])})</span></div>
        <canvas class="controller-pad" width="140" height="92"></canvas>
        <div class="input-note" hidden></div>
      `;
      this.playersEl.appendChild(panel);

      const padCanvas = panel.querySelector(
        "canvas.controller-pad",
      ) as HTMLCanvasElement;
      return {
        port,
        pad: new ControllerPad(padCanvas),
        panelEl: panel,
        noteEl: panel.querySelector(".input-note") as HTMLElement,
      };
    });
    this.updateInputViewTitles();
  }

  /**
   * True only when playback is stopped somewhere mid-match (not playing,
   * and not sitting at the untouched frame 0) - the on-stage state/position
   * readout (see StageRenderer.render's isPaused param) is meant for
   * "I paused to inspect this moment," not the initial unstarted load.
   */
  private isPausedMidMatch(index: number): boolean {
    return (
      !(this.playback?.isPlaying ?? false) &&
      !(this.playback?.isAnimatingJump ?? false) &&
      index !== (this.playback?.initialIndex ?? 0)
    );
  }

  private renderFrame(frame: Frame | undefined, _frameIndex: number): void {
    if (this.fpsEnabled) {
      this.fpsFrameCount++;
    }
    this.lastFrame = frame;
    if (this.stageRenderer.isQuickAttackOverlayActive()) {
      // The path overlay has its own framing: fit every path, not the fighters.
      const targets: Array<{ x: number; y: number }> = [];
      const overlayPaths = this.stageRenderer.getQuickAttackOverlayPaths();
      if (overlayPaths && overlayPaths.length > 0) {
        for (const path of overlayPaths) {
          for (const pt of path.points) {
            targets.push(pt);
          }
        }
      }
      // Include stage boundaries and upper platform area so stage is well framed
      targets.push({ x: -400, y: 0 }, { x: 400, y: 0 }, { x: 0, y: 250 });
      this.camera.update(targets, true);
    } else if (this.originalCamera) {
      this.camera.showRect(this.originalCamera.viewAt(_frameIndex));
    }

    this.stageRenderer.render(
      this.camera,
      frame,
      this.currentReplay?.matchSettings?.stageId,
      this.currentReplay,
      _frameIndex,
      this.perspectivePort,
      this.isPausedMidMatch(_frameIndex),
    );

    if (this.qaOverlayExitBtn) {
      this.qaOverlayExitBtn.hidden =
        !this.stageRenderer.isQuickAttackOverlayActive();
    }

    if (!this.rightSidebarCollapsed)
      for (const panel of this.panels) {
        this.renderPanelPad(panel, frame);
      }
  }

  private eventLabel(
    ev: MatchEvent,
    replay: Replay,
    perspective: PortIndex | null,
  ): {
    text: string;
    kind: "neutral-hit" | "entered" | "success" | "failure";
  } {
    const tr = t();
    const name = (port: PortIndex) =>
      replay.matchStart.playerNames[port] || PORT_LABELS[port];

    if (ev.kind === "neutral-hit") {
      const reasonLabel = this.formatNeutralReasonText(ev, replay);
      const moveLabel = this.formatNeutralAttackerMove(ev, replay);
      const detail = moveLabel ? `${moveLabel} · ${reasonLabel}` : reasonLabel;

      if (perspective !== null) {
        const isOpening = ev.attackerPort === perspective;
        const prefix = isOpening ? tr.logOpeningPrefix : tr.logPunishPrefix;
        return {
          text: `${ev.frame} — ${prefix}: ${detail}`,
          kind: isOpening ? "success" : "failure",
        };
      }

      const attackerName = name(ev.attackerPort);
      return {
        text: `${ev.frame} — ${attackerName} ${tr.logOpeningPrefix}: ${detail}`,
        kind: "neutral-hit",
      };
    }

    if (
      ev.kind === "ledge-getup-entered" ||
      ev.kind === "ledge-getup-success" ||
      ev.kind === "ledge-getup-failure"
    ) {
      if (perspective === null) {
        switch (ev.kind) {
          case "ledge-getup-entered":
            return {
              text: `${ev.frame} — ${name(ev.ledgePort)} ${tr.ledgeGetupEntered}`,
              kind: "entered",
            };
          case "ledge-getup-success":
            return {
              text: `${ev.frame} — ${tr.playerLedgeGetupSuccess(name(ev.ledgePort))}`,
              kind: "success",
            };
          case "ledge-getup-failure":
            return {
              text: `${ev.frame} — ${tr.playerLedgeGetupFailure(name(ev.ledgePort))}`,
              kind: "failure",
            };
        }
      }

      const isLedgePlayer = ev.ledgePort === perspective;
      switch (ev.kind) {
        case "ledge-getup-entered":
          return {
            text: `${ev.frame} — ${isLedgePlayer ? tr.ledgeGetupEntered : tr.ledgeTrapEntered}`,
            kind: "entered",
          };
        case "ledge-getup-success":
          return isLedgePlayer
            ? { text: `${ev.frame} — ${tr.ledgeGetupSuccess}`, kind: "success" }
            : { text: `${ev.frame} — ${tr.ledgeTrapFailed}`, kind: "failure" };
        case "ledge-getup-failure":
          return isLedgePlayer
            ? { text: `${ev.frame} — ${tr.ledgeGetupFailure}`, kind: "failure" }
            : { text: `${ev.frame} — ${tr.ledgeTrapSuccess}`, kind: "success" };
      }
    }

    if (
      ev.kind === "angel-entered" ||
      ev.kind === "angel-avoid-success" ||
      ev.kind === "angel-avoid-failure"
    ) {
      if (perspective === null) {
        switch (ev.kind) {
          case "angel-entered":
            return {
              text: `${ev.frame} — ${tr.playerAngelEntered(name(ev.respawnPort))}`,
              kind: "entered",
            };
          case "angel-avoid-success":
            return {
              text: `${ev.frame} — ${tr.playerAngelAvoidSuccess(name(ev.oppPort))}`,
              kind: "success",
            };
          case "angel-avoid-failure":
            return {
              text: `${ev.frame} — ${tr.playerAngelAvoidFailure(name(ev.oppPort))}`,
              kind: "failure",
            };
        }
      }

      const isRespawner = ev.respawnPort === perspective;
      switch (ev.kind) {
        case "angel-entered":
          return {
            text: `${ev.frame} — ${isRespawner ? tr.angelEntered : tr.opponentAngelEntered}`,
            kind: "entered",
          };
        case "angel-avoid-success":
          return isRespawner
            ? { text: `${ev.frame} — ${tr.angelNoHits}`, kind: "failure" }
            : {
                text: `${ev.frame} — ${tr.angelAvoidSuccess}`,
                kind: "success",
              };
        case "angel-avoid-failure":
          return isRespawner
            ? {
                text: `${ev.frame} — ${tr.angelHitLanded}`,
                kind: "success",
              }
            : {
                text: `${ev.frame} — ${tr.angelAvoidFailed}`,
                kind: "failure",
              };
      }
    }

    if (
      ev.kind === "fthrow-entered" ||
      ev.kind === "fthrow-success" ||
      ev.kind === "fthrow-failure"
    ) {
      if (perspective === null) {
        switch (ev.kind) {
          case "fthrow-entered":
            return {
              text: `${ev.frame} — ${tr.playerFthrowEntered(name(ev.puffPort))}`,
              kind: "entered",
            };
          case "fthrow-success":
            return {
              text: `${ev.frame} — ${tr.playerFthrowFollowup(name(ev.puffPort), ev.followupHits)}`,
              kind: "success",
            };
          case "fthrow-failure":
            return {
              text: `${ev.frame} — ${tr.playerFthrowNoFollowup(name(ev.puffPort))}`,
              kind: "failure",
            };
        }
      }

      const isPuff = ev.puffPort === perspective;
      switch (ev.kind) {
        case "fthrow-entered":
          return {
            text: `${ev.frame} — ${isPuff ? tr.fthrowEntered : tr.opponentFthrowEntered}`,
            kind: "entered",
          };
        case "fthrow-success":
          return isPuff
            ? {
                text: `${ev.frame} — ${tr.fthrowFollowupSuccess(ev.followupHits)}`,
                kind: "success",
              }
            : {
                text: `${ev.frame} — ${tr.opponentFthrowFollowupHit(ev.followupHits)}`,
                kind: "failure",
              };
        case "fthrow-failure":
          return isPuff
            ? {
                text: `${ev.frame} — ${tr.fthrowNoFollowup}`,
                kind: "failure",
              }
            : {
                text: `${ev.frame} — ${tr.opponentFthrowEscaped}`,
                kind: "success",
              };
      }
    }

    if (
      ev.kind === "shield-pressure-entered" ||
      ev.kind === "shield-break" ||
      ev.kind === "shield-grab" ||
      ev.kind === "shield-escape"
    ) {
      if (perspective === null) {
        switch (ev.kind) {
          case "shield-pressure-entered":
            return {
              text: `${ev.frame} — ${tr.playerShieldPressureEntered(name(ev.attackerPort), ev.hitsOnShield)}`,
              kind: "entered",
            };
          case "shield-break":
            return {
              text: `${ev.frame} — ${tr.playerShieldBreakForced(name(ev.attackerPort))}`,
              kind: "success",
            };
          case "shield-grab":
            return {
              text: `${ev.frame} — ${tr.playerShieldPressureGrab(name(ev.attackerPort))}`,
              kind: "success",
            };
          case "shield-escape":
            return {
              text: `${ev.frame} — ${tr.playerShieldPressureEscaped(name(ev.attackerPort))}`,
              kind: "failure",
            };
        }
      }

      const isAttacker = ev.attackerPort === perspective;
      switch (ev.kind) {
        case "shield-pressure-entered":
          return {
            text: `${ev.frame} — ${isAttacker ? tr.shieldPressureEntered(ev.hitsOnShield) : tr.opponentShieldPressureEntered(ev.hitsOnShield)}`,
            kind: "entered",
          };
        case "shield-break":
          return isAttacker
            ? {
                text: `${ev.frame} — ${tr.shieldBreakForced}`,
                kind: "success",
              }
            : {
                text: `${ev.frame} — ${tr.shieldBroken}`,
                kind: "failure",
              };
        case "shield-grab":
          return isAttacker
            ? {
                text: `${ev.frame} — ${tr.shieldPressureGrab}`,
                kind: "success",
              }
            : {
                text: `${ev.frame} — ${tr.opponentShieldPressureGrab}`,
                kind: "failure",
              };
        case "shield-escape":
          return isAttacker
            ? {
                text: `${ev.frame} — ${tr.shieldPressureEscaped}`,
                kind: "failure",
              }
            : {
                text: `${ev.frame} — ${tr.opponentShieldPressureEscaped}`,
                kind: "success",
              };
      }
    }

    if (
      ev.kind === "missed-ledge-hog" ||
      ev.kind === "possible-accidental-save"
    ) {
      if (perspective === null) {
        return ev.kind === "missed-ledge-hog"
          ? {
              text: `${ev.frame} — ${tr.playerMissedLedgeHog(name(ev.edgeGuardingPort))}`,
              kind: "entered",
            }
          : {
              text: `${ev.frame} — ${tr.playerPossibleAccidentalSave(name(ev.recoveringPort), name(ev.edgeGuardingPort))}`,
              kind: "entered",
            };
      }

      const isRecoveringSide = ev.recoveringPort === perspective;
      if (ev.kind === "missed-ledge-hog") {
        return isRecoveringSide
          ? {
              text: `${ev.frame} — ${tr.missedLedgeHogAsRecovering}`,
              kind: "success",
            }
          : {
              text: `${ev.frame} — ${tr.missedLedgeHogAsGuarding}`,
              kind: "failure",
            };
      }
      return isRecoveringSide
        ? {
            text: `${ev.frame} — ${tr.possibleAccidentalSaveAsRecovering}`,
            kind: "success",
          }
        : {
            text: `${ev.frame} — ${tr.possibleAccidentalSaveAsGuarding}`,
            kind: "failure",
          };
    }

    const edgeEv = ev as EdgeGuardEvent;
    if (perspective === null) {
      switch (edgeEv.kind) {
        case "situation-entered":
          return {
            text: `${edgeEv.frame} — ${tr.playerRecovering(name(edgeEv.recoveringPort))}`,
            kind: "entered",
          };
        case "recovery-success":
          return {
            text: `${edgeEv.frame} — ${tr.recoverySuccess}`,
            kind: "success",
          };
        case "recovery-failure":
          return {
            text: `${edgeEv.frame} — ${tr.recoveryFailure}`,
            kind: "failure",
          };
      }
    }

    const isRecovering = edgeEv.recoveringPort === perspective;
    switch (edgeEv.kind) {
      case "situation-entered":
        return {
          text: `${edgeEv.frame} — ${isRecovering ? tr.recovering : tr.edgeGuarding}`,
          kind: "entered",
        };
      case "recovery-success":
        return isRecovering
          ? { text: `${edgeEv.frame} — ${tr.recoverySuccess}`, kind: "success" }
          : {
              text: `${edgeEv.frame} — ${tr.edgeGuardFailed}`,
              kind: "failure",
            };
      case "recovery-failure":
        return isRecovering
          ? { text: `${edgeEv.frame} — ${tr.recoveryFailure}`, kind: "failure" }
          : {
              text: `${edgeEv.frame} — ${tr.edgeGuardSuccess}`,
              kind: "success",
            };
    }
  }

  public refreshPerspectiveBaseline() {
    if (this.perspectivePort !== null)
      this.onPerspectiveChangedCb?.(this.perspectivePort);
  }

  public selectPerspective(port: PortIndex) {
    const replay = this.currentReplay;
    if (!replay) return;
    const seated = getSeatedPorts(replay);
    if (!seated.includes(port)) return;
    const wasOverlayActive = this.stageRenderer.isQuickAttackOverlayActive();
    this.perspectivePort = port;
    this.portHud.setPerspective(port);
    const newCharId = replay.matchSettings?.characterId[port] ?? -1;
    if (wasOverlayActive && isPikachuCharacter(newCharId)) {
      const newPaths = extractAllQuickAttackPaths(replay, port, true);
      this.stageRenderer.setQuickAttackOverlay(newPaths);
      this.stageRenderer.setHoveredQuickAttackIndex(null);
    } else {
      this.stageRenderer.setQuickAttackOverlay(null);
      this.stageRenderer.setHoveredQuickAttackIndex(null);
    }
    this.onPerspectiveChangedCb?.(port);
    this.updatePlayerPanelColors();
    this.renderStatsPanel(replay);
    this.renderNeutralHeatmapPanel(replay);
    this.renderMatchTimelinePanel(replay);
    this.renderCharacterMetaPanel(replay);
    this.render12CbMatchWidget();
    this.buildEventLog();
    this.updateEventLogHighlight(this.playback?.currentIndex ?? 0);
    this.onFrameChange(
      this.playback?.currentIndex ?? 0,
      this.playback?.isPlaying ?? false,
      "jump",
    );
  }

  private renderLogFilterWidget(): void {
    const tr = t();
    this.logFilterHeaderTitle.textContent = tr.logFiltersTitle;
    this.logFilterCollapseBtn.title = tr.situationCollapseTitle(
      tr.logFiltersTitle,
    );
    this.hudToggleBtn.classList.toggle("active", this.hudOverlayEnabled);
    this.fpsToggleBtn.classList.toggle("active", this.fpsEnabled);
    this.logFilterChips.innerHTML = "";

    const categories: Array<{
      id: "recovery" | "ledge" | "angel" | "neutral" | "character" | "debug";
      label: string;
    }> = [
      { id: "recovery", label: tr.logFilterRecovery },
      { id: "ledge", label: tr.logFilterLedge },
      { id: "angel", label: tr.logFilterAngel },
      { id: "neutral", label: tr.logFilterNeutral },
      { id: "character", label: tr.logFilterCharacter },
      { id: "debug", label: tr.logFilterDebug },
    ];

    for (const cat of categories) {
      const chip = document.createElement("button");
      chip.className = `log-filter-chip ${this.activeLogCategories.has(cat.id) ? "active" : ""}`;
      chip.textContent = cat.label;
      chip.addEventListener("click", () => {
        if (this.activeLogCategories.has(cat.id)) {
          this.activeLogCategories.delete(cat.id);
        } else {
          this.activeLogCategories.add(cat.id);
        }
        try {
          localStorage.setItem(
            "rmgr-viewer-log-categories",
            JSON.stringify([...this.activeLogCategories]),
          );
        } catch {
          // Ignore localStorage write error
        }
        this.renderLogFilterWidget();
        this.buildEventLog();
        this.updateEventLogHighlight(this.playback?.currentIndex ?? 0);
      });
      this.logFilterChips.appendChild(chip);
    }
  }

  private buildEventLog(): void {
    if (this.perspectivePort === null) {
      this.currentLogEvents = [];
      return;
    }

    this.currentLogEvents = this.matchEvents.filter((ev) => {
      const isStartEvent =
        ev.kind === "situation-entered" ||
        ev.kind === "angel-entered" ||
        ev.kind === "ledge-getup-entered" ||
        ev.kind === "fthrow-entered" ||
        ev.kind === "shield-pressure-entered";

      if (isStartEvent && !this.activeLogCategories.has("debug")) {
        return false;
      }

      if (ev.kind === "neutral-hit") {
        if (!this.activeLogCategories.has("neutral")) return false;
        return (
          ev.attackerPort === this.perspectivePort ||
          ev.victimPort === this.perspectivePort
        );
      }
      if (
        ev.kind === "situation-entered" ||
        ev.kind === "recovery-success" ||
        ev.kind === "recovery-failure" ||
        ev.kind === "missed-ledge-hog" ||
        ev.kind === "possible-accidental-save"
      ) {
        return this.activeLogCategories.has("recovery");
      }
      if (
        ev.kind === "ledge-getup-entered" ||
        ev.kind === "ledge-getup-success" ||
        ev.kind === "ledge-getup-failure"
      ) {
        return this.activeLogCategories.has("ledge");
      }
      if (
        ev.kind === "angel-entered" ||
        ev.kind === "angel-avoid-success" ||
        ev.kind === "angel-avoid-failure"
      ) {
        return this.activeLogCategories.has("angel");
      }
      if (
        ev.kind === "fthrow-entered" ||
        ev.kind === "fthrow-success" ||
        ev.kind === "fthrow-failure" ||
        ev.kind === "shield-pressure-entered" ||
        ev.kind === "shield-break" ||
        ev.kind === "shield-grab" ||
        ev.kind === "shield-escape"
      ) {
        return this.activeLogCategories.has("character");
      }
      return true;
    });
  }

  private updateEventLogHighlight(currentFrameIndex: number): void {
    const LOG_DURATION_FRAMES = 300; // Messages disappear after 5 seconds (at 60 FPS)
    const HIGHLIGHT_DURATION_FRAMES = 60; // 1 second incoming highlight fade
    const EXIT_FADE_FRAMES = 60; // 1 second fade out before disappearing
    const MAX_VISIBLE_LOGS = 10; // Up to 10 entries shown instead of 3

    let lo = 0,
      hi = this.currentLogEvents.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.currentLogEvents[mid]!.frameIndex <= currentFrameIndex)
        lo = mid + 1;
      else hi = mid;
    }
    const activeIdx = lo - 1;

    if (
      !this.hudOverlayEnabled ||
      activeIdx === -1 ||
      this.currentLogEvents.length === 0 ||
      !this.currentReplay
    ) {
      this.stageOverlay.hidden = true;
      return;
    }

    // Collect all events that occurred in the last LOG_DURATION_FRAMES (5 seconds)
    const activeEvents: Array<{
      ev: MatchEvent;
      isLatest: boolean;
      ageFrames: number;
    }> = [];

    for (
      let i = Math.max(0, activeIdx - MAX_VISIBLE_LOGS + 1);
      i <= activeIdx;
      i++
    ) {
      const ev = this.currentLogEvents[i];
      if (!ev) continue;
      const ageFrames = currentFrameIndex - ev.frameIndex;
      if (ageFrames >= 0 && ageFrames <= LOG_DURATION_FRAMES) {
        activeEvents.push({
          ev,
          isLatest: i === activeIdx,
          ageFrames,
        });
      }
    }

    if (activeEvents.length === 0) {
      this.stageOverlay.hidden = true;
      return;
    }

    this.stageOverlay.hidden = false;
    while (this.stageOverlayList.childElementCount > activeEvents.length)
      this.stageOverlayList.lastElementChild!.remove();
    for (const [i, item] of activeEvents.entries()) {
      const { ev, isLatest, ageFrames } = item;
      const { text, kind } = this.eventLabel(
        ev,
        this.currentReplay,
        this.perspectivePort,
      );

      const highlightRatio = Math.max(
        0,
        1 - ageFrames / HIGHLIGHT_DURATION_FRAMES,
      );
      const isIncoming = highlightRatio > 0;

      // Smoothly fade out during the last EXIT_FADE_FRAMES before 300 frames
      const exitFadeRatio =
        ageFrames > LOG_DURATION_FRAMES - EXIT_FADE_FRAMES
          ? Math.max(0, (LOG_DURATION_FRAMES - ageFrames) / EXIT_FADE_FRAMES)
          : 1;

      // Maintain full 100% opacity for high contrast while message is active,
      // only fading out smoothly during the final EXIT_FADE_FRAMES before disappearing.
      const finalOpacity = exitFadeRatio;

      const entry =
        (this.stageOverlayList.children[i] as HTMLElement | undefined) ??
        document.createElement("div");
      const className = `overlay-entry kind-${kind}${isLatest ? " is-current" : ""}${isIncoming ? " is-incoming" : ""}`;
      if (entry.className !== className) entry.className = className;
      entry.style.setProperty("--highlight-ratio", highlightRatio.toFixed(3));
      entry.style.opacity = finalOpacity.toFixed(3);
      if (entry.textContent !== text) entry.textContent = text;
      if (!entry.parentElement) this.stageOverlayList.appendChild(entry);
    }
  }

  private updateNeutralHeatmapAngelToggleLabel(): void {
    if (!this.neutralHeatmapAngelToggleLabelText) return;
    const tr = t();
    this.neutralHeatmapAngelToggleLabelText.textContent =
      this.neutralHeatmapTarget === "opponent"
        ? tr.neutralHeatmapAngelToggleLabelOpponent
        : tr.neutralHeatmapAngelToggleLabelMe;
  }

  private renderNeutralHeatmapPanel(replay: Replay): void {
    const seated = getSeatedPorts(replay);
    if (
      seated.length !== 2 ||
      this.perspectivePort === null ||
      !supportsNeutralAnalysis(replay.matchSettings?.stageId)
    ) {
      this.neutralHeatmapSection.hidden = true;
      return;
    }

    this.neutralHeatmapSection.hidden = false;
    const opponentPort = seated.find((p) => p !== this.perspectivePort)!;

    const points = collectHeatmapPoints(
      replay,
      this.perspectivePort,
      opponentPort,
      this.neutralHeatmapAngelToggle.checked,
    );
    renderNeutralHeatmap(
      this.neutralHeatmapCanvas,
      replay.matchSettings?.stageId,
      points,
      this.neutralHeatmapTarget,
    );
  }

  private renderMatchTimelinePanel(replay: Replay): void {
    const bounds = getPlaybackTimelineBounds(replay);
    const timelineOptions = {
      countdownFrameCount: bounds.countdownCount,
      pauseMarkers: this.pauseMarkers,
      totalFrameCount: bounds.totalCount,
    };
    const seated = getSeatedPorts(replay);
    if (
      seated.length !== 2 ||
      this.perspectivePort === null ||
      bounds.ongoingCount === 0
    ) {
      this.scrubberBar.setClassifications([], [], timelineOptions);
      return;
    }
    const opponentPort = seated.find((p) => p !== this.perspectivePort)!;
    const classifications = classifyMatchFrames(
      replay,
      this.perspectivePort,
      opponentPort,
    );
    const stockLossMarkers = findStockLossFrames(
      replay,
      this.perspectivePort,
      opponentPort,
    );
    this.scrubberBar.setClassifications(
      classifications,
      stockLossMarkers,
      timelineOptions,
    );
  }

  private showScrubberPreview(frameIndex: number, clientX: number): void {
    const replay = this.currentReplay;
    if (!replay) return;
    const frame = getPlaybackFrame(replay, frameIndex);
    if (!frame) return;

    if (!this.scrubberPreviewRenderer) {
      this.scrubberPreviewRenderer = new StageRenderer(
        this.scrubberPreviewCanvas,
      );
      // Always the default grid theme, independent of the main view's
      // current theme, so the small tooltip stays legible regardless.
      this.scrubberPreviewRenderer.setBackgroundTheme("grid");
      this.scrubberPreviewCamera = new Camera(
        this.scrubberPreviewCanvas.width,
        this.scrubberPreviewCanvas.height,
      );
    }

    const targets: Array<{ x: number; y: number }> = [];
    for (const panel of this.panels) {
      const post = frame.ports[panel.port]?.state;
      if (
        !post ||
        isDeadState(post.actionStateId) ||
        post.stocksRemaining < 0
      ) {
        continue;
      }
      const size = characterSize(post.characterId, replay.header?.goodName);
      const crouching = isCrouchState(post.actionStateId);
      const height = size.height * (crouching ? 0.5 : 1.0);
      const halfWidth = size.width / 2;
      targets.push(
        { x: post.positionX - halfWidth, y: post.positionY },
        { x: post.positionX + halfWidth, y: post.positionY + height },
      );
    }
    this.scrubberPreviewCamera!.update(targets, true);
    this.scrubberPreviewRenderer.render(
      this.scrubberPreviewCamera!,
      frame,
      replay.matchSettings?.stageId,
      replay,
      frameIndex,
      this.perspectivePort,
    );

    this.scrubberPreviewFrameLabel.textContent = formatScrubberPreviewLabel(
      replay,
      frameIndex,
    );

    const barRect = this.scrubberBarEl.getBoundingClientRect();
    if (this.scrubberPreviewPauseLabel) {
      const toleranceFrames = Math.max(
        2,
        Math.ceil(
          (Math.max(1, this.totalPlaybackFrames) / Math.max(1, barRect.width)) *
            6,
        ),
      );
      const nearbyPause = findPauseNearFrame(
        this.pauseMarkers,
        frameIndex,
        toleranceFrames,
      );
      if (nearbyPause) {
        const who = formatPausingPlayer(replay, nearbyPause.pausingPort);
        this.scrubberPreviewPauseLabel.textContent = t().scrubberPauseTooltip(
          who,
          nearbyPause.durationSeconds.toFixed(2),
          nearbyPause.durationFrames,
          nearbyPause.afterFrame,
        );
        this.scrubberPreviewPauseLabel.hidden = false;
      } else {
        this.scrubberPreviewPauseLabel.hidden = true;
      }
    }

    this.scrubberPreviewTooltip.hidden = false;
    const tooltipWidth =
      this.scrubberPreviewTooltip.offsetWidth ||
      this.scrubberPreviewCanvas.width + 14;
    const tooltipHeight = this.scrubberPreviewTooltip.offsetHeight || 180;
    const margin = 8;
    const maxLeft = Math.max(margin, window.innerWidth - margin - tooltipWidth);
    const targetLeft = Math.min(
      Math.max(clientX - tooltipWidth / 2, margin),
      maxLeft,
    );
    this.scrubberPreviewTooltip.style.left = `${targetLeft}px`;

    let targetTop = barRect.top - tooltipHeight - 12;
    if (targetTop < margin) {
      if (barRect.bottom + 12 + tooltipHeight <= window.innerHeight - margin) {
        targetTop = barRect.bottom + 12;
      } else {
        targetTop = margin;
      }
    }
    this.scrubberPreviewTooltip.style.top = `${targetTop}px`;
  }

  private hideScrubberPreview(): void {
    this.scrubberPreviewTooltip.hidden = true;
  }

  /**
   * "See all games in this matchup" link in the Match Stats panel. Exact
   * character IDs only (no JP/NA pooling, per docs/product/README.md).
   */
  private renderMatchupLink(replay: Replay, perspectivePort: PortIndex): void {
    const tr = t();
    const seated = getSeatedPorts(replay);
    const opponentPort = seated.find((p) => p !== perspectivePort);
    if (opponentPort === undefined || !this.onViewMatchupCb) {
      this.matchupLinkWrap.hidden = true;
      return;
    }
    const myChar = replay.matchSettings?.characterId[perspectivePort] ?? -1;
    const oppChar = replay.matchSettings?.characterId[opponentPort] ?? -1;
    if (myChar < 0 || oppChar < 0) {
      this.matchupLinkWrap.hidden = true;
      return;
    }
    this.matchupLinkWrap.hidden = false;
    this.matchupLinkBtn.textContent = tr.matchupViewLinkLabel;
    this.matchupLinkBtn.onclick = () => {
      this.onViewMatchupCb?.(myChar, oppChar);
    };
  }

  private renderStatsPanel(replay: Replay): void {
    this.statsPanel.innerHTML = "";
    const tr = t();

    const edgeEvents = this.matchEvents.filter(
      (ev): ev is EdgeGuardEvent =>
        ev.kind === "situation-entered" ||
        ev.kind === "recovery-success" ||
        ev.kind === "recovery-failure",
    );
    const ledgeEvents = this.matchEvents.filter(
      (ev): ev is LedgeTrapEvent =>
        ev.kind === "ledge-getup-entered" ||
        ev.kind === "ledge-getup-success" ||
        ev.kind === "ledge-getup-failure",
    );
    const angelEvents = this.matchEvents.filter(
      (ev): ev is AngelInvincibilityEvent =>
        ev.kind === "angel-entered" ||
        ev.kind === "angel-avoid-success" ||
        ev.kind === "angel-avoid-failure",
    );
    const analysed = supportsNeutralAnalysis(replay.matchSettings?.stageId);
    if (
      this.perspectivePort === null ||
      (analysed && this.matchEvents.length === 0)
    ) {
      this.statsPanel.appendChild(this.statsEmpty);
      this.statsEmpty.hidden = false;
      this.recoveryWidget.hidden = true;
      this.edgeGuardWidget.hidden = true;
      this.ledgeGetupWidget.hidden = true;
      this.ledgeTrapWidget.hidden = true;
      this.matchupLinkWrap.hidden = true;
      this.renderNeutralHitsPanel(replay);
      this.renderCombosPanel(replay);
      this.renderMicroStatsPanel(replay);
      this.renderDIPanel(replay);
      this.renderCharacterMetaPanel(replay);
      return;
    }

    this.renderMatchupLink(replay, this.perspectivePort);

    // Situations the recovery classifier confirmed were unsurvivable at entry are excluded from
    // Recovery% entirely -- see edgeGuard.ts's computeEdgeGuardStats doc comment and
    // docs/superpowers/specs/2026-09-10-classifier-aware-recovery-stats.md.
    const classifiedSituations = computeClassifiedSituations(replay);
    const stats = computeEdgeGuardStats(
      edgeEvents,
      this.perspectivePort,
      hopelessEnteredFrameIndices(classifiedSituations),
    );
    const ledgeStats = computeLedgeTrapStats(ledgeEvents, this.perspectivePort);
    const angelStats = computeAngelInvincibilityStats(
      angelEvents,
      this.perspectivePort,
    );
    const neutralStats = computeNeutralHitsStats(replay, this.perspectivePort);

    const pct = (n: number, d: number): string =>
      d === 0 ? "—" : `${Math.round((n / d) * 100)}%`;

    const addRow = (
      label: string,
      successes: number,
      total: number,
      successClass: "pct-success" | "pct-failure",
      baselinePct?: number | null,
      subtext?: string,
    ): void => {
      const row = document.createElement("div");
      row.className = "stat-row";

      const lbl = document.createElement("div");
      lbl.className = "stat-row-label";
      lbl.textContent = label;

      const val = document.createElement("div");
      val.className = "stat-row-value";

      const pctSpan = document.createElement("span");
      pctSpan.className = `stat-pct ${total > 0 ? successClass : ""}`;
      pctSpan.textContent = pct(successes, total);
      val.appendChild(pctSpan);

      if (total > 0 && baselinePct !== null && baselinePct !== undefined) {
        const matchPct = (successes / total) * 100;
        const diff = Math.round(matchPct - baselinePct);
        const sign = diff > 0 ? "+" : "";
        const deltaSpan = document.createElement("span");
        deltaSpan.className = `stat-match-delta ${diff > 0 ? "pct-delta-pos" : diff < 0 ? "pct-delta-neg" : ""}`;
        deltaSpan.textContent = ` (${sign}${diff}%)`;
        deltaSpan.title = `${tr.vsOverall(`${sign}${diff}%`)} (${Math.round(baselinePct)}% avg)`;
        val.appendChild(deltaSpan);
      }

      val.append(`  ${tr.situations(successes, total)}`);

      row.appendChild(lbl);
      row.appendChild(val);
      if (subtext) {
        const sub = document.createElement("div");
        sub.className = "stat-subdetail";
        sub.textContent = subtext;
        row.appendChild(sub);
      }
      this.statsPanel.appendChild(row);
    };

    const addValueRow = (
      label: string,
      valueStr: string,
      subtext?: string,
      baselineHits?: number | null,
    ): void => {
      const row = document.createElement("div");
      row.className = "stat-row";

      const lbl = document.createElement("div");
      lbl.className = "stat-row-label";
      lbl.textContent = label;

      const val = document.createElement("div");
      val.className = "stat-row-value";

      const valSpan = document.createElement("span");
      valSpan.className = "stat-pct";
      valSpan.textContent = valueStr;
      val.appendChild(valSpan);

      if (
        neutralStats.averageHitsPerStock !== null &&
        baselineHits !== null &&
        baselineHits !== undefined
      ) {
        const diff = Number(
          (neutralStats.averageHitsPerStock - baselineHits).toFixed(1),
        );
        const sign = diff > 0 ? "+" : "";
        const deltaSpan = document.createElement("span");
        // For neutral hits per stock, fewer is better
        deltaSpan.className = `stat-match-delta ${diff < 0 ? "pct-delta-pos" : diff > 0 ? "pct-delta-neg" : ""}`;
        deltaSpan.textContent = ` (${sign}${diff.toFixed(1)})`;
        deltaSpan.title = `${tr.vsOverall(`${sign}${diff.toFixed(1)}`)} (${baselineHits.toFixed(1)} avg)`;
        val.appendChild(deltaSpan);
      }

      if (subtext) {
        val.append(`  ${subtext}`);
      }

      row.appendChild(lbl);
      row.appendChild(val);
      this.statsPanel.appendChild(row);
    };

    const addAngelRow = (): void =>
      addRow(
        tr.angelAvoid,
        angelStats.avoidSuccesses,
        angelStats.avoidSituations,
        "pct-success",
        this.matchupBaseline?.angelAvoidPct,
      );

    // The angel platform is the same everywhere; everything else is stage
    // analysis.
    if (!analysed) {
      addAngelRow();
      const note = document.createElement("p");
      note.className = "stat-subdetail";
      note.textContent = tr.neutralAnalysisDreamLandOnly;
      this.statsPanel.appendChild(note);
      this.buildSituationWidgets(replay);
      this.renderNeutralHitsPanel(replay);
      this.renderCombosPanel(replay);
      this.renderMicroStatsPanel(replay);
      this.renderDIPanel(replay);
      this.renderCharacterMetaPanel(replay);
      return;
    }

    addRow(
      tr.recovery,
      stats.recoverySuccesses,
      stats.recoverySituations,
      "pct-success",
      this.matchupBaseline?.recoveryPct,
    );
    // Classifier-aware breakdown (see
    // docs/superpowers/specs/2026-09-10-classifier-aware-recovery-stats.md, phase 2). The rows
    // above already exclude "hopeless" situations entirely (see computeEdgeGuardStats' doc
    // comment); this section adds a further, purely additive contestable-only view on top, plus
    // the ledge-hog-opportunity stat. Hidden entirely when there's nothing classified to show
    // (matches without Dream Land's ground, or a match with no classifier-supported characters involved).
    if (supportsNeutralAnalysis(replay.matchSettings?.stageId)) {
      const classified = classifiedSituations;
      const recovering = classified.filter(
        (s) => s.recoveringPort === this.perspectivePort,
      );
      const guarding = classified.filter(
        (s) => s.edgeGuardingPort === this.perspectivePort,
      );

      const breakdownText = (situations: ClassifiedSituation[]): string => {
        const counts: Record<SituationCategory, number> = {
          hopeless: 0,
          contestable: 0,
          unclassified: 0,
        };
        for (const s of situations) counts[s.category]++;
        return tr.situationBreakdown(
          counts.hopeless,
          counts.contestable,
          counts.unclassified,
        );
      };

      // Kept narrow to entryVerdict === "dead-if-ledge-occupied" specifically, NOT the broader
      // "contestable" category -- this sub-stat's whole point is the true ledge-hinges-the-outcome
      // 50/50, and diluting it with the "reaches-stage" situations now folded into "contestable"
      // would make it meaningless (see classifiedSituations.ts's top doc comment).
      const recoveringContestable = recovering.filter(
        (s) => s.entryVerdict === "dead-if-ledge-occupied",
      );
      if (recoveringContestable.length > 0) {
        addRow(
          tr.recoveryContestableLabel,
          recoveringContestable.filter(
            (s) => s.resolutionKind === "recovery-success",
          ).length,
          recoveringContestable.length,
          "pct-success",
          null,
          breakdownText(recovering),
        );
      }

      // Same narrowing as recoveringContestable above -- "Ledge-hog opportunities" only makes
      // sense for the situations where holding the ledge is literally the deciding factor.
      const guardingContestable = guarding.filter(
        (s) => s.entryVerdict === "dead-if-ledge-occupied",
      );

      // Edge Guard Effectiveness: replaces the old binary "contestable only" kill-rate row with
      // partial credit for damage dealt even without a kill, and penalties for a missed ledge-hog
      // opportunity or a possible accidental save -- per the user directly (2026-09-10/11), the
      // plain kill-rate number was too coarse to distinguish "landed a real punish but they
      // survived" from "did nothing" from "actively backfired." See
      // edgeGuardEffectivenessScore's own doc comment in classifiedSituations.ts for the tiers.
      const effectiveness = averageEdgeGuardEffectiveness(
        classified,
        this.perspectivePort,
      );
      // Always shown whenever this port had any edge-guard situations at all, even when none of
      // them were in scope for scoring ("—") -- per the user (2026-09-11): "the match stats panel
      // doesn't have edge guard effectiveness," reported against a match where scoreable
      // (contestable/anomalous) situations happened to be zero. Hiding the row entirely in that
      // case reads as broken rather than "nothing scoreable happened."
      if (guarding.length > 0) {
        const scoredCount = guarding.filter(
          (s) => edgeGuardEffectivenessScore(s) !== null,
        ).length;
        const row = document.createElement("div");
        row.className = "stat-row";
        const lbl = document.createElement("div");
        lbl.className = "stat-row-label";
        lbl.textContent = tr.edgeGuardEffectivenessLabel;
        const val = document.createElement("div");
        val.className = "stat-row-value";
        const valSpan = document.createElement("span");
        if (effectiveness !== null) {
          valSpan.className = `stat-pct ${effectiveness < 0 ? "pct-failure" : "pct-success"}`;
          valSpan.textContent = `${edgeGuardEffectivenessGrade(effectiveness)} (${Math.round(effectiveness)})`;
          valSpan.title = tr.edgeGuardEffectivenessScorePointsTitle(
            Math.round(effectiveness),
          );
        } else {
          valSpan.className = "stat-pct";
          valSpan.textContent = "—";
        }
        val.appendChild(valSpan);
        val.append(`  ${tr.edgeGuardEffectivenessSummary(scoredCount)}`);
        row.appendChild(lbl);
        row.appendChild(val);
        // No hopeless/contestable/unclassified breakdown here -- per the user (2026-09-12), it
        // wasn't actionable for the user (unlike the Recovery-contestable-only row below, which
        // keeps its own breakdownText call).
        this.statsPanel.appendChild(row);
      }

      // "Ledge-hog opportunities": every contestable situation where holding the ledge was the
      // correct, decisive call. successes = how often they actually held it; the subtext calls
      // out how many of the misses were confirmed (via missedLedgeHogOpportunity) to actually
      // cost the kill, vs. just being technically open but not exploited.
      if (guardingContestable.length > 0) {
        const held = guardingContestable.filter(
          (s) => s.edgeGuarderHeldLedge,
        ).length;
        const missed = guardingContestable.filter(
          (s) => s.missedLedgeHogOpportunity,
        ).length;
        addRow(
          tr.ledgeHogOpportunitiesLabel,
          held,
          guardingContestable.length,
          "pct-success",
          null,
          missed > 0
            ? tr.ledgeHogOpportunitiesMissedSummary(missed)
            : undefined,
        );
      }
    }

    const addLedgeRow = (
      label: string,
      successes: number,
      total: number,
      under100Successes: number,
      under100Total: number,
      over100Successes: number,
      over100Total: number,
      baselinePct?: number | null,
    ): void => {
      const row = document.createElement("div");
      row.className = "stat-row";

      const lbl = document.createElement("span");
      lbl.className = "stat-row-label";
      lbl.textContent = label;

      const val = document.createElement("div");
      val.className = "stat-row-value";

      const pctSpan = document.createElement("span");
      if (total === 0) {
        pctSpan.className = "stat-pct";
        pctSpan.textContent = "—";
      } else {
        const pct = Math.round((successes / total) * 100);
        pctSpan.className = "stat-pct pct-success";
        pctSpan.textContent = `${pct}%`;
      }

      const countSpan = document.createElement("span");
      countSpan.className = "stat-count";
      countSpan.textContent = ` (${successes}/${total})`;

      val.appendChild(pctSpan);
      val.appendChild(countSpan);

      if (baselinePct !== undefined && baselinePct !== null && total > 0) {
        const currentPct = (successes / total) * 100;
        const delta = Math.round(currentPct - baselinePct);
        const deltaSpan = document.createElement("span");
        deltaSpan.className = `stat-match-delta ${delta >= 0 ? "pct-delta-pos" : "pct-delta-neg"}`;
        deltaSpan.textContent = delta >= 0 ? `+${delta}%` : `${delta}%`;
        val.appendChild(deltaSpan);
      }

      row.appendChild(lbl);
      row.appendChild(val);

      if (total > 0) {
        const sub = document.createElement("div");
        sub.className = "stat-subdetail";
        const uPct =
          under100Total > 0
            ? `${Math.round((under100Successes / under100Total) * 100)}%`
            : "—";
        const oPct =
          over100Total > 0
            ? `${Math.round((over100Successes / over100Total) * 100)}%`
            : "—";
        sub.textContent = `<100%: ${under100Successes}/${under100Total} (${uPct}) | ≥100%: ${over100Successes}/${over100Total} (${oPct})`;
        row.appendChild(sub);
      }

      this.statsPanel.appendChild(row);
    };

    addLedgeRow(
      tr.ledgeGetup,
      ledgeStats.ledgeGetupSuccesses,
      ledgeStats.ledgeGetupSituations,
      ledgeStats.ledgeGetupUnder100Successes,
      ledgeStats.ledgeGetupUnder100Situations,
      ledgeStats.ledgeGetupOver100Successes,
      ledgeStats.ledgeGetupOver100Situations,
      this.matchupBaseline?.ledgeGetupPct,
    );
    addLedgeRow(
      tr.ledgeTrap,
      ledgeStats.ledgeTrapSuccesses,
      ledgeStats.ledgeTrapSituations,
      ledgeStats.ledgeTrapUnder100Successes,
      ledgeStats.ledgeTrapUnder100Situations,
      ledgeStats.ledgeTrapOver100Successes,
      ledgeStats.ledgeTrapOver100Situations,
      this.matchupBaseline?.ledgeTrapPct,
    );
    addAngelRow();
    addValueRow(
      tr.neutralHitsPerStock,
      neutralStats.averageHitsPerStock !== null
        ? neutralStats.averageHitsPerStock.toFixed(1)
        : "—",
      neutralStats.stocksTaken > 0
        ? tr.neutralHitsTakenSummary(
            neutralStats.totalHitsLanded,
            neutralStats.stocksTaken,
          )
        : tr.noStocksTaken,
      this.matchupBaseline?.neutralHitsPerStock,
    );

    this.buildSituationWidgets(replay);
    this.renderNeutralHitsPanel(replay);
    this.renderCombosPanel(replay);
    this.renderMicroStatsPanel(replay);
    this.renderDIPanel(replay);
    this.renderCharacterMetaPanel(replay);
  }

  private buildSituationWidgets(replay: Replay): void {
    const tr = t();
    this.recoveryList.innerHTML = "";
    this.edgeGuardList.innerHTML = "";
    this.ledgeGetupList.innerHTML = "";
    this.ledgeTrapList.innerHTML = "";

    const edgeEvents = this.matchEvents.filter(
      (ev): ev is EdgeGuardEvent =>
        ev.kind === "situation-entered" ||
        ev.kind === "recovery-success" ||
        ev.kind === "recovery-failure",
    );
    const ledgeEvents = this.matchEvents.filter(
      (ev): ev is LedgeTrapEvent =>
        ev.kind === "ledge-getup-entered" ||
        ev.kind === "ledge-getup-success" ||
        ev.kind === "ledge-getup-failure",
    );

    if (
      this.perspectivePort === null ||
      this.matchEvents.length === 0 ||
      !supportsNeutralAnalysis(replay.matchSettings?.stageId)
    ) {
      this.recoveryWidget.hidden = true;
      this.edgeGuardWidget.hidden = true;
      this.ledgeGetupWidget.hidden = true;
      this.ledgeTrapWidget.hidden = true;
      return;
    }

    this.recoveryWidget.hidden = false;
    this.edgeGuardWidget.hidden = false;
    this.ledgeGetupWidget.hidden = false;
    this.ledgeTrapWidget.hidden = false;

    interface EdgeSituationRecord {
      enteredFrameIndex: number;
      enteredFrame: number;
      outcome: "success" | "failure" | "open";
      recoveringPort: PortIndex;
      edgeGuardingPort: PortIndex;
      category?: SituationCategory;
      missedLedgeHogOpportunity?: boolean;
      possibleAccidentalSave?: boolean;
      /** Edge Guard Effectiveness score for this situation (see classifiedSituations.ts) --
       * undefined if the situation isn't classified, null if classified but out of scope for
       * scoring ("unclassified", or a hopeless situation that resolved normally). Shown
       * per the user (2026-09-11): "we need to update that edge guards panel to show the
       * classification of how successful the edge guard was, not just a checkmark." */
      effectivenessScore?: number | null;
      /** Raw damage dealt by the edge-guarder during the situation window -- shown alongside
       * effectivenessScore so the score can be independently checked against the underlying fact,
       * not just trusted as a black-box number. Per the user (2026-09-11): "the edge guards panel
       * doesn't list the scoring result (KO, how much damage, etc.) ... so i can't independently
       * verify this." */
      damageDealtByGuarder?: number;
      /** Was the edge-guarder hit by the recovering player during the situation window? Feeds a
       * flat -25 modifier in edgeGuardEffectivenessScore, applied on top of whatever the base
       * tier is -- per the user (2026-09-11): "if the player is hit with an attack by the
       * recovering character before they grab ledge or land on stage, that's a -25." */
      edgeGuarderWasHit?: boolean;
    }

    // Keyed by enteredFrameIndex, which is unique per situation across a match (edgeGuard.ts only
    // ever has one situation open at a time) -- see
    // docs/superpowers/specs/2026-09-10-classifier-aware-recovery-stats.md, phase 2.
    const classifiedByEntry = new Map<number, ClassifiedSituation>(
      computeClassifiedSituations(replay).map((s) => [s.enteredFrameIndex, s]),
    );

    const edgeSituations: EdgeSituationRecord[] = [];
    let currentEdgeSit: EdgeSituationRecord | null = null;

    for (const ev of edgeEvents) {
      if (ev.kind === "situation-entered") {
        if (currentEdgeSit) {
          edgeSituations.push(currentEdgeSit);
        }
        const classified = classifiedByEntry.get(ev.frameIndex);
        currentEdgeSit = {
          enteredFrameIndex: ev.frameIndex,
          enteredFrame: ev.frame,
          outcome: "open",
          recoveringPort: ev.recoveringPort,
          edgeGuardingPort: ev.edgeGuardingPort,
          category: classified?.category,
          missedLedgeHogOpportunity: classified?.missedLedgeHogOpportunity,
          possibleAccidentalSave: classified?.possibleAccidentalSave,
          effectivenessScore: classified
            ? edgeGuardEffectivenessScore(classified)
            : undefined,
          damageDealtByGuarder: classified?.damageDealtByGuarder,
          edgeGuarderWasHit: classified?.edgeGuarderWasHit,
        };
      } else if (
        ev.kind === "recovery-success" ||
        ev.kind === "recovery-failure"
      ) {
        if (currentEdgeSit) {
          currentEdgeSit.outcome =
            ev.kind === "recovery-success" ? "success" : "failure";
          edgeSituations.push(currentEdgeSit);
          currentEdgeSit = null;
        }
      }
    }
    if (currentEdgeSit) {
      edgeSituations.push(currentEdgeSit);
    }

    interface LedgeSituationRecord {
      enteredFrameIndex: number;
      enteredFrame: number;
      outcome: "success" | "failure" | "open";
      ledgePort: PortIndex;
      trapPort: PortIndex;
      damageAtEntry: number;
      isUnder100: boolean;
    }

    const ledgeSituations: LedgeSituationRecord[] = [];
    let currentLedgeSit: LedgeSituationRecord | null = null;

    for (const ev of ledgeEvents) {
      if (ev.kind === "ledge-getup-entered") {
        if (currentLedgeSit) {
          ledgeSituations.push(currentLedgeSit);
        }
        currentLedgeSit = {
          enteredFrameIndex: ev.frameIndex,
          enteredFrame: ev.frame,
          outcome: "open",
          ledgePort: ev.ledgePort,
          trapPort: ev.trapPort,
          damageAtEntry: ev.damageAtEntry,
          isUnder100: ev.isUnder100,
        };
      } else if (
        ev.kind === "ledge-getup-success" ||
        ev.kind === "ledge-getup-failure"
      ) {
        if (currentLedgeSit) {
          currentLedgeSit.outcome =
            ev.kind === "ledge-getup-success" ? "success" : "failure";
          ledgeSituations.push(currentLedgeSit);
          currentLedgeSit = null;
        }
      }
    }
    if (currentLedgeSit) {
      ledgeSituations.push(currentLedgeSit);
    }

    const recoverySituations = edgeSituations.filter(
      (s) => s.recoveringPort === this.perspectivePort,
    );
    const edgeGuardSituations = edgeSituations.filter(
      (s) =>
        s.edgeGuardingPort === this.perspectivePort &&
        // Hopeless situations don't belong in the Edge Guard list at all unless the edge-guarder
        // managed to mess it up (a possible accidental save) -- per the user (2026-09-11): a
        // situation the recovering player was never going to escape isn't a real edge-guard test,
        // same reasoning as excluding it from EdgeGuard% and the Neutral Analysis "Edge Guard"
        // chip. Doesn't affect the Recovery list -- that's still relevant context from the
        // recovering player's own perspective.
        !(s.category === "hopeless" && !s.possibleAccidentalSave),
    );
    const ledgeGetupSituations = ledgeSituations.filter(
      (s) => s.ledgePort === this.perspectivePort,
    );
    const ledgeTrapSituations = ledgeSituations.filter(
      (s) => s.trapPort === this.perspectivePort,
    );

    const renderList = (
      container: HTMLDivElement,
      items: Array<{
        enteredFrameIndex: number;
        enteredFrame: number;
        outcome: "success" | "failure" | "open";
        damageAtEntry?: number;
        isUnder100?: boolean;
        category?: SituationCategory;
        missedLedgeHogOpportunity?: boolean;
        possibleAccidentalSave?: boolean;
        effectivenessScore?: number | null;
        damageDealtByGuarder?: number;
        edgeGuarderWasHit?: boolean;
      }>,
      isSuccessOutcome: (outcome: "success" | "failure") => boolean,
      showEffectivenessScore = false,
    ): void => {
      if (items.length === 0) {
        const empty = document.createElement("div");
        empty.className = "situation-empty";
        empty.textContent = tr.noSituations;
        container.appendChild(empty);
        return;
      }

      items.forEach((sit, index) => {
        const row = document.createElement("div");
        row.className = "situation-row";

        const indexEl = document.createElement("span");
        indexEl.className = "situation-index";
        indexEl.textContent = `#${index + 1}`;

        const timeEl = document.createElement("span");
        timeEl.className = "situation-time";
        timeEl.textContent = `${formatElapsed(sit.enteredFrameIndex)} (${sit.enteredFrame}F)`;

        let isSuccess: boolean | null;
        if (sit.outcome === "open") {
          isSuccess = null;
        } else {
          isSuccess = isSuccessOutcome(sit.outcome);
        }

        row.appendChild(indexEl);
        row.appendChild(timeEl);

        if (sit.damageAtEntry !== undefined) {
          const bracketEl = document.createElement("span");
          const isUnder100 = sit.isUnder100 ?? sit.damageAtEntry < 100;
          bracketEl.className = `situation-bracket ${isUnder100 ? "bracket-under100" : "bracket-over100"}`;
          bracketEl.textContent = `${isUnder100 ? "<100%" : "≥100%"} (${sit.damageAtEntry}%)`;
          row.appendChild(bracketEl);
        }

        // Only "hopeless" is ever shown as a per-situation badge. "contestable" is noise -- per
        // the user (2026-09-11): now that "reaches-stage"/"dead-if-ledge-occupied"/"unclassified"
        // are all merged/treated as "contestable" for scoring, it's the label on the overwhelming
        // majority of rows and stopped meaning anything specific. "unclassified" is hidden too --
        // per the user (2026-09-12): a Luigi mirror match showing "unclassified" on every single
        // row (Luigi isn't supported yet) prompted "i don't even want us to say 'no data'. i just
        // don't think we should say anything because it isn't actionable for the user." "hopeless"
        // stays -- that one IS still a distinct, trusted claim.
        if (sit.category === "hopeless") {
          const categoryEl = document.createElement("span");
          categoryEl.className = `situation-bracket category-${sit.category}`;
          categoryEl.textContent = tr.situationCategoryLabel(sit.category);
          row.appendChild(categoryEl);
        }

        // The outcome label IS the result for Edge Guard rows now -- per the user (2026-09-11): "we
        // should remove the checkmark and replace it with a 'KO' label or '<16%' etc," reaffirmed
        // (2026-09-11, later): "the 'edge guard' panel still is just showing a check or x ... I
        // told you to replace that with something related to the scoring (e.g. KO, reset, damage
        // >=65%)". This must show for EVERY resolved situation, not just ones that count toward
        // the Effectiveness average -- damageDealtByGuarder/outcome describe what actually
        // happened regardless of whether the classifier trusted the situation enough to score it
        // (a hopeless situation that resolved normally, or one the classifier had no opinion on at
        // all, still has a real, displayable outcome). Only genuinely open (unresolved) situations
        // fall back to the plain "..." badge below, since there's nothing to describe yet.
        let scoreLabelShown = false;
        if (showEffectivenessScore && sit.outcome !== "open") {
          const scoreEl = document.createElement("span");
          const score = sit.effectivenessScore;
          let detail: string;
          if (sit.missedLedgeHogOpportunity) {
            detail = tr.edgeGuardEffectivenessDetailMissedLedgeHog;
          } else if (sit.possibleAccidentalSave) {
            detail = tr.edgeGuardEffectivenessDetailAccidentalSave;
          } else if (sit.outcome === "failure") {
            detail = tr.edgeGuardEffectivenessDetailKO;
          } else if ((sit.damageDealtByGuarder ?? 0) > 0) {
            detail = tr.edgeGuardEffectivenessDetailDamage(
              Math.round(sit.damageDealtByGuarder!),
            );
          } else {
            detail = tr.edgeGuardEffectivenessDetailReset;
          }
          if (sit.edgeGuarderWasHit) {
            detail = tr.edgeGuardEffectivenessDetailWithHitTaken(detail);
          }
          scoreEl.className = `situation-bracket ${score !== undefined && score !== null ? (score < 0 ? "bracket-over100" : score >= 70 ? "bracket-under100" : "") : ""}`;
          scoreEl.textContent = detail;
          if (score !== undefined && score !== null) {
            scoreEl.title = tr.edgeGuardEffectivenessScorePointsTitle(score);
          }
          row.appendChild(scoreEl);
          scoreLabelShown = true;
        }

        // Recovery list only, or an Edge Guard situation with no tier label shown above -- Edge
        // Guard rows with a tier label already say this via that label.
        if (!scoreLabelShown && sit.missedLedgeHogOpportunity) {
          const flagEl = document.createElement("span");
          flagEl.className = "situation-bracket category-flag";
          flagEl.textContent = tr.situationMissedLedgeHogBadge;
          flagEl.title = tr.situationMissedLedgeHogTitle;
          row.appendChild(flagEl);
        }
        if (!scoreLabelShown && sit.possibleAccidentalSave) {
          const flagEl = document.createElement("span");
          flagEl.className = "situation-bracket category-flag";
          flagEl.textContent = tr.situationAccidentalSaveBadge;
          flagEl.title = tr.situationAccidentalSaveTitle;
          row.appendChild(flagEl);
        }

        if (!scoreLabelShown) {
          const badgeEl = document.createElement("span");
          if (isSuccess === true) {
            badgeEl.className = "situation-badge success";
            badgeEl.textContent = tr.situationSuccessBadge;
          } else if (isSuccess === false) {
            badgeEl.className = "situation-badge failure";
            badgeEl.textContent = tr.situationFailureBadge;
          } else {
            badgeEl.className = "situation-badge open";
            badgeEl.textContent = tr.situationOpenBadge;
          }
          row.appendChild(badgeEl);
        }

        row.addEventListener("click", () => {
          this.dismissQuickAttackOverlay();
          // Seek 1.0 second (60 frames at 60fps) before the situation began and play automatically
          const targetFrameIndex = Math.max(0, sit.enteredFrameIndex - 60);
          this.playback?.seek(targetFrameIndex);
          this.playback?.play();
        });

        container.appendChild(row);
      });
    };

    renderList(
      this.recoveryList,
      recoverySituations,
      (outcome) => outcome === "success",
    );
    renderList(
      this.edgeGuardList,
      edgeGuardSituations,
      (outcome) => outcome === "failure",
      true,
    );
    renderList(
      this.ledgeGetupList,
      ledgeGetupSituations,
      (outcome) => outcome === "success",
    );
    renderList(
      this.ledgeTrapList,
      ledgeTrapSituations,
      (outcome) => outcome === "failure",
    );
  }

  private updateVodAnnotatorBtn(): void {
    if (!this.vodAnnotatorBtn) return;
    const tr = t();
    const needsPerspective = this.perspectivePort === null;
    this.vodAnnotatorBtn.disabled = needsPerspective;
    this.vodAnnotatorBtn.title = needsPerspective
      ? tr.vodAnnotatorNeedsPerspectiveTitle
      : tr.openInVodAnnotatorTitle;
  }

  private formatNeutralAttackerMove(
    e: NeutralHitEvent,
    replay: Replay | null,
  ): string | null {
    if (!e.attackerMove) return null;
    const charId = replay?.matchSettings?.characterId[e.attackerPort];
    return formatNeutralMove(e.attackerMove, {
      characterId: charId,
      projectileKind: e.attackerProjectileKind,
      goodName: replay?.header?.goodName,
    });
  }

  private formatNeutralReasonText(
    e: NeutralHitEvent,
    replay: Replay | null,
  ): string {
    const tr = t();
    let base: string;
    switch (e.reason) {
      case "missed-z-cancel":
        base = tr.neutralReasonMissedZCancel;
        break;
      case "shield-pressure":
        base = tr.neutralReasonShieldPressure;
        break;
      case "shield-punish":
        base = tr.neutralReasonShieldPunish;
        break;
      case "roll-punish":
        base = tr.neutralReasonRollPunish;
        break;
      case "landing-lag":
        base = tr.neutralReasonLandingLag;
        break;
      case "ledge-punish":
        base = tr.neutralReasonLedgePunish;
        break;
      case "tech-chase":
        base = tr.neutralReasonTechChase;
        break;
      case "whiff-punish":
        base = tr.neutralReasonWhiffPunish;
        break;
      case "stuffed-startup":
        base = tr.neutralReasonStuffedStartup;
        break;
      case "unsafe-hit":
        base = tr.neutralReasonUnsafeHit;
        break;
      case "jump-punish":
        base = tr.neutralReasonJumpPunish;
        break;
      case "air-hit":
        base = tr.neutralReasonAirHit;
        break;
      case "standing-hit":
        base =
          e.hitType === "grab"
            ? tr.neutralReasonStandingGrab
            : tr.neutralReasonStandingHit;
        break;
      case "trade":
        base = tr.neutralReasonTrade;
        break;
      case "reversal":
        base = tr.neutralReasonReversal;
        break;
      default:
        base = tr.neutralReasonUnknown;
        break;
    }

    if (e.victimMove) {
      const victimCharId = replay?.matchSettings?.characterId[e.victimPort];
      const victimMoveLabel = formatNeutralMove(e.victimMove, {
        characterId: victimCharId,
        goodName: replay?.header?.goodName,
      });
      return `${base} (${victimMoveLabel})`;
    }
    return base;
  }

  private neutralReasonBadgeClass(reason: NeutralHitEvent["reason"]): string {
    switch (reason) {
      case "missed-z-cancel":
        return "neutral-badge-missed-zc";
      case "shield-pressure":
        return "neutral-badge-shield";
      case "shield-punish":
        return "neutral-badge-shield-punish";
      case "roll-punish":
        return "neutral-badge-roll";
      case "landing-lag":
        return "neutral-badge-landing";
      case "ledge-punish":
        return "neutral-badge-ledge";
      case "tech-chase":
        return "neutral-badge-tech-chase";
      case "whiff-punish":
        return "neutral-badge-whiff";
      case "stuffed-startup":
        return "neutral-badge-stuffed";
      case "unsafe-hit":
        return "neutral-badge-unsafe-hit";
      case "jump-punish":
        return "neutral-badge-jump";
      case "air-hit":
        return "neutral-badge-air";
      case "standing-hit":
        return "neutral-badge-standing";
      case "trade":
        return "neutral-badge-trade";
      case "reversal":
        return "neutral-badge-reversal";
      default:
        return "neutral-badge-unknown";
    }
  }

  /** Exports every neutral win/loss (from the current perspective) and note, ignoring the panel's filter toggles. */
  private openInVodAnnotator(videoId: string, offsetSeconds: number): void {
    if (this.perspectivePort === null) return;
    const tr = t();
    const memos = buildVodMemos({
      videoId,
      offsetSeconds,
      pauses: this.pauseMarkers,
      perspectivePort: this.perspectivePort,
      events: this.neutralHitEvents,
      notes: this.matchNotes,
      describeEvent: (e) => {
        const move = this.formatNeutralAttackerMove(e, this.currentReplay);
        const reason = this.formatNeutralReasonText(e, this.currentReplay);
        const core = move ? `${move} — ${reason}` : reason;
        const prefix = e.isReversal ? `${tr.neutralReasonReversal}: ` : "";
        const hits = e.preSituationHits ?? e.totalHitsLanded;
        return hits
          ? `${prefix}${core} (${tr.neutralHitsBadge(hits)})`
          : `${prefix}${core}`;
      },
    });
    window.open(buildVodAnnotatorUrl(videoId, memos), "_blank", "noopener");
  }

  private renderNeutralHitsPanel(replay: Replay): void {
    const tr = t();
    this.updateVodAnnotatorBtn();
    this.neutralHitsList.innerHTML = "";

    if (replay.frames.length === 0) {
      this.updateSidebarVisibility();
      return;
    }

    this.updateSidebarVisibility();

    const anchoredNoteByFrame = new Map<number, MatchNote>();
    const freeformNotes: MatchNote[] = [];
    if (this.neutralShowComments) {
      for (const n of this.matchNotes) {
        if (n.eventFrameIndex !== undefined) {
          anchoredNoteByFrame.set(n.eventFrameIndex, n);
        } else {
          freeformNotes.push(n);
        }
      }
    }

    const createRow = (
      e: NeutralHitEvent,
      suppressAddNoteButton: boolean,
    ): HTMLElement => {
      const row = document.createElement("div");
      row.className = "situation-row neutral-interaction-row";
      row.dataset.frameIndex = String(e.frameIndex);
      row.dataset.endFrameIndex = String(e.endFrameIndex ?? e.frameIndex + 60);

      // Top line: time column + chips, side by side. A separate result line (below) can follow.
      const topLine = document.createElement("div");
      topLine.className = "neutral-interaction-top";

      // Left column: Elapsed Time (top) and Frame Number (bottom)
      const timeCol = document.createElement("div");
      timeCol.className = "neutral-time-col";

      const timeEl = document.createElement("span");
      timeEl.className = "situation-time";
      timeEl.textContent = formatElapsed(e.frameIndex);

      const frameEl = document.createElement("span");
      frameEl.className = "situation-frame";
      frameEl.textContent = `${e.frame}F`;

      timeCol.appendChild(timeEl);
      timeCol.appendChild(frameEl);
      topLine.appendChild(timeCol);

      // Right area: chips flow in order, left-aligned, wrapping if needed
      const chipsWrap = document.createElement("div");
      chipsWrap.className = "neutral-chips-wrap";

      const attackerMoveLabel = this.formatNeutralAttackerMove(e, replay);
      if (attackerMoveLabel) {
        const moveBadge = document.createElement("span");
        moveBadge.className = "neutral-badge-move";
        moveBadge.dataset.chip = "move";
        moveBadge.dataset.startFrame = String(e.frameIndex);
        moveBadge.dataset.endFrame = String(
          e.openingEndFrameIndex ?? e.frameIndex + 30,
        );
        moveBadge.textContent = attackerMoveLabel;
        chipsWrap.appendChild(moveBadge);
      }

      if (e.isReversal) {
        const revBadge = document.createElement("span");
        revBadge.className = "neutral-badge-reversal";
        revBadge.dataset.chip = "is-reversal";
        revBadge.dataset.startFrame = String(e.frameIndex);
        revBadge.dataset.endFrame = String(
          e.openingEndFrameIndex ?? e.frameIndex + 30,
        );
        revBadge.textContent = tr.neutralReasonReversal;
        chipsWrap.appendChild(revBadge);
      }

      const badgeEl = document.createElement("span");
      badgeEl.dataset.chip = "reason";
      badgeEl.dataset.startFrame = String(e.frameIndex);
      badgeEl.dataset.endFrame = String(
        e.openingEndFrameIndex ?? e.frameIndex + 30,
      );
      badgeEl.className = this.neutralReasonBadgeClass(e.reason);
      badgeEl.textContent = this.formatNeutralReasonText(e, replay);
      if (e.reasonDetail) {
        badgeEl.title = e.reasonDetail;
      }
      chipsWrap.appendChild(badgeEl);

      if (e.victimCornered) {
        const cornerBadge = document.createElement("span");
        cornerBadge.className = "neutral-badge-corner";
        cornerBadge.dataset.chip = "corner";
        cornerBadge.textContent = tr.neutralCornerBadge;
        chipsWrap.appendChild(cornerBadge);
      }

      // Hits are split into "before any situation conversion" (the original opening) and "during
      // one" (edge-guard/ledge-trap), per the user (2026-09-11): a single combined "3 hits" badge
      // shown right next to the opening reason wrongly implied all 3 hits happened during that
      // initial punish, when e.g. 1 did and 2 more landed later at the ledge. When there's no
      // conversion, preSituationHits === totalHitsLanded and situationHits is 0, so this reduces
      // to the old single-badge behavior automatically.
      const preSituationHits = e.preSituationHits ?? e.totalHitsLanded;
      const hasSituationHits = (e.situationHits ?? 0) > 0;
      // Shown whenever there's more than one hit, OR whenever a split is actually happening (even
      // a single pre-conversion hit) -- once the interaction is split into two phases, "1 hit"
      // disambiguates the opening from an implicit "some unknown number," per the user's own
      // desired wording ("Jump Punish, 1 hit, Ledge Trap, 2 hit").
      if (
        preSituationHits !== undefined &&
        (preSituationHits > 1 || hasSituationHits)
      ) {
        const hitsBadge = document.createElement("span");
        hitsBadge.className = "neutral-badge-hits";
        hitsBadge.dataset.chip = "hits";
        hitsBadge.dataset.startFrame = String(e.frameIndex);
        hitsBadge.dataset.endFrame = String(
          e.lastHitFrameIndex ?? e.frameIndex + 45,
        );
        hitsBadge.textContent = tr.neutralHitsBadge(preSituationHits);
        chipsWrap.appendChild(hitsBadge);
      }

      // Only the more specific tag is shown when both apply -- a ledge-trap situation always
      // implies the victim was also in an edge-guard/recovery situation en route to the ledge, so
      // showing both is redundant (per the user, 2026-09-11).
      if (e.convertedToLedgeTrap) {
        const ltBadge = document.createElement("span");
        ltBadge.className = "neutral-badge-conversion";
        ltBadge.dataset.chip = "ledge-trap";
        ltBadge.dataset.startFrame = String(
          e.ledgeTrapStartFrameIndex ?? e.frameIndex,
        );
        ltBadge.dataset.endFrame = String(
          e.ledgeTrapEndFrameIndex ?? e.endFrameIndex ?? e.frameIndex + 60,
        );
        ltBadge.textContent = tr.neutralConversionLedgeTrap;
        chipsWrap.appendChild(ltBadge);
      } else if (e.convertedToEdgeGuard) {
        const egBadge = document.createElement("span");
        egBadge.className = "neutral-badge-conversion";
        egBadge.dataset.chip = "edge-guard";
        egBadge.dataset.startFrame = String(
          e.edgeGuardStartFrameIndex ?? e.frameIndex,
        );
        egBadge.dataset.endFrame = String(
          e.edgeGuardEndFrameIndex ?? e.endFrameIndex ?? e.frameIndex + 60,
        );
        egBadge.textContent = tr.neutralConversionEdgeGuard;
        chipsWrap.appendChild(egBadge);
      }

      if (e.situationHits !== undefined && e.situationHits > 0) {
        const situationHitsBadge = document.createElement("span");
        situationHitsBadge.className = "neutral-badge-hits";
        situationHitsBadge.dataset.chip = "situation-hits";
        situationHitsBadge.dataset.startFrame = String(
          e.ledgeTrapStartFrameIndex ??
            e.edgeGuardStartFrameIndex ??
            e.frameIndex,
        );
        situationHitsBadge.dataset.endFrame = String(
          e.lastHitFrameIndex ?? e.endFrameIndex ?? e.frameIndex + 60,
        );
        situationHitsBadge.textContent = tr.neutralHitsBadge(e.situationHits);
        chipsWrap.appendChild(situationHitsBadge);
      }

      if (e.convertedToKill) {
        const koBadge = document.createElement("span");
        koBadge.className = "neutral-badge-ko";
        koBadge.dataset.chip = "ko";
        koBadge.dataset.startFrame = String(
          e.killFrameIndex ?? e.endFrameIndex ?? e.frameIndex,
        );
        koBadge.dataset.endFrame = String(
          (e.killFrameIndex ?? e.endFrameIndex ?? e.frameIndex) + 60,
        );
        koBadge.textContent = tr.neutralConversionKO;
        chipsWrap.appendChild(koBadge);
      } else if (e.outcome === "reversal") {
        const reversalBadge = document.createElement("span");
        reversalBadge.className = "neutral-badge-reversal-outcome";
        reversalBadge.dataset.chip = "reversal";
        const endFrame = e.endFrameIndex ?? e.frameIndex + 30;
        reversalBadge.dataset.startFrame = String(
          Math.max(e.frameIndex, endFrame - 30),
        );
        reversalBadge.dataset.endFrame = String(endFrame);
        reversalBadge.textContent = tr.neutralConversionReversal;
        chipsWrap.appendChild(reversalBadge);
      } else {
        const resetBadge = document.createElement("span");
        resetBadge.className = "neutral-badge-reset";
        resetBadge.dataset.chip = "reset";
        const endFrame = e.endFrameIndex ?? e.frameIndex + 60;
        resetBadge.dataset.startFrame = String(
          Math.max(e.frameIndex, endFrame - 60),
        );
        resetBadge.dataset.endFrame = String(endFrame);
        resetBadge.textContent = tr.neutralConversionReset;
        chipsWrap.appendChild(resetBadge);
      }

      topLine.appendChild(chipsWrap);

      if (!suppressAddNoteButton && this.neutralShowComments) {
        const addNoteBtn = document.createElement("button");
        addNoteBtn.type = "button";
        addNoteBtn.className = "add-note-btn";
        addNoteBtn.title = tr.addNoteRowTitle;
        addNoteBtn.textContent = "💬";
        addNoteBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this.pendingAnchoredNoteFrameIndex = e.frameIndex;
          this.renderNeutralHitsPanel(replay);
        });
        topLine.appendChild(addNoteBtn);
      }

      row.appendChild(topLine);

      // Cumulative damage across the whole interaction, shown as its own line below the chips
      // rather than a highlighted chip -- per the user (2026-09-11): a KO's result IS "KO," the
      // damage total doesn't matter alongside it; otherwise show it, but plainly ("Result: 65%"),
      // not competing visually with the chip row. Skipped for a reversal, same reasoning as
      // before: totalDamageDealt is the ORIGINAL attacker's damage, not a meaningful summary once
      // who's attacking has flipped mid-exchange.
      if (
        !e.convertedToKill &&
        e.outcome !== "reversal" &&
        (e.totalDamageDealt ?? 0) > 0
      ) {
        const resultLine = document.createElement("div");
        resultLine.className = "neutral-result-line";
        resultLine.textContent = tr.neutralResultBadge(
          Math.round(e.totalDamageDealt!),
        );
        row.appendChild(resultLine);
      }

      row.addEventListener("click", () => {
        this.dismissQuickAttackOverlay();
        // Seek 1.0 second (60 frames) before the neutral opening happened
        const seekTarget = Math.max(0, e.frameIndex - 60);
        this.playback?.seek(seekTarget);
        this.playback?.play();
      });

      return row;
    };

    if (this.perspectivePort !== null) {
      const winCount = this.neutralHitEvents.filter(
        (e) => e.attackerPort === this.perspectivePort,
      ).length;
      const lossCount = this.neutralHitEvents.filter(
        (e) => e.victimPort === this.perspectivePort,
      ).length;
      const commentsCount = this.matchNotes.length;

      const filterContainer = document.createElement("div");
      filterContainer.className = "neutral-filters";

      const makeToggle = (
        active: boolean,
        colorClass: string,
        label: string,
        onToggle: () => void,
      ): HTMLButtonElement => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `neutral-filter-btn ${colorClass}${active ? " active" : ""}`;
        btn.textContent = label;
        btn.setAttribute("aria-pressed", String(active));
        btn.addEventListener("click", () => {
          onToggle();
          this.renderNeutralHitsPanel(replay);
        });
        return btn;
      };

      filterContainer.appendChild(
        makeToggle(
          this.neutralShowWin,
          "filter-win",
          tr.neutralFilterWin(winCount),
          () => {
            this.neutralShowWin = !this.neutralShowWin;
          },
        ),
      );
      filterContainer.appendChild(
        makeToggle(
          this.neutralShowLoss,
          "filter-loss",
          tr.neutralFilterLoss(lossCount),
          () => {
            this.neutralShowLoss = !this.neutralShowLoss;
          },
        ),
      );
      filterContainer.appendChild(
        makeToggle(
          this.neutralShowComments,
          "filter-comments",
          tr.neutralFilterComments(commentsCount),
          () => {
            this.neutralShowComments = !this.neutralShowComments;
          },
        ),
      );
      this.neutralHitsList.appendChild(filterContainer);
    }

    let eventsToRender = this.neutralHitEvents;
    if (this.perspectivePort !== null) {
      eventsToRender = this.neutralHitEvents.filter((e) => {
        const isWin = e.attackerPort === this.perspectivePort;
        const isLoss = e.victimPort === this.perspectivePort;
        if (isWin && !this.neutralShowWin) return false;
        if (isLoss && !this.neutralShowLoss) return false;
        return true;
      });
    }

    // Move breakdown filter bar: lets the player isolate every opening landed by
    // a single move (e.g. "Bair ×4") to review one habit/threat at a time.
    const moveCounts = new Map<
      NeutralMoveId,
      { count: number; labels: Set<string> }
    >();
    for (const e of eventsToRender) {
      if (!e.attackerMove) continue;
      const label =
        this.formatNeutralAttackerMove(e, replay) ??
        formatNeutralMove(e.attackerMove);
      const entry = moveCounts.get(e.attackerMove);
      if (entry) {
        entry.count++;
        entry.labels.add(label);
      } else {
        moveCounts.set(e.attackerMove, { count: 1, labels: new Set([label]) });
      }
    }

    if (
      this.neutralMoveFilter !== null &&
      (moveCounts.size < 2 || !moveCounts.has(this.neutralMoveFilter))
    ) {
      this.neutralMoveFilter = null;
    }

    if (moveCounts.size >= 2) {
      const moveBar = document.createElement("div");
      moveBar.className = "neutral-move-filters";

      const makeMoveChip = (
        move: NeutralMoveId | null,
        label: string,
      ): HTMLButtonElement => {
        const btn = document.createElement("button");
        btn.type = "button";
        const active = this.neutralMoveFilter === move;
        btn.className = `neutral-move-chip${active ? " active" : ""}`;
        btn.textContent = label;
        btn.setAttribute("aria-pressed", String(active));
        btn.addEventListener("click", () => {
          this.neutralMoveFilter =
            this.neutralMoveFilter === move ? null : move;
          this.renderNeutralHitsPanel(replay);
        });
        return btn;
      };

      moveBar.appendChild(
        makeMoveChip(null, tr.neutralMoveFilterAll(eventsToRender.length)),
      );
      const sortedMoves = [...moveCounts.entries()].sort(
        (a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]),
      );
      for (const [move, info] of sortedMoves) {
        const chipLabel =
          info.labels.size === 1
            ? [...info.labels][0]!
            : formatNeutralMove(move);
        moveBar.appendChild(makeMoveChip(move, `${chipLabel} ×${info.count}`));
      }
      this.neutralHitsList.appendChild(moveBar);
    }

    if (this.neutralMoveFilter !== null) {
      const targetMove = this.neutralMoveFilter;
      eventsToRender = eventsToRender.filter(
        (e) => e.attackerMove === targetMove,
      );
    }

    type NeutralRenderItem =
      | { frameIndex: number; kind: "event"; event: NeutralHitEvent }
      | { frameIndex: number; kind: "note"; note: MatchNote }
      | { frameIndex: number; kind: "new-note" };

    // An anchored note stays visible whenever Comments is on, even if its own row got filtered
    // out by the Win/Loss toggles - the note is the user's own bookmark on that interaction, not
    // a property of whichever side "won" it, so hiding e.g. Losses shouldn't hide notes taken on
    // a loss. Its row still renders normally (with the note inline above it) when NOT filtered
    // out; only when the row itself is hidden does the note fall back to a standalone entry here.
    const eventsToRenderFrameIndexes = new Set(
      eventsToRender.map((e) => e.frameIndex),
    );
    const orphanedAnchoredNotes = [...anchoredNoteByFrame.entries()]
      .filter(([frameIndex]) => !eventsToRenderFrameIndexes.has(frameIndex))
      .map(([, note]) => note);

    const items: NeutralRenderItem[] = [
      ...eventsToRender.map((event): NeutralRenderItem => ({
        frameIndex: event.frameIndex,
        kind: "event",
        event,
      })),
      ...freeformNotes.map((note): NeutralRenderItem => ({
        frameIndex: note.frameIndex,
        kind: "note",
        note,
      })),
      ...orphanedAnchoredNotes.map((note): NeutralRenderItem => ({
        frameIndex: note.frameIndex,
        kind: "note",
        note,
      })),
    ];
    if (this.pendingFreeformNoteFrameIndex !== null) {
      items.push({
        frameIndex: this.pendingFreeformNoteFrameIndex,
        kind: "new-note",
      });
    }
    items.sort((a, b) => a.frameIndex - b.frameIndex);

    if (items.length === 0) {
      const empty = document.createElement("div");
      empty.className = "situation-empty";
      empty.textContent = supportsNeutralAnalysis(replay.matchSettings?.stageId)
        ? tr.noNeutralHits
        : tr.neutralAnalysisDreamLandOnly;
      this.neutralHitsList.appendChild(empty);
      return;
    }

    for (const item of items) {
      if (item.kind === "event") {
        const e = item.event;
        const anchored = anchoredNoteByFrame.get(e.frameIndex) ?? null;
        const pendingHere = this.pendingAnchoredNoteFrameIndex === e.frameIndex;
        if (anchored) {
          this.neutralHitsList.appendChild(
            this.createNoteBlock(anchored, replay),
          );
        } else if (pendingHere && this.neutralShowComments) {
          const composer = this.createNoteComposer(
            "",
            (text) => {
              if (this.currentReplayId) {
                this.matchNotes = upsertAnchoredNote(
                  this.currentReplayId,
                  e.frameIndex,
                  text,
                );
              }
              this.pendingAnchoredNoteFrameIndex = null;
              this.renderNeutralHitsPanel(replay);
            },
            () => {
              this.pendingAnchoredNoteFrameIndex = null;
              this.renderNeutralHitsPanel(replay);
            },
          );
          this.neutralHitsList.appendChild(composer);
        }

        const row = createRow(e, Boolean(anchored) || pendingHere);
        if (this.perspectivePort !== null) {
          if (e.attackerPort === this.perspectivePort) {
            row.classList.add("neutral-row-opening");
          } else {
            row.classList.add("neutral-row-punish");
          }
        }
        this.neutralHitsList.appendChild(row);
      } else if (item.kind === "note") {
        this.neutralHitsList.appendChild(
          this.createNoteBlock(item.note, replay),
        );
      } else {
        const frameIndex = item.frameIndex;
        const composer = this.createNoteComposer(
          "",
          (text) => {
            if (this.currentReplayId) {
              this.matchNotes = addFreeformNote(
                this.currentReplayId,
                frameIndex,
                text,
              );
            }
            this.pendingFreeformNoteFrameIndex = null;
            this.renderNeutralHitsPanel(replay);
          },
          () => {
            this.pendingFreeformNoteFrameIndex = null;
            this.renderNeutralHitsPanel(replay);
          },
        );
        this.neutralHitsList.appendChild(composer);
      }
    }
  }

  /** A textarea + Save/Cancel (and, when editing an existing note, Delete) used for both a new
   * note and editing an existing one. */
  private createNoteComposer(
    initialText: string,
    onSave: (text: string) => void,
    onCancel: () => void,
    onDelete?: () => void,
  ): HTMLElement {
    const tr = t();
    const wrap = document.createElement("div");
    wrap.className = "note-composer";

    const textarea = document.createElement("textarea");
    textarea.className = "note-composer-input";
    // Also the default, so an update can tell an unsaved draft apart.
    textarea.defaultValue = initialText;
    textarea.placeholder = tr.notePlaceholder;
    textarea.addEventListener("click", (ev) => ev.stopPropagation());
    wrap.appendChild(textarea);

    const actions = document.createElement("div");
    actions.className = "note-composer-actions";

    if (onDelete) {
      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "note-composer-delete";
      deleteBtn.textContent = tr.noteDeleteTitle;
      deleteBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        onDelete();
      });
      actions.appendChild(deleteBtn);
    }

    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "note-composer-save";
    saveBtn.textContent = tr.noteSaveButton;
    saveBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const text = textarea.value.trim();
      if (text) onSave(text);
    });

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "note-composer-cancel";
    cancelBtn.textContent = tr.noteCancelButton;
    cancelBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      onCancel();
    });

    actions.appendChild(saveBtn);
    actions.appendChild(cancelBtn);
    wrap.appendChild(actions);

    setTimeout(() => textarea.focus(), 0);
    return wrap;
  }

  /** A rendered note - clicking it seeks to that frame like any other Neutral Analysis entry; a
   * hover-reveal edit button opens the composer, which itself offers Delete alongside Save. */
  private createNoteBlock(note: MatchNote, replay: Replay): HTMLElement {
    const tr = t();
    const wrap = document.createElement("div");
    wrap.className = "match-note";
    wrap.dataset.frameIndex = String(note.frameIndex);
    wrap.addEventListener("click", () => {
      this.dismissQuickAttackOverlay();
      const minIdx = this.playback?.minIndex ?? 0;
      const seekTarget = Math.max(minIdx, note.frameIndex - 60);
      this.playback?.seek(seekTarget);
      this.playback?.play();
    });

    const renderView = (): void => {
      wrap.innerHTML = "";

      const timeCol = document.createElement("div");
      timeCol.className = "neutral-time-col";
      const timeEl = document.createElement("span");
      timeEl.className = "situation-time";
      timeEl.textContent = formatSignedElapsed(note.frameIndex);
      const frameEl = document.createElement("span");
      frameEl.className = "situation-frame";
      frameEl.textContent = `${note.frameIndex}F`;
      timeCol.appendChild(timeEl);
      timeCol.appendChild(frameEl);
      wrap.appendChild(timeCol);

      const textEl = document.createElement("div");
      textEl.className = "match-note-text";
      textEl.textContent = note.text;
      wrap.appendChild(textEl);

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "match-note-edit";
      editBtn.title = tr.noteEditTitle;
      editBtn.textContent = "✏️";
      editBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        renderEdit();
      });
      wrap.appendChild(editBtn);
    };

    const renderEdit = (): void => {
      wrap.innerHTML = "";
      wrap.appendChild(
        this.createNoteComposer(
          note.text,
          (text) => {
            if (this.currentReplayId) {
              this.matchNotes = updateNoteText(
                this.currentReplayId,
                note.id,
                text,
              );
            }
            this.renderNeutralHitsPanel(replay);
          },
          renderView,
          () => {
            if (this.currentReplayId) {
              this.matchNotes = deleteMatchNote(this.currentReplayId, note.id);
            }
            this.renderNeutralHitsPanel(replay);
          },
        ),
      );
    };

    renderView();
    return wrap;
  }

  private updateNeutralHitsHighlight(currentFrameIndex: number): void {
    const rows = this.neutralHitsList.querySelectorAll<HTMLElement>(
      ".situation-row[data-frame-index], .match-note[data-frame-index]",
    );
    let activeRow: HTMLElement | null = null;
    for (const row of rows) {
      const startFrame = Number(row.dataset.frameIndex);
      const endFrame = Number(
        row.dataset.endFrameIndex ?? String(startFrame + 60),
      );
      const isActive =
        currentFrameIndex >= startFrame && currentFrameIndex <= endFrame;
      row.classList.toggle("active", isActive);
      if (isActive && !activeRow) {
        activeRow = row;
      }

      // Highlight individual chips when their exact phase occurs
      const chips = row.querySelectorAll<HTMLElement>("[data-start-frame]");
      for (const chip of chips) {
        const chipStart = Number(chip.dataset.startFrame);
        const chipEnd = Number(chip.dataset.endFrame);
        const isChipActive =
          currentFrameIndex >= chipStart && currentFrameIndex <= chipEnd;
        chip.classList.toggle("active-chip", isChipActive);
      }
    }

    // Auto-scroll to keep active neutral interaction in view (desktop only)
    if (activeRow && activeRow !== this.lastScrolledNeutralRow) {
      this.lastScrolledNeutralRow = activeRow;
      const isDesktop = window.innerWidth >= 1100;
      if (isDesktop && !this.leftSidebarCollapsed) {
        activeRow.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    } else if (!activeRow) {
      this.lastScrolledNeutralRow = null;
    }
  }

  private renderCombosPanel(replay: Replay): void {
    const tr = t();
    this.combosList.innerHTML = "";

    if (replay.frames.length === 0) {
      this.combosWidget.hidden = true;
      return;
    }

    const allCombos = computeKillCombos(replay);
    const combos =
      this.perspectivePort !== null
        ? allCombos.filter((c) => c.attackerPort === this.perspectivePort)
        : allCombos;

    this.combosWidget.hidden = false;

    if (combos.length === 0) {
      const empty = document.createElement("div");
      empty.className = "situation-empty";
      empty.textContent = tr.noCombos;
      this.combosList.appendChild(empty);
      return;
    }

    const allHits = extractAllHitsWithDI(replay);

    combos.forEach((c) => {
      const row = document.createElement("div");
      row.className = "situation-row";

      const timeEl = document.createElement("span");
      timeEl.className = "situation-time";
      timeEl.textContent = `${formatElapsed(c.startFrameIndex)} (${c.startFrame}F)`;

      const hitsEl = document.createElement("span");
      hitsEl.className = "combo-hits-badge";
      hitsEl.textContent = tr.comboHitsBadge(c.hitCount);

      const dmgEl = document.createElement("span");
      dmgEl.className = "combo-damage";
      dmgEl.textContent = `${Math.round(c.startDamage)}% → ${Math.round(c.endDamage)}%`;

      const koBadgeEl = document.createElement("span");
      koBadgeEl.className = "combo-kill-badge";
      koBadgeEl.textContent = tr.comboKillBadge;

      row.appendChild(timeEl);
      row.appendChild(hitsEl);
      row.appendChild(dmgEl);
      row.appendChild(koBadgeEl);

      // Find hits belonging to this combo to extract victim DI
      const comboHits = allHits.filter(
        (h) =>
          h.victimPort === c.victimPort &&
          h.hitFrameIndex >= c.startFrameIndex &&
          h.hitFrameIndex <= c.endFrameIndex + 20,
      );

      if (comboHits.length > 0) {
        const lastHit = comboHits[comboHits.length - 1];
        if (lastHit) {
          const diBadgeEl = document.createElement("span");
          diBadgeEl.className = "combo-di-badge";
          const dir =
            lastHit.relative !== "neutral"
              ? lastHit.relative
              : lastHit.cardinal;
          if (lastHit.inputUnavailable) {
            diBadgeEl.textContent = tr.diBadgeUnavailable;
            diBadgeEl.title = this.diUnavailableText(lastHit.inputUnavailable);
          } else {
            diBadgeEl.textContent =
              lastHit.inputCount > 0 ? `${lastHit.inputCount}x DI` : `No DI`;
            diBadgeEl.title = `Victim DI on final hit: ${lastHit.inputCount}x (${dir}), ${Math.round(lastHit.displacement.distance)}u displacement`;
          }
          row.appendChild(diBadgeEl);
        }
      }

      row.addEventListener("click", () => {
        this.dismissQuickAttackOverlay();
        this.playback?.seek(c.jumpFrameIndex);
        this.playback?.play();
      });

      this.combosList.appendChild(row);
    });
  }

  /**
   * Granular/secondary stats (see microStats.ts) - not part of the always-visible stat cards,
   * shown here collapsed by default so they're available without cluttering the main panels.
   */
  private renderMicroStatsPanel(replay: Replay): void {
    const tr = t();
    this.microStatsList.innerHTML = "";

    if (replay.frames.length === 0 || this.perspectivePort === null) {
      this.microStatsWidget.hidden = true;
      return;
    }

    this.microStatsWidget.hidden = false;

    const stats = computeMicroStats(replay, this.perspectivePort);
    const rows: [MicroStatId, string][] = [
      ["smash-forward", tr.microStatsForwardSmashLabel],
      ["smash-up", tr.microStatsUpSmashLabel],
      ["smash-down", tr.microStatsDownSmashLabel],
      ["utilt-pikachu", tr.microStatsUpTiltPikachuLabel],
      ["utilt-ness", tr.microStatsUpTiltNessLabel],
      ["utilt-yoshi", tr.microStatsUpTiltYoshiLabel],
      ["utilt-link", tr.microStatsUpTiltLinkLabel],
    ];

    const totalPunished = rows.reduce((sum, [id]) => sum + (stats[id] ?? 0), 0);
    if (totalPunished === 0) {
      const empty = document.createElement("div");
      empty.className = "situation-empty";
      empty.textContent = tr.noMicroStats;
      this.microStatsList.appendChild(empty);
      return;
    }

    for (const [id, label] of rows) {
      const punished = stats[id] ?? 0;
      if (punished === 0) continue;

      const row = document.createElement("div");
      row.className = "situation-row";

      const labelEl = document.createElement("span");
      labelEl.className = "situation-time";
      labelEl.textContent = label;

      const summaryEl = document.createElement("span");
      summaryEl.className = "combo-damage";
      summaryEl.textContent = tr.microStatsRowSummary(punished);

      row.appendChild(labelEl);
      row.appendChild(summaryEl);
      this.microStatsList.appendChild(row);
    }
  }

  /** Disables and clears stale dataset.gameId off the prev/next nav buttons. */
  private clear12CbNavButtons(): void {
    if (this.twelveCbPrevMatchBtn) {
      this.twelveCbPrevMatchBtn.disabled = true;
      delete this.twelveCbPrevMatchBtn.dataset.gameId;
    }
    if (this.twelveCbNextMatchBtn) {
      this.twelveCbNextMatchBtn.disabled = true;
      delete this.twelveCbNextMatchBtn.dataset.gameId;
    }
  }

  /**
   * Session-order prev/next. Independent of the 12-character-battle buttons:
   * during a battle both are shown, one stepping within the battle and one
   * within the whole session.
   */
  private renderSessionNav(): void {
    if (!this.sessionNavWidget) return;
    const tr = t();
    const nav =
      this.currentReplayId && this.identity
        ? sessionNeighbors(
            this.currentReplayId,
            this.sessionSummaries,
            this.identity,
          )
        : null;
    if (!nav) {
      this.sessionNavWidget.hidden = true;
      return;
    }
    this.sessionNavWidget.hidden = false;
    if (this.sessionNavLabel) {
      this.sessionNavLabel.textContent = tr.sessionGameCounter(
        nav.index + 1,
        nav.total,
      );
      this.sessionNavLabel.href = `#/session/${encodeURIComponent(nav.sessionId)}`;
    }
    if (this.sessionPrevGameBtn) {
      this.sessionPrevGameBtn.title = tr.previousGame;
      this.sessionPrevGameBtn.disabled = nav.previousGameId === null;
      if (nav.previousGameId) {
        this.sessionPrevGameBtn.dataset.gameId = nav.previousGameId;
      } else {
        delete this.sessionPrevGameBtn.dataset.gameId;
      }
    }
    if (this.sessionNextGameBtn) {
      this.sessionNextGameBtn.title = tr.nextGame;
      this.sessionNextGameBtn.disabled = nav.nextGameId === null;
      if (nav.nextGameId) {
        this.sessionNextGameBtn.dataset.gameId = nav.nextGameId;
      } else {
        delete this.sessionNextGameBtn.dataset.gameId;
      }
    }
  }

  private render12CbMatchWidget(): void {
    const tr = t();
    const lang = getLanguage();
    this.renderSessionNav();
    if (this.twelveCbWidgetHeaderTitle) {
      this.twelveCbWidgetHeaderTitle.textContent =
        tr.twelveCharacterBattleTitle;
    }
    if (this.twelveCbCollapseBtn) {
      this.twelveCbCollapseBtn.title = tr.situationCollapseTitle(
        tr.twelveCharacterBattleTitle,
      );
    }

    if (!this.currentReplayId || this.sessionSummaries.length === 0) {
      if (this.twelveCbMatchWidget) {
        this.twelveCbMatchWidget.hidden = true;
      }
      this.clear12CbNavButtons();
      return;
    }

    const state = compute12CbMatchState(
      this.currentReplayId,
      this.sessionSummaries,
      this.identity ?? createDefaultIdentity(""),
      this.perspectivePort,
    );

    if (!state) {
      if (this.twelveCbMatchWidget) {
        this.twelveCbMatchWidget.hidden = true;
      }
      this.clear12CbNavButtons();
      return;
    }

    if (this.twelveCbMatchWidget) {
      this.twelveCbMatchWidget.hidden = false;
    }

    if (this.twelveCbPrevMatchBtn) {
      this.twelveCbPrevMatchBtn.disabled = state.previousGameId === null;
      if (state.previousGameId) {
        this.twelveCbPrevMatchBtn.dataset.gameId = state.previousGameId;
      } else {
        delete this.twelveCbPrevMatchBtn.dataset.gameId;
      }
    }
    if (this.twelveCbNextMatchBtn) {
      this.twelveCbNextMatchBtn.disabled = state.nextGameId === null;
      if (state.nextGameId) {
        this.twelveCbNextMatchBtn.dataset.gameId = state.nextGameId;
      } else {
        delete this.twelveCbNextMatchBtn.dataset.gameId;
      }
    }

    if (this.twelveCbPlayersContainerEl) {
      this.twelveCbPlayersContainerEl.innerHTML = state.players
        .map((player) => {
          const slotsHtml = player.characterSlots
            .map((slot) => {
              const charName = lang === "ja" ? slot.nameJa : slot.nameEn;
              const shortName =
                lang === "ja" ? slot.shortNameJa : slot.shortName;
              let statusText: string;
              let stocksPill = "";

              if (slot.status === "active") {
                statusText = `${charName} · ${tr.twelveCbActiveLabel} (${slot.stocksRemaining} ${tr.twelveCbStocksLabel(slot.stocksRemaining ?? 0)})`;
                const stockCount = Math.max(0, slot.stocksRemaining ?? 0);
                stocksPill = `<span class="slot-stocks">${"⭐".repeat(stockCount)}</span>`;
              } else if (slot.status === "available") {
                statusText = `${charName} · ${tr.twelveCbAvailableLabel}`;
              } else {
                statusText = `${charName} · ${tr.twelveCbEliminatedLabel}`;
              }

              return `
                <div class="twelve-cb-char-slot ${slot.status}" title="${escapeHtml(statusText)}">
                  <span class="slot-name">${escapeHtml(shortName)}</span>
                  ${stocksPill}
                </div>
              `;
            })
            .join("");

          return `
            <div class="twelve-cb-player-card ${player.isYou ? "is-you" : ""}">
              <div class="twelve-cb-player-card-header">
                <span class="twelve-cb-player-card-name">
                  ${player.isYou ? "★ " : ""}${escapeHtml(player.name)}
                </span>
                <span class="twelve-cb-player-card-remaining">
                  ${escapeHtml(tr.twelveCbRemainingCount(player.remainingCharacterCount, STANDARD_12CB_ROSTER_SIZE))}
                </span>
              </div>
              <div class="twelve-cb-char-grid">
                ${slotsHtml}
              </div>
            </div>
          `;
        })
        .join("");
    }
  }

  private renderDIPanel(replay: Replay): void {
    const tr = t();
    this.diList.innerHTML = "";

    if (replay.frames.length === 0 || this.diEvents.length === 0) {
      this.diWidget.hidden = true;
      return;
    }

    const filteredHits =
      this.perspectivePort !== null
        ? this.diEvents.filter((h) => h.victimPort === this.perspectivePort)
        : this.diEvents;

    this.diWidget.hidden = false;

    if (filteredHits.length === 0) {
      const empty = document.createElement("div");
      empty.className = "situation-empty";
      empty.textContent = tr.noDIFound;
      this.diList.appendChild(empty);
      return;
    }

    filteredHits.forEach((h, index) => {
      const itemWrap = document.createElement("div");
      itemWrap.className =
        "di-item-wrapper" + (this.selectedDIHitId === h.id ? " selected" : "");
      itemWrap.id = `di-item-${h.id}`;
      itemWrap.dataset.hitId = h.id;

      const row = document.createElement("div");
      row.className = "di-item-row";

      const indexEl = document.createElement("span");
      indexEl.className = "situation-index";
      indexEl.textContent = `#${index + 1}`;

      const timeEl = document.createElement("span");
      timeEl.className = "situation-time";
      timeEl.textContent = `${formatElapsed(h.hitFrameIndex)} (${h.hitFrameNumber}F)`;

      const dmgEl = document.createElement("span");
      dmgEl.className = "combo-damage";
      dmgEl.textContent = `+${Math.round(h.damageDealt)}%`;

      const badgeEl = document.createElement("span");
      const glyph = DI_ARROW_GLYPHS[h.cardinal] ?? "•";
      const dir = h.relative !== "neutral" ? h.relative : h.cardinal;

      if (h.inputUnavailable) {
        badgeEl.className = "di-badge-none";
        badgeEl.textContent = tr.diBadgeUnavailable;
        badgeEl.title = this.diUnavailableText(h.inputUnavailable);
      } else if (h.inputCount >= 2) {
        badgeEl.className = "di-badge-strong";
        badgeEl.textContent = `${glyph} ${h.inputCount}x (${dir})`;
      } else if (h.inputCount === 1) {
        badgeEl.className = "di-badge-standard";
        badgeEl.textContent = `${glyph} 1x (${dir})`;
      } else {
        badgeEl.className = "di-badge-none";
        badgeEl.textContent = `No DI`;
      }

      row.appendChild(indexEl);
      row.appendChild(timeEl);
      row.appendChild(badgeEl);

      const detail = document.createElement("div");
      detail.className = "di-inline-detail";
      detail.hidden = this.selectedDIHitId !== h.id;

      const victimCharId =
        this.currentReplay?.frames[0]?.ports[h.victimPort]?.state
          ?.characterId ?? 0;
      const victimChar = characterName(victimCharId);
      const victimName = `${PORT_LABELS[h.victimPort]} (${victimChar})`;

      let attackerName = "Opponent";
      if (h.attackerPort !== null) {
        const attackerCharId =
          this.currentReplay?.frames[0]?.ports[h.attackerPort]?.state
            ?.characterId ?? 0;
        const attackerChar = characterName(attackerCharId);
        attackerName = `${PORT_LABELS[h.attackerPort]} (${attackerChar})`;
      }

      let cancellationHtml = "";
      if (h.inputs.length >= 2) {
        const activeInps = h.inputs.filter((i) => i.isActivation);
        if (activeInps.length >= 2) {
          const grossDist = activeInps.reduce(
            (sum, i) => sum + Math.hypot(i.stickX * 2.1, i.stickY * 2.1),
            0,
          );
          const netDist = Math.hypot(
            activeInps.reduce((sum, i) => sum + i.stickX * 2.1, 0),
            activeInps.reduce((sum, i) => sum + i.stickY * 2.1, 0),
          );
          if (grossDist > 0 && netDist < grossDist * 0.85) {
            const cancelPct = Math.round((1 - netDist / grossDist) * 100);
            cancellationHtml = `<div class="di-cancel-warning">${tr.diCancellationNotice(Math.round(grossDist), Math.round(netDist), cancelPct)}</div>`;
          }
        }
      }

      const pipsHtml = h.inputs
        .map((inp) => {
          const activeClass = inp.isActivation
            ? h.inputCount >= 2
              ? "active-strong"
              : "active"
            : "";
          const pipGlyph = inp.isActivation ? glyph : "·";
          return `<span class="di-stick-pip ${activeClass}" data-frame="${inp.frameIndex}" title="Hitlag F+${inp.hitlagFrame}: Stick (${inp.stickX}, ${inp.stickY})">${pipGlyph}</span>`;
        })
        .join("");

      detail.innerHTML = `
        <div class="di-live-details">
          <div class="di-live-detail-item">
            <span class="di-live-label">Victim / Attacker</span>
            <span class="di-live-val">${victimName} ← ${attackerName}</span>
          </div>
          <div class="di-live-detail-item">
            <span class="di-live-label">Hitlag Window</span>
            <span class="di-live-val">${h.diWindowFrames} frames</span>
          </div>
          <div class="di-live-detail-item">
            <span class="di-live-label">Displacement</span>
            <span class="di-live-val">${Math.round(h.displacement.distance)}u shift (${h.cardinal})</span>
          </div>
          <div class="di-live-detail-item">
            <span class="di-live-label">Efficiency</span>
            <span class="di-live-val">${h.efficiency}%</span>
          </div>
        </div>
        ${cancellationHtml}
        ${
          h.inputUnavailable
            ? `<div class="di-cancel-warning">${escapeHtml(this.diUnavailableText(h.inputUnavailable))}</div>`
            : ""
        }
        ${
          h.inputs.length > 0
            ? `
          <div style="display: flex; flex-direction: column; gap: 2px; margin-top: 2px;">
            <span class="di-live-label">Hitlag Stick Timeline (${h.inputs.length}F):</span>
            <div class="di-stick-strip">${pipsHtml}</div>
          </div>
        `
            : ""
        }
      `;

      const pipEls = detail.querySelectorAll<HTMLElement>(".di-stick-pip");
      pipEls.forEach((pipEl) => {
        const frameIdx = Number(pipEl.dataset.frame);
        pipEl.addEventListener("click", (e) => {
          e.stopPropagation();
          this.dismissQuickAttackOverlay();
          this.playback?.seek(frameIdx);
          this.playback?.pause();
        });
      });

      row.addEventListener("click", () => {
        this.dismissQuickAttackOverlay();
        if (this.selectedDIHitId === h.id && !detail.hidden) {
          this.selectedDIHitId = null;
          itemWrap.classList.remove("selected");
          detail.hidden = true;
        } else {
          this.selectedDIHitId = h.id;
          const allWrappers =
            this.diList.querySelectorAll<HTMLElement>(".di-item-wrapper");
          allWrappers.forEach((w) => {
            const isMatch = w.dataset.hitId === h.id;
            w.classList.toggle("selected", isMatch);
            const d = w.querySelector<HTMLElement>(".di-inline-detail");
            if (d) d.hidden = !isMatch;
          });
          this.playback?.seek(h.hitFrameIndex);
          this.playback?.play();
        }
      });

      itemWrap.appendChild(row);
      itemWrap.appendChild(detail);
      this.diList.appendChild(itemWrap);
    });

    this.updateDILiveMonitor(this.playback?.currentIndex ?? 0);
  }

  private updateDILiveMonitor(frameIndex: number): void {
    if (!this.currentReplay || this.diEvents.length === 0) return;

    const filteredHits =
      this.perspectivePort !== null
        ? this.diEvents.filter((h) => h.victimPort === this.perspectivePort)
        : this.diEvents;

    // Leave the DI box active and expanded for 3 seconds (180 frames at 60 FPS) after the hit occurs
    const POST_HIT_EXPAND_FRAMES = 180;
    const activeHitsInRange = filteredHits.filter(
      (h) =>
        frameIndex >= h.hitFrameIndex &&
        frameIndex <= h.endHitlagFrameIndex + POST_HIT_EXPAND_FRAMES,
    );
    const activeHit =
      activeHitsInRange.length > 0
        ? activeHitsInRange[activeHitsInRange.length - 1]
        : undefined;

    const allWrappers =
      this.diList.querySelectorAll<HTMLElement>(".di-item-wrapper");

    allWrappers.forEach((wrap) => {
      const hitId = wrap.dataset.hitId;
      const isSelected = this.selectedDIHitId === hitId;
      const isActiveHit = Boolean(activeHit && activeHit.id === hitId);
      const detail = wrap.querySelector<HTMLElement>(".di-inline-detail");

      wrap.classList.toggle("active-playing", isActiveHit);
      if (detail) {
        detail.hidden = !isSelected && !isActiveHit;
      }

      if (isActiveHit && detail) {
        const pips = detail.querySelectorAll<HTMLElement>(".di-stick-pip");
        pips.forEach((pip) => {
          const pipFrame = Number(pip.dataset.frame);
          if (pipFrame === frameIndex) {
            pip.style.borderColor = "#ffffff";
            pip.style.outline = "1px solid #ffffff";
          } else {
            pip.style.borderColor = "";
            pip.style.outline = "";
          }
        });
      }
    });
  }

  private renderCharacterMetaPanel(replay: Replay): void {
    const tr = t();
    if (this.perspectivePort === null) {
      this.characterMetaWidget.hidden = true;
      return;
    }

    const charId = replay.matchSettings?.characterId[this.perspectivePort];
    if (charId === undefined) {
      this.characterMetaWidget.hidden = true;
      return;
    }

    const iconicColor = getCharacterIconicColor(charId);
    this.characterMetaWidget.style.setProperty(
      "--char-iconic-color",
      iconicColor,
    );

    if (isJigglypuffCharacter(charId)) {
      this.characterMetaWidget.hidden = false;
      this.characterMetaHeaderTitle.textContent = tr.characterMetaTitle(
        characterName(charId),
      );
      this.characterMetaPanel.innerHTML = "";

      const puffEvents = this.matchEvents.filter(
        (ev): ev is JigglypuffFThrowEvent =>
          ev.kind === "fthrow-entered" ||
          ev.kind === "fthrow-success" ||
          ev.kind === "fthrow-failure",
      );
      const stats = computeJigglypuffFThrowStats(
        puffEvents,
        this.perspectivePort,
      );

      const row = document.createElement("div");
      row.className = "stat-row";

      const lbl = document.createElement("div");
      lbl.className = "stat-row-label";
      lbl.textContent = tr.fthrowFollowup;

      const val = document.createElement("div");
      val.className = "stat-row-value";

      const pctSpan = document.createElement("span");
      pctSpan.className = `stat-pct ${stats.totalThrows > 0 ? "pct-success" : ""}`;
      pctSpan.textContent =
        stats.followupRate !== null
          ? `${Math.round(stats.followupRate)}%`
          : "—";
      val.appendChild(pctSpan);

      if (stats.totalThrows > 0) {
        val.append(
          `  ${tr.fthrowFollowupSummary(stats.followupSuccesses, stats.totalThrows, stats.noFollowups)}`,
        );
      } else {
        val.append(`  ${tr.noFthrows}`);
      }

      row.appendChild(lbl);
      row.appendChild(val);
      this.characterMetaPanel.appendChild(row);

      const puffSituations = getJigglypuffFThrowSituations(
        puffEvents,
        this.perspectivePort,
      );

      if (puffSituations.length > 0) {
        const listEl = document.createElement("div");
        listEl.className = "situation-list";

        puffSituations.forEach((sit, idx) => {
          const itemRow = document.createElement("div");
          itemRow.className = "situation-row";

          const indexEl = document.createElement("span");
          indexEl.className = "situation-index";
          indexEl.textContent = `#${idx + 1}`;

          const timeEl = document.createElement("span");
          timeEl.className = "situation-time";
          timeEl.textContent = `${formatElapsed(sit.enteredFrameIndex)} (${sit.enteredFrame}F)`;

          const badgeEl = document.createElement("span");
          if (sit.outcome === "success") {
            badgeEl.className = "situation-badge success";
            badgeEl.textContent = tr.fthrowSuccessBadge;
          } else if (sit.outcome === "failure") {
            badgeEl.className = "situation-badge failure";
            badgeEl.textContent = tr.fthrowFailureBadge;
          } else {
            badgeEl.className = "situation-badge open";
            badgeEl.textContent = tr.situationOpenBadge;
          }

          itemRow.appendChild(indexEl);
          itemRow.appendChild(timeEl);
          itemRow.appendChild(badgeEl);

          itemRow.addEventListener("click", () => {
            this.dismissQuickAttackOverlay();
            const targetFrameIndex = Math.max(0, sit.enteredFrameIndex - 60);
            this.playback?.seek(targetFrameIndex);
            this.playback?.play();
          });

          listEl.appendChild(itemRow);
        });

        this.characterMetaPanel.appendChild(listEl);
      }
      return;
    }

    if (isNessCharacter(charId) || isYoshiCharacter(charId)) {
      this.characterMetaWidget.hidden = false;
      this.characterMetaHeaderTitle.textContent = tr.characterMetaTitle(
        characterName(charId),
      );
      this.characterMetaPanel.innerHTML = "";

      const shieldEvents = this.matchEvents.filter(
        (ev): ev is ShieldPressureEvent =>
          ev.kind === "shield-pressure-entered" ||
          ev.kind === "shield-break" ||
          ev.kind === "shield-grab" ||
          ev.kind === "shield-escape",
      );
      const stats = computeShieldPressureStats(
        shieldEvents,
        this.perspectivePort,
      );

      const row = document.createElement("div");
      row.className = "stat-row";

      const lbl = document.createElement("div");
      lbl.className = "stat-row-label";
      lbl.textContent = tr.shieldPressureTwoHits;

      const val = document.createElement("div");
      val.className = "stat-row-value";

      const pctSpan = document.createElement("span");
      pctSpan.className = `stat-pct ${stats.totalPressures > 0 ? "pct-success" : ""}`;
      pctSpan.textContent =
        stats.conversionRate !== null
          ? `${Math.round(stats.conversionRate)}%`
          : "—";
      val.appendChild(pctSpan);

      if (stats.totalPressures > 0) {
        val.append(
          `  ${tr.shieldPressureBreakdown(
            stats.shieldBreaks,
            stats.grabs,
            stats.neither,
            stats.totalPressures,
          )}`,
        );
      } else {
        val.append(`  ${tr.noShieldPressures}`);
      }

      row.appendChild(lbl);
      row.appendChild(val);
      this.characterMetaPanel.appendChild(row);

      const shieldSituations = getShieldPressureSituations(
        shieldEvents,
        this.perspectivePort,
      );

      if (shieldSituations.length > 0) {
        const listEl = document.createElement("div");
        listEl.className = "situation-list";

        shieldSituations.forEach((sit, idx) => {
          const itemRow = document.createElement("div");
          itemRow.className = "situation-row";

          const indexEl = document.createElement("span");
          indexEl.className = "situation-index";
          indexEl.textContent = `#${idx + 1}`;

          const timeEl = document.createElement("span");
          timeEl.className = "situation-time";
          timeEl.textContent = `${formatElapsed(sit.enteredFrameIndex)} (${sit.enteredFrame}F)`;

          const hitsEl = document.createElement("span");
          hitsEl.className = "situation-bracket bracket-under100";
          hitsEl.textContent = tr.hitsUnit(sit.hitsOnShield);

          const badgeEl = document.createElement("span");
          if (sit.outcome === "shield-break") {
            badgeEl.className = "situation-badge success";
            badgeEl.textContent = tr.shieldBreakBadge;
          } else if (sit.outcome === "shield-grab") {
            badgeEl.className = "situation-badge success";
            badgeEl.textContent = tr.shieldGrabBadge;
          } else if (sit.outcome === "shield-escape") {
            badgeEl.className = "situation-badge failure";
            badgeEl.textContent = tr.shieldEscapeBadge;
          } else {
            badgeEl.className = "situation-badge open";
            badgeEl.textContent = tr.situationOpenBadge;
          }

          itemRow.appendChild(indexEl);
          itemRow.appendChild(timeEl);
          itemRow.appendChild(hitsEl);
          itemRow.appendChild(badgeEl);

          itemRow.addEventListener("click", () => {
            this.dismissQuickAttackOverlay();
            const targetFrameIndex = Math.max(0, sit.enteredFrameIndex - 60);
            this.playback?.seek(targetFrameIndex);
            this.playback?.play();
          });

          listEl.appendChild(itemRow);
        });

        this.characterMetaPanel.appendChild(listEl);
      }
      return;
    }

    if (isPikachuCharacter(charId)) {
      this.characterMetaWidget.hidden = false;
      this.characterMetaHeaderTitle.textContent = tr.characterMetaTitle(
        characterName(charId),
      );
      this.characterMetaPanel.innerHTML = "";

      const pikaPaths = extractAllQuickAttackPaths(
        replay,
        this.perspectivePort,
        true,
      );

      const isOverlayActive = this.stageRenderer.isQuickAttackOverlayActive();
      if (this.qaOverlayExitBtn) {
        this.qaOverlayExitBtn.hidden = !isOverlayActive;
      }

      const toggleBtn = document.createElement("button");
      toggleBtn.className = `qa-overlay-btn ${isOverlayActive ? "active" : ""}`;
      toggleBtn.textContent = isOverlayActive
        ? tr.hideQuickAttackOverlayBtn
        : tr.overlayQuickAttackBtn;

      toggleBtn.addEventListener("click", () => {
        if (this.stageRenderer.isQuickAttackOverlayActive()) {
          this.dismissQuickAttackOverlay();
        } else {
          this.playback?.pause();
          this.stageRenderer.setQuickAttackOverlay(pikaPaths);
          this.stageRenderer.setHoveredQuickAttackIndex(null);
          if (this.qaOverlayExitBtn) {
            this.qaOverlayExitBtn.hidden = false;
          }
          this.renderCharacterMetaPanel(replay);
          if (this.lastFrame !== undefined) {
            const currIdx = this.playback?.currentIndex ?? 0;
            this.renderFrame(this.lastFrame, currIdx);
          }
        }
      });

      this.characterMetaPanel.appendChild(toggleBtn);

      if (isOverlayActive && pikaPaths.length > 0) {
        const listEl = document.createElement("div");
        listEl.className = "situation-list qa-overlay-list";

        pikaPaths.forEach((path) => {
          const itemRow = document.createElement("div");
          itemRow.className = "situation-row";

          const indexEl = document.createElement("span");
          indexEl.className = "situation-index";
          indexEl.textContent = `#${path.index}`;

          const timeEl = document.createElement("span");
          timeEl.className = "situation-time";
          timeEl.textContent = `${formatElapsed(path.startFrameIndex)} (${path.startFrame}F)`;

          const zipsEl = document.createElement("span");
          zipsEl.className = "situation-bracket bracket-under100";
          zipsEl.textContent = `${path.zipCount} ${path.zipCount === 1 ? "zip" : "zips"}`;

          itemRow.appendChild(indexEl);
          itemRow.appendChild(timeEl);
          itemRow.appendChild(zipsEl);

          itemRow.addEventListener("mouseenter", () => {
            this.stageRenderer.setHoveredQuickAttackIndex(path.index);
            if (this.lastFrame !== undefined) {
              const currIdx = this.playback?.currentIndex ?? 0;
              this.renderFrame(this.lastFrame, currIdx);
            }
          });

          itemRow.addEventListener("mouseleave", () => {
            this.stageRenderer.setHoveredQuickAttackIndex(null);
            if (this.lastFrame !== undefined) {
              const currIdx = this.playback?.currentIndex ?? 0;
              this.renderFrame(this.lastFrame, currIdx);
            }
          });

          itemRow.addEventListener("click", () => {
            this.dismissQuickAttackOverlay();
            const targetFrameIndex = Math.max(0, path.startFrameIndex - 60);
            this.playback?.seek(targetFrameIndex);
            this.playback?.play();
          });

          listEl.appendChild(itemRow);
        });

        this.characterMetaPanel.appendChild(listEl);
      }
      return;
    }

    this.characterMetaWidget.hidden = true;
  }

  private updatePlaybackStatusBadge(index: number, isPlaying: boolean): void {
    const badge = this.playbackStatusBadge;
    const replay = this.currentReplay;
    if (!badge || !replay) return;

    const tr = t();
    if (index < 0) {
      const displayFrame = getDisplayFrameNumber(replay, index);
      badge.textContent = tr.countdownBadge(formatSignedElapsed(displayFrame));
      badge.className = "status-countdown";
      badge.hidden = false;
      return;
    }

    const activePause = getActivePauseForDisplay(
      this.pauseMarkers,
      index,
      isPlaying,
    );
    if (activePause) {
      const who = formatPausingPlayer(replay, activePause.pausingPort);
      badge.textContent = tr.pauseBadge(
        who,
        activePause.durationSeconds.toFixed(2),
        activePause.durationFrames,
      );
      badge.className = "status-pause";
      badge.hidden = false;
      return;
    }

    if (!badge.hidden) badge.hidden = true;
  }

  private onFrameChange(
    index: number,
    isPlaying: boolean,
    reason: FrameChangeReason,
  ): void {
    const previousFrame = this.lastFrame;
    const frame = this.currentReplay
      ? getPlaybackFrame(this.currentReplay, index)
      : undefined;
    this.renderFrame(frame, index);
    this.portHud.update(
      frame,
      reason === "tick",
      index,
      this.stageRenderer.visibleGaps,
    );
    if (reason === "tick") {
      this.playSfxForFrameChange(previousFrame, frame, index);
      this.checkPlaylistClipBoundary(index);
    }
    this.scrubberBar.setValue(index);
    if (this.playPauseBtn.getAttribute("aria-pressed") !== String(isPlaying)) {
      this.playPauseBtn.setAttribute("aria-label", "Play / pause");
      this.playPauseBtn.setAttribute("aria-pressed", String(isPlaying));
      this.playPauseBtn.textContent = isPlaying ? "⏸" : "▶";
    }

    this.frameLabel.textContent = this.currentReplay
      ? formatPlaybackFrameLabel(this.currentReplay, index)
      : "Frame 0 / 0 (0:00.00)";
    this.updatePlaybackStatusBadge(index, isPlaying);
    this.updateEventLogHighlight(index);
    if (!this.rightSidebarCollapsed) this.updateDILiveMonitor(index);
    if (!this.neutralSidebar?.hidden) this.updateNeutralHitsHighlight(index);
    if (reason !== "fast-forward") {
      this.youtubeSync.onReplayFrameChange(index, isPlaying, reason);
    }
    if (reason === "tick" && isPlaying) this.onReviewTick?.(index);
  }

  /**
   * Toblo sound effects (see sfx.ts) triggered by state changes between
   * consecutive frames. Only called for reason === "tick" (natural
   * one-frame playback advance) - deliberately skipped on scrub/seek/step
   * ("jump" per FrameChangeReason's own naming, unrelated to the character
   * move) so rewinding/scrubbing through a jump doesn't replay its sound.
   */
  private playSfxForFrameChange(
    previousFrame: Frame | undefined,
    frame: Frame | undefined,
    index: number,
  ): void {
    if (!previousFrame || !frame || index < 0) return;

    // A linked YouTube video with its own audio playing (any mode besides
    // "canvas-muted") would double up with these sound effects - skip all
    // of them entirely rather than fight for the user's ears.
    if (this.isYouTubeVideoActive()) return;

    // Tied to playback actually reaching frame 1, not to loadMatch() - the
    // latter fires the instant a match is opened, before the user has even
    // pressed play, which felt like a jump-scare rather than a countdown.
    if (index === 1) {
      playMatchStartSfx();
    }

    for (const key of Object.keys(frame.ports)) {
      const port = Number(key) as PortIndex;
      const prevPost = previousFrame.ports[port]?.state;
      const post = frame.ports[port]?.state;
      if (!prevPost || !post) continue;

      // jumpsRemaining decreasing is unambiguously "this port just jumped"
      // (grounded or aerial). Every format version this viewer parses (v5+)
      // records real jumpsRemaining values.
      if (post.jumpsRemaining < prevPost.jumpsRemaining) {
        playJumpSfx();
      }

      // Same "damagePercent increased" signal extractAllHitsWithDI() (see
      // di.ts) uses to detect a hit landing - only changes once per real
      // hit, not every frame of hitlag, so no extra de-duplication needed.
      if (post.damagePercent > prevPost.damagePercent) {
        playAttackSfx();
      }

      // CapturePulled is specifically the victim's "just got grabbed"
      // state (isGrabState() in rmgr-ts covers Grab/GrabPull/GrabWait
      // instead - that's the grabber's own side).
      if (
        post.actionStateId === ActionStateId.CapturePulled &&
        prevPost.actionStateId !== ActionStateId.CapturePulled
      ) {
        playGrabSfx();
      }

      if (
        post.actionStateId === ActionStateId.Taunt &&
        prevPost.actionStateId !== ActionStateId.Taunt
      ) {
        playTauntSfx();
      }

      if (post.stocksRemaining < prevPost.stocksRemaining) {
        playStockTakenSfx();
      }
    }
  }

  public resizeStageCanvas(): void {
    let width: number;
    let height: number;
    if (
      this.currentVideoViewMode === "video-pip" &&
      this.pipPrimary === "video"
    ) {
      width = 280;
      height = 158;
    } else {
      const rect = this.stageWrap.getBoundingClientRect();
      width = Math.max(200, Math.floor(rect.width));
      height = Math.max(150, Math.floor(rect.height));
    }
    this.stageRenderer.resize(width, height);
    this.scrubberBar.resize();
    if (this.currentReplay) {
      this.camera.resize(
        width,
        height,
        this.pipPrimary === "video" && this.currentVideoViewMode === "video-pip"
          ? {}
          : this.portHud.cameraInsets(width, height),
      );
      this.onFrameChange(
        this.playback?.currentIndex ?? 0,
        this.playback?.isPlaying ?? false,
        "jump",
      );
    }
  }

  public get transport() {
    return this.playback;
  }
  public get activeReplay() {
    return this.currentReplay;
  }
  public get viewingPort() {
    return this.perspectivePort;
  }
  public get activeGameId() {
    return this.currentReplayId;
  }
  public onReviewTick?: (index: number) => void;
  public onPlaylistChange?: () => void;
  public toggleInspector() {
    this.setRightSidebarCollapsed(!this.rightSidebarCollapsed);
  }
  public toggleNeutral() {
    this.setLeftSidebarCollapsed(!this.leftSidebarCollapsed);
  }

  public loadMatch(
    loaded: LoadedReplay,
    initialPerspectivePort: PortIndex | null = null,
    matchupBaseline: DerivedRates | null = null,
  ): void {
    this.playback?.pause();
    this.currentLoaded = loaded;
    this.matchupBaseline = matchupBaseline;
    const { replay } = loaded;
    this.currentReplay = replay;
    this.pauseMarkers = extractPauseMarkers(replay);
    const playbackBounds = getPlaybackTimelineBounds(replay);
    this.totalPlaybackFrames = playbackBounds.totalCount;
    this.diEvents = extractAllHitsWithDI(replay);
    const edgeEvents = computeEdgeGuardEvents(replay);
    const ledgeEvents = computeLedgeTrapEvents(replay);
    const angelEvents = computeAngelInvincibilityEvents(replay);
    const neutralEvents = computeNeutralHitEvents(replay);
    this.neutralHitEvents = neutralEvents;
    this.neutralMoveFilter = null;
    this.matchNotes = loadMatchNotes(this.currentReplayId ?? "");
    this.pendingAnchoredNoteFrameIndex = null;
    this.pendingFreeformNoteFrameIndex = null;
    const puffEvents = computeJigglypuffFThrowEvents(replay);
    const shieldEvents = computeShieldPressureEvents(replay);
    // Superseded by classifiedSituationEvents (missed-ledge-hog / possible-accidental-save) and
    // the Recovery/Edge Guard situation panels -- the old "Recovery: reaches stage" / "Jumped:
    // reaches stage" debug log lines are no longer emitted. computeRecoveryVerdictSpans itself is
    // still very much in use (classifiedSituations.ts is built directly on it), only this
    // throwaway-by-design text log on top of it is retired. Per the user (2026-09-11): "the debug
    // logging for the heuristic can probably be removed now."
    const classifiedSituationEvents = computeClassifiedSituationEvents(replay);
    this.matchEvents = [
      ...edgeEvents,
      ...ledgeEvents,
      ...angelEvents,
      ...neutralEvents,
      ...puffEvents,
      ...shieldEvents,
      ...classifiedSituationEvents,
    ].sort((a, b) =>
      a.frameIndex === b.frameIndex
        ? a.kind === "neutral-hit"
          ? -1
          : 1
        : a.frameIndex - b.frameIndex,
    );

    const seated = getSeatedPorts(replay);
    if (
      initialPerspectivePort !== null &&
      seated.includes(initialPerspectivePort)
    ) {
      this.perspectivePort = initialPerspectivePort;
    } else if (
      this.perspectivePort === null ||
      !seated.includes(this.perspectivePort)
    ) {
      this.perspectivePort = seated[0] ?? null;
    }

    this.portHud.load(replay, seated, this.perspectivePort);
    const rect = this.stageWrap.getBoundingClientRect();
    const width = Math.max(200, Math.floor(rect.width));
    const height = Math.max(150, Math.floor(rect.height));
    this.stageRenderer.resize(width, height);
    this.stageRenderer.setQuickAttackOverlay(null);
    this.stageRenderer.setHoveredQuickAttackIndex(null);
    if (this.qaOverlayExitBtn) {
      this.qaOverlayExitBtn.hidden = true;
    }
    this.camera = new Camera(
      width,
      height,
      this.pipPrimary === "video" && this.currentVideoViewMode === "video-pip"
        ? {}
        : this.portHud.cameraInsets(width, height),
    );
    this.originalCamera = new OriginalCameraSimulator(replay);
    this.updateCameraLockUI();

    this.buildPlayerPanels(replay);
    this.renderStatsPanel(replay);
    this.renderNeutralHeatmapPanel(replay);
    this.renderMatchTimelinePanel(replay);
    this.renderDIPanel(replay);
    this.renderCharacterMetaPanel(replay);
    this.render12CbMatchWidget();
    this.renderLogFilterWidget();
    this.renderReplayInfo(loaded);
    this.buildEventLog();
    if (this.loadStatus) this.loadStatus.textContent = "";

    this.scrubberBar.setRange(playbackBounds.maxIndex, playbackBounds.minIndex);
    this.scrubberBar.setValue(playbackBounds.initialIndex);
    this.scrubberBar.resize();

    this.playback = new PlaybackController(
      playbackBounds.totalCount,
      (idx, isPlaying, reason) => this.onFrameChange(idx, isPlaying, reason),
      playbackBounds.minIndex,
      playbackBounds.initialIndex,
    );
    this.playback.setPlaybackSpeed(this.currentPlaybackSpeed);

    const replayId = this.getReplayIdentifier(replay, loaded);
    this.youtubeSync.setReplay(replayId);

    this.onFrameChange(playbackBounds.initialIndex, false, "jump");
  }

  public openSpeedMenu(): void {
    this.speedDropdown.hidden = false;
    this.speedToggleBtn.setAttribute("aria-expanded", "true");
  }

  public closeSpeedMenu(): void {
    this.speedDropdown.hidden = true;
    this.speedToggleBtn.setAttribute("aria-expanded", "false");
  }

  public toggleSpeedMenu(): void {
    if (this.speedDropdown.hidden) {
      this.openSpeedMenu();
    } else {
      this.closeSpeedMenu();
    }
  }

  public setPlaybackSpeed(speed: number): void {
    this.currentPlaybackSpeed = speed;
    this.playback?.setPlaybackSpeed(speed);
    this.youtubeSync.onPlaybackSpeedChange(speed);
    this.speedToggleBtn.textContent = `${speed}x`;
    this.speedToggleBtn.classList.toggle("has-modified-speed", speed !== 1);
    this.speedOptionButtons.forEach((btn) => {
      const btnSpeed = parseFloat(btn.dataset.speed || "1");
      btn.classList.toggle("active", btnSpeed === speed);
    });
  }

  private renderReplayInfo(loaded: LoadedReplay | null): void {
    if (!loaded) {
      this.replayInfoWidget.hidden = true;
      this.cameraWidget.hidden = true;
      return;
    }
    this.replayInfoWidget.hidden = false;
    this.cameraWidget.hidden = false;
    this.replayInfoFileName.textContent = loaded.sourceName;
    this.replayInfoFileName.title = loaded.sourceName;

    const d = loaded.recordedAt;
    const yyyy = d.getFullYear();
    const mm = (d.getMonth() + 1).toString().padStart(2, "0");
    const dd = d.getDate().toString().padStart(2, "0");
    const hh = d.getHours().toString().padStart(2, "0");
    const min = d.getMinutes().toString().padStart(2, "0");
    const ss = d.getSeconds().toString().padStart(2, "0");
    const localStr = `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`;
    this.replayInfoDateLocal.textContent = localStr;
    this.replayInfoDateLocal.title = `UTC: ${d.toISOString().replace(".000Z", "Z").replace("T", " ")}`;

    const { header, frames, matchEnd, matchSettings } = loaded.replay;
    const tr = t();

    if (this.replayInfoGoodName) {
      this.replayInfoGoodName.textContent = header?.goodName || "—";
      this.replayInfoGoodName.title = header?.goodName || "";
    }
    if (this.replayInfoSpecVersion) {
      this.replayInfoSpecVersion.textContent =
        header?.version !== undefined ? `v${header.version}` : "—";
    }
    if (this.replayInfoSchemaVersion) {
      const schemaOrFamilyVersion =
        header?.recorderSchemaVersion ??
        (header && header.familyVersion > 0 ? header.familyVersion : undefined);
      this.replayInfoSchemaVersion.textContent =
        schemaOrFamilyVersion !== undefined ? `v${schemaOrFamilyVersion}` : "—";
    }
    if (this.replayInfoGameFamily) {
      this.replayInfoGameFamily.textContent = header?.gameFamily || "—";
    }
    if (this.replayInfoClientName) {
      this.replayInfoClientName.textContent = header?.clientName || "—";
      this.replayInfoClientName.title = header?.clientName || "";
    }

    if (this.replayInfoDuration) {
      const frameCount = frames?.length ?? 0;
      const totalSecs = Math.floor(frameCount / 60);
      const mins = Math.floor(totalSecs / 60);
      const secs = totalSecs % 60;
      const timeStr = `${mins}:${secs.toString().padStart(2, "0")}`;
      this.replayInfoDuration.textContent = `${timeStr} (${tr.framesLabel(frameCount)})`;
    }

    if (this.replayInfoEndReason) {
      let endReasonText = matchEnd?.endReason
        ? (matchEnd.endReason as string)
        : "—";
      if (matchEnd?.endReason === "normal") {
        endReasonText = tr.replayInfoEndReasonNormal;
      } else if (matchEnd?.endReason === "aborted") {
        endReasonText = tr.replayInfoEndReasonAborted;
      }
      this.replayInfoEndReason.textContent = endReasonText;
    }

    if (this.replayInfoSize) {
      const comp = header?.compressedLength ?? 0;
      const uncomp = header?.uncompressedLength ?? 0;
      const compStr = formatBytes(comp);
      const uncompStr = formatBytes(uncomp);
      this.replayInfoSize.textContent = `${compStr} (${tr.replayInfoUncompressedSize(uncompStr)})`;
    }

    // RNG seed + Remix Toggles.asm settings - recorder schema 3+ only
    // (RMGR_SPEC.md §5.1/§5.1.1/§5.1.2); absent on older files, so hide
    // both rather than showing an empty/placeholder value.
    if (this.replayInfoRngSeedRow) {
      const hasSeed = matchSettings?.rngSeed !== undefined;
      this.replayInfoRngSeedRow.hidden = !hasSeed;
      if (hasSeed && this.replayInfoRngSeed) {
        this.replayInfoRngSeed.textContent = String(matchSettings.rngSeed);
      }
    }
    if (this.replayInfoRegionRow) {
      this.replayInfoRegionRow.hidden = !loaded;
      if (loaded && this.replayInfoRegion)
        this.replayInfoRegion.textContent = replayFormat(loaded.replay);
    }
    if (this.replayInfoRemixSettingsDetails) {
      const gameplaySettings = matchSettings?.gameplaySettings;
      const stageSettings = matchSettings?.stageSettings;
      const hasSettings =
        gameplaySettings !== undefined && stageSettings !== undefined;
      this.replayInfoRemixSettingsDetails.hidden = !hasSettings;
      if (hasSettings) {
        const settingRow = (field: RemixSettingField, value: number) => `
          <div class="replay-info-row">
            <span class="replay-info-label">${escapeHtml(remixSettingFieldLabel(field))}</span>
            <span class="replay-info-value">${escapeHtml(getRemixSettingValueName(field, value))}</span>
          </div>
        `;
        if (this.replayInfoGameplaySettingsRows) {
          this.replayInfoGameplaySettingsRows.innerHTML =
            REMIX_GAMEPLAY_SETTING_FIELD_ORDER.map((field) =>
              settingRow(field, gameplaySettings[field]),
            ).join("");
        }
        if (this.replayInfoStageSettingsRows) {
          this.replayInfoStageSettingsRows.innerHTML =
            REMIX_STAGE_SETTING_FIELD_ORDER.map((field) =>
              settingRow(field, stageSettings[field]),
            ).join("");
        }
      }
    }

    this.updateVideoSyncUI(this.youtubeSync.getLinkData());
  }

  public setOnPerspectiveChanged(cb: (port: PortIndex) => void): void {
    this.onPerspectiveChangedCb = cb;
  }

  public setOnViewMatchup(cb: (myChar: number, oppChar: number) => void): void {
    this.onViewMatchupCb = cb;
  }

  public setMatchupBaseline(baseline: DerivedRates | null): void {
    this.matchupBaseline = baseline;
    if (this.currentReplay) {
      this.renderStatsPanel(this.currentReplay);
    }
  }

  public setSessionSummaries(summaries: GameSummary[]): void {
    this.sessionSummaries = summaries;
    this.render12CbMatchWidget();
  }

  public setIdentity(identity: Identity): void {
    this.identity = identity;
    this.render12CbMatchWidget();
  }

  public setCurrentReplayId(id: string | null): void {
    this.currentReplayId = id;
    this.render12CbMatchWidget();
  }

  /**
   * Starts playing a cross-game playlist (e.g. "every failed edge guard
   * this session"). `clips[startIndex]` must be the game already loaded
   * via loadMatch() - this only seeks/plays within it, it doesn't reload
   * it. `loader` fetches any OTHER clip's game on demand (returning null
   * on failure, which skips that clip); playlist clips always use default
   * perspective/no matchup baseline rather than the identity-aware
   * resolution a normal match-view visit gets, to keep this decoupled from
   * that logic.
   */
  public startPlaylist(
    clips: PlaylistClip[],
    loader: (gameId: string) => Promise<LoadedReplay | null>,
    startIndex = 0,
  ): void {
    if (clips.length === 0) return;
    this.playlistClips = clips;
    this.playlistIndex = Math.max(0, Math.min(clips.length - 1, startIndex));
    this.playlistLoader = loader;
    this.playlistAutoplay = this.playlistAutoplayToggle.checked;
    this.playlistBar.hidden = false;
    this.applyCurrentPlaylistClip();
  }

  public exitPlaylist(): void {
    this.playlistClips = null;
    this.playlistLoader = null;
    this.playlistBar.hidden = true;
  }

  private applyCurrentPlaylistClip(): void {
    const clip = this.playlistClips?.[this.playlistIndex];
    if (!clip) return;
    this.playlistLabel.textContent = `${this.playlistIndex + 1} / ${this.playlistClips!.length} — ${clip.label}`;
    this.playlistPrevBtn.disabled = this.playlistIndex === 0;
    this.playlistNextBtn.disabled =
      this.playlistIndex === this.playlistClips!.length - 1;
    this.onPlaylistChange?.();
    this.playback?.seek(clip.startFrameIndex);
    this.playback?.play();
  }

  /**
   * Jumps to playlist clip `index` (clamped to range), loading its game
   * first if it isn't the currently-loaded one.
   */
  private async goToPlaylistClip(index: number): Promise<void> {
    const clips = this.playlistClips;
    if (!clips) return;
    const clamped = Math.max(0, Math.min(clips.length - 1, index));
    const clip = clips[clamped];
    if (!clip) return;

    if (clip.gameId !== this.currentReplayId) {
      const loaded = await this.playlistLoader?.(clip.gameId);
      // Bail if the playlist was closed (or moved on again) while this
      // load was in flight, or the load itself failed.
      if (!loaded || this.playlistClips !== clips) return;
      this.setCurrentReplayId(clip.gameId);
      this.loadMatch(loaded);
    }
    this.playlistIndex = clamped;
    this.applyCurrentPlaylistClip();
  }

  /**
   * Called on every natural playback tick (not scrub/seek) to see if we've
   * reached the current playlist clip's end - pauses there, then advances
   * to the next clip if autoplay is on.
   */
  private checkPlaylistClipBoundary(frameIndex: number): void {
    const clip = this.playlistClips?.[this.playlistIndex];
    if (!clip || frameIndex < clip.endFrameIndex) return;
    this.playback?.pause();
    if (
      this.playlistAutoplay &&
      this.playlistIndex < this.playlistClips!.length - 1
    ) {
      void this.goToPlaylistClip(this.playlistIndex + 1);
    }
  }

  private openLinkEdit(): void {
    const data = this.youtubeSync.getLinkData();
    this.videoUrlInput.value = data?.url ?? "";
    this.videoUnlinkBtn.hidden = !data;
    this.unlinkSessionBtn.hidden =
      !data ||
      !this.sessionSummaries.some(
        (game) =>
          game.id !== this.currentReplayId &&
          loadVideoLink(game.id)?.videoId === data.videoId,
      );
    this.videoLinkError.hidden = true;
    this.vodWidget.hidden = false;
    this.vodLinkDisplayRow.hidden = true;
    this.vodLinkEditRow.hidden = false;
    this.videoUrlInput.focus();
  }

  private closeLinkEdit(): void {
    this.vodLinkEditRow.hidden = true;
    const data = this.youtubeSync.getLinkData();
    this.vodLinkDisplayRow.hidden = !data;
    this.vodWidget.hidden = !data;
  }

  private handleVideoLinkSave(): void {
    const urlValue = this.videoUrlInput.value.trim();
    const parsed = parseYouTubeUrl(urlValue);
    if (!parsed) {
      this.videoLinkError.textContent = t().youtubeInvalidUrlError;
      this.videoLinkError.hidden = false;
      return;
    }
    this.videoLinkError.hidden = true;

    const currentData = this.youtubeSync.getLinkData();
    // Preserve the existing offset unless the pasted URL carries its own
    // timestamp (e.g. a "&t=90" link) - editing the video shouldn't reset
    // a sync that's already been dialed in.
    const offsetSeconds =
      parsed.startSeconds > 0
        ? parsed.startSeconds
        : (currentData?.offsetSeconds ?? 0);
    const viewMode = currentData?.viewMode ?? "canvas-muted";

    const linkData: VideoLinkData = {
      videoId: parsed.videoId,
      url: urlValue,
      offsetSeconds,
      viewMode,
    };

    this.youtubeSync.setLinkData(linkData);
    this.closeLinkEdit();
    this.showSyncBannerIfApplicable();
  }

  private handleOffsetInputCommit(): void {
    const data = this.youtubeSync.getLinkData();
    if (!data) return;
    const seconds = parseYouTubeTimestamp(this.videoOffsetInput.value.trim());
    this.youtubeSync.setOffsetSeconds(
      seconds,
      this.playback?.currentIndex ?? 0,
    );
    this.showSyncBannerIfApplicable();
  }

  // Reverts this game's offset from manually-set back to inferred, then
  // immediately recomputes it (and any other non-manual siblings) from
  // whichever manual anchors remain in the session - no confirmation
  // needed, same as any other inferred-offset update.
  private handleClearOffsetOverride(): void {
    if (!this.currentReplayId) return;
    clearVideoOffsetOverride(this.currentReplayId, this.sessionSummaries);
    const refreshed = loadVideoLink(this.currentReplayId);
    // persist=false: clearVideoOffsetOverride() already saved it - this
    // just brings the in-memory controller (and therefore the UI) in sync
    // with what's now on disk.
    this.youtubeSync.setLinkData(refreshed, false);
  }

  // The only video-sync action this app still asks about: whether to
  // attach the current video to sibling games that don't have it yet. Once
  // every game in the session already shares this exact video, there's
  // nothing left to ask - any manual offset change just needs its inferred
  // siblings quietly recomputed (see recomputeInferredOffsets's own doc
  // comment for why that's safe to do without confirmation).
  private showSyncBannerIfApplicable(): void {
    if (!this.currentReplayId || this.sessionSummaries.length <= 1) return;
    const linkData = this.youtubeSync.getLinkData();
    if (!linkData) return;

    const allSiblingsShareVideo = this.sessionSummaries.every(
      (game) =>
        game.id === this.currentReplayId ||
        loadVideoLink(game.id)?.videoId === linkData.videoId,
    );

    if (allSiblingsShareVideo) {
      recomputeInferredOffsets(
        this.sessionSummaries,
        linkData.videoId,
        linkData.url,
        linkData.viewMode,
      );
      return;
    }

    this.vodSyncBanner.className = "form-notice vod-sync-banner";
    this.vodSyncBannerText.textContent = t().vodSyncBannerPrompt(
      this.sessionSummaries.length - 1,
    );
    this.vodSyncBanner.hidden = false;
  }

  private handleSyncSessionVideos(): void {
    const linkData = this.youtubeSync.getLinkData();
    if (!this.currentReplayId || !linkData) return;
    const result = attachVideoToSession(
      this.currentReplayId,
      linkData,
      this.sessionSummaries,
    );
    this.vodSyncBanner.className = "form-notice vod-sync-banner success";
    this.vodSyncBannerText.textContent = t().sessionSyncedSuccess(
      result.updatedCount,
    );
    setTimeout(() => {
      this.vodSyncBanner.hidden = true;
    }, 3000);
  }

  // Unlinks this game's video from every sibling in the session that shares
  // it, then unlinks it from this game too - the bulk undo of
  // handleSyncSessionVideos(). Confirmed via window.confirm() since it's a
  // one-way bulk edit across potentially dozens of games.
  private handleUnlinkSessionVideos(): void {
    if (!this.currentReplayId) return;
    const linkData = this.youtubeSync.getLinkData();
    if (!linkData) return;

    const siblingCount = this.sessionSummaries.filter(
      (game) =>
        game.id !== this.currentReplayId &&
        loadVideoLink(game.id)?.videoId === linkData.videoId,
    ).length;
    if (siblingCount === 0) {
      this.youtubeSync.setLinkData(null);
      this.closeLinkEdit();
      return;
    }

    if (!window.confirm(t().unlinkSessionConfirm(siblingCount))) return;

    // No success toast here (unlike handleSyncSessionVideos): unlinking the
    // current game closes vodWidget immediately, and the toast lives inside
    // it - there'd be nothing left on screen to show it in.
    unlinkVideoFromSession(this.currentReplayId, this.sessionSummaries);
    this.youtubeSync.setLinkData(null);
    this.closeLinkEdit();
  }

  private applyVideoViewMode(mode: VideoViewMode): void {
    // PiP isn't offered on mobile (too much on one small screen) - if a
    // stale/synced preference still says "video-pip" there, fall back to
    // the plain video toggle instead. This is presentation-only: we don't
    // tell youtubeSync about the downgrade, so the real stored preference
    // (and desktop's PiP view) is untouched.
    const isMobile = typeof window !== "undefined" && window.innerWidth <= 860;
    const normalizedMode = mode === "canvas" ? "canvas-muted" : mode;
    const resolvedMode =
      isMobile && normalizedMode === "video-pip"
        ? "video-only"
        : normalizedMode;

    // Only reset which side is primary when actually entering PiP fresh -
    // resize-triggered re-resolution while already in PiP (see
    // boundOnResize) shouldn't undo a swap the user just made.
    const enteringPip =
      resolvedMode === "video-pip" && this.currentVideoViewMode !== "video-pip";
    this.currentVideoViewMode = resolvedMode;
    if (enteringPip) {
      this.pipPrimary = "video";
    }
    this.stageWrap.classList.remove(
      "mode-video",
      "mode-video-only",
      "mode-video-pip",
      "mode-canvas",
      "mode-canvas-muted",
    );
    this.stageWrap.classList.add(`mode-${resolvedMode}`);

    this.viewModePipBtn.classList.toggle(
      "active",
      resolvedMode === "video-pip",
    );
    this.viewModeVideoBtn.classList.toggle(
      "active",
      resolvedMode === "video-only",
    );
    this.viewModeCanvasMutedBtn.classList.toggle(
      "active",
      resolvedMode === "canvas-muted",
    );

    this.applyPipLayout();
  }

  private setPipPrimary(primary: "video" | "canvas"): void {
    this.pipPrimary = primary;
    this.applyPipLayout();
  }

  private applyPipLayout(): void {
    const inPip = this.currentVideoViewMode === "video-pip";
    const canvasSmall = inPip && this.pipPrimary === "video";
    const videoSmall = inPip && this.pipPrimary === "canvas";
    this.stageCanvas.classList.toggle("pip-small", canvasSmall);
    this.youtubePlayerWrap.classList.toggle("pip-small", videoSmall);
    this.pipVideoCatcher.hidden = !videoSmall;
    this.resizeStageCanvas();
  }

  private isYouTubeVideoActive(): boolean {
    return this.youtubeSync.hasActiveVideo();
  }

  private exitPipMode(): void {
    this.youtubeSync.setViewMode(
      this.pipPrimary === "video" ? "video-only" : "canvas-muted",
    );
  }

  private updateVideoSyncUI(data: VideoLinkData | null): void {
    const tr = t();
    // Reset transient UI state on every call, not just when unlinking - a
    // banner or edit row left open from switching away from a different
    // game shouldn't bleed into this one.
    this.vodSyncBanner.hidden = true;
    this.vodLinkEditRow.hidden = true;
    if (data) {
      this.vodWidget.hidden = false;
      this.vodLinkDisplayRow.hidden = false;
      if (document.activeElement !== this.videoOffsetInput) {
        this.videoOffsetInput.value = formatVideoTime(data.offsetSeconds);
      }
      // Only shown (with a way to clear it) when this game's own offset was
      // set by hand - an inferred offset has nothing to "clear" back to,
      // since inferred is already the default, silently-recomputed state.
      this.offsetManualBadge.hidden = !isOffsetManual(data);
      if (isOffsetManual(data)) {
        this.offsetManualBadgeLabel.textContent = tr.offsetManualBadgeLabel;
        this.offsetManualBadge.title = tr.offsetManualBadgeTitle;
        this.clearOffsetOverrideBtn.title = tr.clearOffsetOverrideTitle;
      }
      this.vodYoutubeLink.href = data.url;
      this.updateVodAnnotatorBtn();
      this.videoUnlinkBtn.hidden = false;
      this.replayInfoVideoValue.innerHTML = `
        <span class="video-linked-status">
          🎬 Linked
          <button id="replayInfoEditVideoBtn" class="btn-xs" title="${escapeHtml(tr.vodEditLinkTitle)}">⚙</button>
        </span>
      `;
      const editBtn = document.getElementById("replayInfoEditVideoBtn");
      if (editBtn) {
        editBtn.addEventListener("click", () => this.openLinkEdit());
      }
    } else {
      this.vodWidget.hidden = true;
      this.vodLinkDisplayRow.hidden = true;
      this.videoUnlinkBtn.hidden = true;
      this.offsetManualBadge.hidden = true;
      this.replayInfoVideoValue.innerHTML = `
        <button id="replayInfoLinkVideoBtn" class="link-video-btn">+ ${escapeHtml(tr.linkYouTubeVideoBtn)}</button>
      `;
      const linkBtn = document.getElementById("replayInfoLinkVideoBtn");
      if (linkBtn) {
        linkBtn.addEventListener("click", () => this.openLinkEdit());
      }
    }
  }

  private setupPoseFilterPanel(): void {
    this.disabledNewPoseKeys = loadDisabledNewPoseKeys();
    this.stageRenderer.setDisabledNewPoseKeys(this.disabledNewPoseKeys);
    if (!this.poseFilterList) return;

    const itemCheckboxes = new Map<string, HTMLInputElement>();
    const groupControls: Array<{
      checkbox: HTMLInputElement;
      countEl: HTMLSpanElement;
      keys: string[];
    }> = [];

    const syncUi = () => {
      const total = ALL_NEW_POSE_TOGGLE_KEYS.length;
      const enabledTotal = total - this.disabledNewPoseKeys.size;
      if (this.poseFilterCountEl) {
        this.poseFilterCountEl.textContent = `${enabledTotal}/${total}`;
      }
      for (const [key, input] of itemCheckboxes) {
        input.checked = !this.disabledNewPoseKeys.has(key);
      }
      for (const group of groupControls) {
        const enabledInGroup = group.keys.filter(
          (k) => !this.disabledNewPoseKeys.has(k),
        ).length;
        group.checkbox.checked = enabledInGroup === group.keys.length;
        group.checkbox.indeterminate =
          enabledInGroup > 0 && enabledInGroup < group.keys.length;
        group.countEl.textContent = `${enabledInGroup}/${group.keys.length}`;
      }
    };

    const applyChanges = () => {
      saveDisabledNewPoseKeys(this.disabledNewPoseKeys);
      this.stageRenderer.setDisabledNewPoseKeys(this.disabledNewPoseKeys);
      syncUi();
      if (this.lastFrame && this.currentReplay) {
        this.renderFrame(this.lastFrame, this.playback?.currentIndex ?? 0);
      }
    };

    this.poseFilterList.innerHTML = "";
    for (const group of NEW_POSE_TOGGLE_GROUPS) {
      const groupEl = document.createElement("div");
      groupEl.className = "pose-filter-group";

      const headerLabel = document.createElement("label");
      headerLabel.className = "pose-filter-group-header";

      const leftSpan = document.createElement("span");
      leftSpan.className = "pose-filter-group-left";

      const groupCb = document.createElement("input");
      groupCb.type = "checkbox";
      const groupKeys = group.items.map((item) => item.key);
      groupCb.addEventListener("change", () => {
        if (groupCb.checked) {
          for (const key of groupKeys) this.disabledNewPoseKeys.delete(key);
        } else {
          for (const key of groupKeys) this.disabledNewPoseKeys.add(key);
        }
        applyChanges();
      });

      const titleSpan = document.createElement("span");
      titleSpan.textContent = group.label;
      leftSpan.append(groupCb, titleSpan);

      const countSpan = document.createElement("span");
      countSpan.className = "pose-filter-group-count";

      headerLabel.append(leftSpan, countSpan);
      groupEl.appendChild(headerLabel);
      groupControls.push({
        checkbox: groupCb,
        countEl: countSpan,
        keys: groupKeys,
      });

      const itemsEl = document.createElement("div");
      itemsEl.className = "pose-filter-items";
      for (const item of group.items) {
        const itemLabel = document.createElement("label");
        itemLabel.className = "pose-filter-item";
        itemLabel.title = `${item.label} (${item.hex})`;

        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.dataset.poseKey = item.key;
        cb.addEventListener("change", () => {
          if (cb.checked) {
            this.disabledNewPoseKeys.delete(item.key);
          } else {
            this.disabledNewPoseKeys.add(item.key);
          }
          applyChanges();
        });
        itemCheckboxes.set(item.key, cb);

        const nameSpan = document.createElement("span");
        nameSpan.className = "pose-filter-label";
        nameSpan.textContent = item.label;

        const hexEl = document.createElement("code");
        hexEl.className = "pose-filter-hex";
        hexEl.textContent = item.hex;

        itemLabel.append(cb, nameSpan, hexEl);
        itemsEl.appendChild(itemLabel);
      }

      groupEl.appendChild(itemsEl);
      this.poseFilterList.appendChild(groupEl);
    }

    this.poseFilterAllOnBtn?.addEventListener("click", () => {
      this.disabledNewPoseKeys.clear();
      applyChanges();
    });

    this.poseFilterAllOffBtn?.addEventListener("click", () => {
      for (const key of ALL_NEW_POSE_TOGGLE_KEYS) {
        this.disabledNewPoseKeys.add(key);
      }
      applyChanges();
    });

    syncUi();
  }

  private getReplayIdentifier(
    replay: Replay,
    loaded?: LoadedReplay | null,
  ): string {
    if (loaded) {
      return summarizeReplay(loaded).id;
    }
    const epoch = replay.header.recordedAtEpochMillis;
    const stageId = replay.matchSettings?.stageId;
    return `replay_${stageId}_${epoch}_${replay.frames.length}`;
  }
}
