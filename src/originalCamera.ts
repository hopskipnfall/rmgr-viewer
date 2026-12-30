/**
 * The SSB64 VS battle camera, ported from ssb-decomp-re's gm/gmcamera.c
 * (gmCameraUpdateInterests and gmCameraDefaultFuncCamera) and simulated one
 * game frame at a time over a replay. No DOM; the view it produces is a
 * function of the frame index alone, not of playback speed or render rate.
 *
 * The game looks at a point on the z=0 plane from a tilted, panned eye. We
 * show that plane flat: centred on the look-at point, as large as the 38
 * degree vertical FOV sees at the eye's distance, at the game's 300x220
 * (15:11) viewport.
 *
 * Not modelled: tilt/perspective, hit and KO shake, the match intro camera,
 * pause zoom, the Zebes rule that lifts the eye above the acid (replays don't
 * record the acid level), and Remix's Fixed and Scene camera settings, its
 * widescreen, Special Zoom and giant/tiny sizes.
 */

import {
  WPKind,
  type Frame,
  type RemixStageSettings,
  type Replay,
} from "@hopskipnfall/rmgr";
import {
  CAM_OFFSET_Y,
  DEFAULT_CAM_OFFSET_Y,
  FIXED_ANGLE_STAGES,
  FIXED_CAMERAS,
  STAGE_BOX_SCALE,
  STAGE_CAMERA_VALUES,
  type FixedCamera,
} from "./originalCameraData.js";
import { entranceAt } from "./entrance.js";
import { getPlaybackFrame } from "./playbackTimeline.js";

/** How the camera behaves on one stage, with one match's settings. */
export interface StageCameraData {
  readonly bounds: {
    readonly top: number;
    readonly bottom: number;
    readonly right: number;
    readonly left: number;
    readonly mapTop: number;
  } | null;
  /** light_angle.z, radians: the eye's resting pitch. */
  readonly lightAngleZ: number;
  /** The eye never turns or tilts with the look-at point. */
  readonly fixedEyeAngle: boolean;
  /** Multiplies every fighter's box. */
  readonly boxScale: number;
  /** A camera that follows nobody, replacing all of the above. */
  readonly fixedCamera: FixedCamera | null;
}

const DEG = Math.PI / 180;

/** Remix's cameraMode setting: 1 is "Bonus". 2 (Fixed) and 3 (Scene) aren't emulated. */
const CAMERA_MODE_BONUS = 1;
/** hazardMode values that leave stage movement on: Normal and Movement Off. */
const MOVING_HAZARD_MODES: ReadonlySet<number> = new Set([0, 2]);

/** A stage without a row (there should be none) isn't clamped. */
export function stageCameraData(
  stageId: number | undefined,
  settings?: RemixStageSettings,
): StageCameraData {
  const id = stageId ?? -1;
  const values = STAGE_CAMERA_VALUES[id];
  const [top, bottom, right, left, mapTop, lightDeg = -10] = values ?? [];
  const fixed = FIXED_CAMERAS[id];
  const fixedCamera =
    fixed &&
    (!fixed.needsMovement || MOVING_HAZARD_MODES.has(settings?.hazardMode ?? 0))
      ? fixed
      : null;
  return {
    bounds: values
      ? {
          top: top!,
          bottom: bottom!,
          right: right!,
          left: left!,
          mapTop: mapTop!,
        }
      : null,
    lightAngleZ: lightDeg * DEG,
    fixedEyeAngle:
      FIXED_ANGLE_STAGES.has(id) || settings?.cameraMode === CAMERA_MODE_BONUS,
    boxScale: STAGE_BOX_SCALE[id] ?? 1,
    fixedCamera,
  };
}

// FTCommonStatus values, as recorded in StateFrame.actionStateId.
const DEAD_UP_STAR = 2;
const DEAD_UP_FALL = 3;
/** Out of stocks. */
const SLEEP = 4;
const REBIRTH_DOWN = 7;
const REBIRTH_WAIT = 9;
const WAIT = 10;

/** RebirthDown frames before the camera starts following the fighter again. */
const REBIRTH_IGNORE_FRAMES = 45;
const IDLE_FRAMES = 120;

/** dGMCameraPlayerZoomRanges, indexed by the number of current targets. */
const PLAYER_ZOOM = [0, 1.5, 1.32, 1.16, 1.0];

/** Weapons the game flags is_camera_follow. */
const FOLLOWED_WEAPONS: ReadonlySet<number> = new Set([
  WPKind.EggThrow,
  WPKind.Boomerang,
  WPKind.PKThunderHead,
]);
const WEAPON_LINK_ID = 5;

const TAN_HALF_FOV = Math.tan(19 * DEG);
const VIEW_ASPECT = 15 / 11;
const MIN_DIST = 2500;
const MAX_DIST = 30000;

/** What the camera wants to show: a centre and half-size on the z=0 plane. */
export interface CameraInterest {
  x: number;
  y: number;
  halfWidth: number;
  halfHeight: number;
}

export interface CameraState {
  atX: number;
  atY: number;
  eyeX: number;
  eyeY: number;
  eyeZ: number;
  dist: number;
}

export interface CameraViewRect {
  centerX: number;
  centerY: number;
  width: number;
  height: number;
}

interface Target {
  x: number;
  y: number;
  facing: number;
  /** The fighter's own zoom factor, on top of the player-count one. */
  zoom: number;
}

/** Scratch space for computeInterest(), so stepping doesn't allocate. */
const targets: Target[] = [0, 1, 2, 3].map(() => ({
  x: 0,
  y: 0,
  facing: 1,
  zoom: 1,
}));

const clamp = (value: number, min: number, max: number): number =>
  value < min ? min : value > max ? max : value;

const PORTS = [0, 1, 2, 3] as const;

/** Fills `targets` with the fighters the camera follows on this frame and returns how many. */
function collectTargets(
  replay: Replay,
  index: number,
  frame: Frame | undefined,
  { bounds, boxScale }: StageCameraData,
): number {
  let count = 0;
  for (const port of PORTS) {
    const recorded = frame?.ports[port]?.state;
    if (!recorded) continue;
    // During an entrance the camera stays on the starting spot, not on what flies in.
    const entrance = index < 0 ? entranceAt(replay, index, port) : null;
    const state = entrance?.phase === "entering" ? entrance.state : recorded;
    const action = state.actionStateId;
    const age = state.actionFrameCounter;
    if (action === SLEEP) continue;
    if (action === REBIRTH_DOWN && age < REBIRTH_IGNORE_FRAMES) continue;

    const target = targets[count++]!;
    const offset = CAM_OFFSET_Y[state.characterId] ?? DEFAULT_CAM_OFFSET_Y;
    target.facing = state.facingDirection;
    target.zoom =
      boxScale *
      (action >= REBIRTH_DOWN && action <= REBIRTH_WAIT ? 0.6 : 1) *
      (action === WAIT && age >= IDLE_FRAMES ? 0.75 : 1);

    if (action === DEAD_UP_STAR || action === DEAD_UP_FALL) {
      // The camera holds on where the KO started, not where the body flies.
      const start = getPlaybackFrame(replay, index - age)?.ports[port]?.state;
      const ko = start?.actionStateId === action ? start : state;
      if (bounds) {
        target.x = (bounds.top * ko.positionX) / bounds.mapTop;
        target.y = bounds.top;
      } else {
        target.x = ko.positionX;
        target.y = ko.positionY + offset;
      }
      continue;
    }

    target.x = state.positionX;
    target.y = state.positionY + offset;
    // Down and side KOs need nothing special: the body stays put beyond the
    // blast zone and is clamped like anyone else.
    if (bounds) {
      target.x = clamp(target.x, bounds.left, bounds.right);
      target.y = clamp(target.y, bounds.bottom, bounds.top);
    }
  }
  return count;
}

/** gmCameraUpdateInterests(). */
export function computeInterest(
  replay: Replay,
  index: number,
  data: StageCameraData,
  out: CameraInterest,
): CameraInterest {
  const frame = getPlaybackFrame(replay, index);
  const count = collectTargets(replay, index, frame, data);
  if (count === 0) {
    out.x = 0;
    out.y = 0;
    out.halfWidth = 2000;
    out.halfHeight = 2000;
    return out;
  }

  let left = Infinity;
  let right = -Infinity;
  let bottom = Infinity;
  let top = -Infinity;
  // Extremes of the target points themselves, which limit followed weapons.
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < count; i++) {
    const t = targets[i]!;
    const factor = PLAYER_ZOOM[count]! * t.zoom;
    const facingLeft = t.facing === -1;
    left = Math.min(left, t.x - (facingLeft ? 1000 : 700) * factor);
    right = Math.max(right, t.x + (facingLeft ? 700 : 1000) * factor);
    bottom = Math.min(bottom, t.y - 700 * factor);
    top = Math.max(top, t.y + 700 * factor);
    minX = Math.min(minX, t.x);
    maxX = Math.max(maxX, t.x);
    minY = Math.min(minY, t.y);
    maxY = Math.max(maxY, t.y);
  }

  const items = frame?.items;
  if (items) {
    const { bounds } = data;
    for (const item of items) {
      if (item.linkId !== WEAPON_LINK_ID || !FOLLOWED_WEAPONS.has(item.kind)) {
        continue;
      }
      let x = item.positionX;
      let y = item.positionY;
      if (bounds) {
        x = clamp(x, bounds.left, bounds.right);
        y = clamp(y, bounds.bottom, bounds.top);
      }
      x = clamp(x, minX - 1000, maxX + 1000);
      y = clamp(y, minY - 1000, maxY + 1000);
      left = Math.min(left, x - 1000);
      right = Math.max(right, x + 1000);
      bottom = Math.min(bottom, y - 1000);
      top = Math.max(top, y + 1000);
    }
  }

  out.halfWidth = (right - left) * 0.5;
  out.halfHeight = (top - bottom) * 0.5;
  // gmCameraGetTargetAtY(): big views sit a little below the box's middle.
  const size = Math.max(out.halfWidth, out.halfHeight);
  const drop = 0.0682 * clamp((size - 1000) / 1000, 0, 1);
  out.x = (left + right) * 0.5;
  out.y = (0.5 - drop) * (bottom + top);
  return out;
}

/** gmCameraGetClampDimensionsMax(): the eye distance that fits the interest. */
function wantedDist({ halfWidth, halfHeight }: CameraInterest): number {
  return clamp(
    Math.max(
      halfWidth / (TAN_HALF_FOV * VIEW_ASPECT),
      halfHeight / TAN_HALF_FOV,
    ),
    MIN_DIST,
    MAX_DIST,
  );
}

/** Moves the eye `rate` of the way to where it rests for the current look-at point. */
function moveEye(
  state: CameraState,
  data: StageCameraData,
  rate: number,
): void {
  let pitch = 0;
  let yaw = 0;
  if (!data.fixedEyeAngle) {
    pitch = clamp(-(state.atY - 900) / 133, -7, 5) * DEG;
    yaw = clamp(-state.atX / 133, -17.5, 17.5) * DEG;
  }
  const angle = pitch + data.lightAngleZ;
  const depth = Math.cos(angle);
  const x = state.atX + state.dist * Math.sin(yaw) * depth;
  const y = state.atY - state.dist * Math.sin(angle);
  const z = state.dist * Math.cos(yaw) * depth;
  state.eyeX += (x - state.eyeX) * rate;
  state.eyeY += (y - state.eyeY) * rate;
  state.eyeZ += (z - state.eyeZ) * rate;
}

/** Puts the camera at rest on an interest, as if it had been there for a while. */
export function settleCamera(
  state: CameraState,
  interest: CameraInterest,
  data: StageCameraData,
): void {
  state.dist = wantedDist(interest);
  state.atX = interest.x;
  state.atY = interest.y;
  moveEye(state, data, 1);
}

/** One frame of gmCameraDefaultFuncCamera(). */
export function stepCamera(
  state: CameraState,
  interest: CameraInterest,
  data: StageCameraData,
): void {
  // Zooming out is instant; zooming in eases.
  const want = wantedDist(interest);
  if (want >= state.dist) state.dist = want;
  else state.dist -= (state.dist - want) * 0.075;

  const pan =
    state.dist > 15000
      ? 0.1
      : state.dist < 2000
        ? 0.05
        : 0.05 + 0.05 * (1 - (state.dist - 2000) / 13000);
  state.atX += (interest.x - state.atX) * pan;
  state.atY += (interest.y - state.atY) * pan;

  moveEye(state, data, 0.1);
}

/**
 * The part of the z=0 plane the game shows. This is the one place to apply
 * viewer preferences (extra zoom out, framing) on top of the game's camera:
 * it only affects display, never the simulation.
 */
export function cameraViewRect(
  state: CameraState,
  out: CameraViewRect,
): CameraViewRect {
  const eyeDistance = Math.hypot(
    state.eyeX - state.atX,
    state.eyeY - state.atY,
    state.eyeZ,
  );
  out.centerX = state.atX;
  out.centerY = state.atY;
  out.height = 2 * eyeDistance * TAN_HALF_FOV;
  out.width = out.height * VIEW_ASPECT;
  return out;
}

/** Frames of history replayed after a jump; long enough for every easing to converge. */
export const WARMUP_FRAMES = 300;

/** Runs the camera over one replay, by playback index (negative during the countdown). */
export class OriginalCameraSimulator {
  private readonly replay: Replay;
  private readonly data: StageCameraData;
  private readonly state: CameraState = {
    atX: 0,
    atY: 0,
    eyeX: 0,
    eyeY: 0,
    eyeZ: 0,
    dist: 0,
  };
  private readonly interest: CameraInterest = {
    x: 0,
    y: 0,
    halfWidth: 0,
    halfHeight: 0,
  };
  private readonly view: CameraViewRect = {
    centerX: 0,
    centerY: 0,
    width: 0,
    height: 0,
  };
  private index: number | null = null;

  constructor(replay: Replay) {
    this.replay = replay;
    this.data = stageCameraData(
      replay.matchSettings?.stageId,
      replay.matchSettings?.stageSettings,
    );
  }

  /** The view at a playback index. The returned object is reused by the next call. */
  viewAt(index: number): Readonly<CameraViewRect> {
    const { fixedCamera } = this.data;
    if (fixedCamera) {
      const { x, y, dist } = fixedCamera;
      Object.assign(this.state, { atX: x, atY: y, eyeX: x, eyeY: y });
      this.state.eyeZ = this.state.dist = dist;
      return cameraViewRect(this.state, this.view);
    }
    let from = this.index;
    if (from === null || index < from || index - from > WARMUP_FRAMES) {
      from = Math.max(
        -(this.replay.countdownFrames?.length ?? 0),
        index - WARMUP_FRAMES,
      );
      settleCamera(this.state, this.interestAt(from), this.data);
    }
    for (let i = from + 1; i <= index; i++) {
      stepCamera(this.state, this.interestAt(i), this.data);
    }
    this.index = index;
    return cameraViewRect(this.state, this.view);
  }

  private interestAt(index: number): CameraInterest {
    return computeInterest(this.replay, index, this.data, this.interest);
  }
}
