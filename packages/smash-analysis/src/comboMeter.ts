import {
  parseReplay,
  type Frame,
  type PortIndex,
  type Replay,
  type StateFrame,
} from "@hopskipnfall/rmgr";

/**
 * Smash Remix's improved combo meter, applied to recordings of games without it.
 *
 * Every frame, the original game zeroes a fighter's combo count unless its hitstun flag is set.
 * Wall bounces and grabs clear that flag, so a combo through either one starts over at zero.
 * Smash Remix also keeps the count in the states below, and while hitstun is still counting down
 * after a wall bounce (`Combo.asm`). Its "Improved Combo Meter" and "Tech Chase Combo Meter"
 * settings are both on by default, and both are applied here, so that a combo counts the same
 * whichever game it was played on.
 */
const HELD_STATES: ReadonlySet<number> = new Set([
  0x3c, // caught in Hyrule Castle's tornado
  0x3d, // inside a barrel
  0x9f, // shield break: thrown up, landing, getting up, dizzy
  0xa0,
  0xa1,
  0xa2,
  0xa3,
  0xa4,
  0xab, // being grabbed
  0xac, // held in a grab
  0xb1, // swallowed by Yoshi
  0xb3, // caught by Falcon Dive
  0xb4,
  0xb5, // carried or thrown
  0xb6,
  0xb7,
  0xb8,
  0xb9,
  0xba,
  0xbb,
  0xbc,
]);

/** Lying on the floor, or teching: the states of the tech chase setting. */
const TECH_CHASE_STATES: ReadonlySet<number> = new Set([
  0x43, // missed tech, face up and face down
  0x44,
  0x49, // tech roll, forward and back
  0x4a,
  0x51, // tech in place
]);

/** The last frame of each tech. It is the same for every fighter. */
const TECH_LAST_FRAME: ReadonlyMap<number, number> = new Map([
  [0x49, 39],
  [0x4a, 39],
  [0x51, 25],
]);

const FIRST_DAMAGE_STATE = 0x25;
/** Wall bounce, right after the damage states. */
const WALL_BOUNCE_STATE = 0x38;

/** Hitstun counting down in a damage state or a wall bounce; elsewhere the counter is leftover. */
function inHitstun(state: StateFrame): boolean {
  return (
    state.actionStateId >= FIRST_DAMAGE_STATE &&
    state.actionStateId <= WALL_BOUNCE_STATE &&
    state.hitstunCounter > 0
  );
}

function keepsCombo(state: StateFrame): boolean {
  return (
    inHitstun(state) ||
    HELD_STATES.has(state.actionStateId) ||
    TECH_CHASE_STATES.has(state.actionStateId)
  );
}

/** Whether what kept the combo alive in `state` runs out on the next frame. */
function runsOutNextFrame(state: StateFrame): boolean {
  if (inHitstun(state)) return state.hitstunCounter === 1;
  const lastFrame = TECH_LAST_FRAME.get(state.actionStateId);
  return lastFrame !== undefined && state.actionFrameCounter >= lastFrame;
}

interface ComboTotals {
  readonly hits: number;
  readonly damage: number;
}

const NO_COMBO: ComboTotals = { hits: 0, damage: 0 };

/** The hits that landed on this frame, read from the recorded count. */
function landedHits(
  prev: StateFrame | undefined,
  curr: StateFrame,
): ComboTotals {
  const recorded = { hits: curr.comboHitCount, damage: curr.comboDamage };
  if (!prev || recorded.hits === 0) return recorded;
  if (recorded.hits > prev.comboHitCount) {
    return {
      hits: recorded.hits - prev.comboHitCount,
      damage: recorded.damage - prev.comboDamage,
    };
  }
  // The count went back to zero and up again within the frame.
  const restarted =
    recorded.hits < prev.comboHitCount ||
    recorded.damage !== prev.comboDamage ||
    (recorded.hits === 1 &&
      inHitstun(prev) &&
      runsOutNextFrame(prev) &&
      inHitstun(curr) &&
      curr.damagePercent > prev.damagePercent);
  return restarted ? recorded : NO_COMBO;
}

function comboSurvives(
  prev: StateFrame | undefined,
  curr: StateFrame,
  landed: ComboTotals,
): boolean {
  if (!prev) return false;
  // The game's own count carried on, so the combo did too.
  if (
    prev.comboHitCount > 0 &&
    curr.comboHitCount === prev.comboHitCount + landed.hits
  ) {
    return true;
  }
  // A new hit puts the fighter in hitstun again, so what matters is the state it interrupted.
  if (landed.hits > 0) return keepsCombo(prev) && !runsOutNextFrame(prev);
  if (!keepsCombo(curr)) return false;
  return !(
    keepsCombo(prev) &&
    runsOutNextFrame(prev) &&
    curr.actionStateId !== prev.actionStateId &&
    !inHitstun(curr)
  );
}

/** Smash Remix recordings already have the improved count. */
function hasImprovedComboMeter(replay: Replay): boolean {
  return /remix/i.test(replay.header.goodName);
}

/**
 * Returns the replay with `comboHitCount` and `comboDamage` as Smash Remix would have counted
 * them. Smash Remix recordings are returned as they are.
 */
export function improveComboMeter(replay: Replay): Replay {
  if (hasImprovedComboMeter(replay)) return replay;

  const prevStates = new Map<PortIndex, StateFrame>();
  const totals = new Map<PortIndex, ComboTotals>();
  let changed = false;

  const frames = replay.frames.map((frame): Frame => {
    let ports: Frame["ports"] | undefined;
    for (const port of [0, 1, 2, 3] as const) {
      const portFrame = frame.ports[port];
      const state = portFrame?.state;
      if (!portFrame || !state) {
        prevStates.delete(port);
        totals.delete(port);
        continue;
      }
      const prev = prevStates.get(port);
      const landed = landedHits(prev, state);
      const kept = comboSurvives(prev, state, landed)
        ? (totals.get(port) ?? NO_COMBO)
        : NO_COMBO;
      // A recorded count that simply carries on is never lowered.
      const hits = Math.max(kept.hits + landed.hits, state.comboHitCount);
      const damage = Math.max(kept.damage + landed.damage, state.comboDamage);
      prevStates.set(port, state);
      totals.set(port, { hits, damage });
      if (hits === state.comboHitCount && damage === state.comboDamage) {
        continue;
      }
      ports = {
        ...(ports ?? frame.ports),
        [port]: {
          ...portFrame,
          state: { ...state, comboHitCount: hits, comboDamage: damage },
        },
      };
      changed = true;
    }
    return ports ? { ...frame, ports } : frame;
  });

  return changed ? { ...replay, frames } : replay;
}

/** Parses a replay for viewing or analysis, with the improved combo meter for every game. */
export async function readReplay(bytes: Uint8Array): Promise<Replay> {
  return improveComboMeter(await parseReplay(bytes));
}
