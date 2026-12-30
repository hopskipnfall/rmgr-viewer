import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  parseReplay,
  StageId,
  WPKind,
  type Frame,
  type ItemUpdate,
  type RemixStageSettings,
  type Replay,
  type StateFrame,
} from "@hopskipnfall/rmgr";
import { Camera } from "./camera.js";
import {
  cameraViewRect,
  computeInterest,
  OriginalCameraSimulator,
  settleCamera,
  stageCameraData,
  stepCamera,
  type CameraInterest,
  type CameraState,
} from "./originalCamera.js";
import { DEMO_REPLAY_FILENAMES } from "./data/demoReplayFiles.js";

const FOX = 0x01;
const PIKACHU = 0x09;
const TAN = Math.tan((19 * Math.PI) / 180);
const UNKNOWN_STAGE_ID = 0xff;

type Fighter = Partial<StateFrame>;

function frame(
  index: number,
  fighters: Fighter[],
  items: ItemUpdate[] = [],
): Frame {
  const ports = Object.fromEntries(
    fighters.map((f, port) => [
      port,
      {
        state: {
          characterId: FOX,
          actionStateId: 20,
          actionFrameCounter: 0,
          positionX: 0,
          positionY: 0,
          facingDirection: 1,
          stocksRemaining: 3,
          ...f,
        },
      },
    ]),
  );
  return { frame: index, ports, items } as unknown as Frame;
}

function replayOf(
  frames: Frame[],
  countdownFrames: Frame[] = [],
  stageId: number = StageId.DreamLand,
): Replay {
  return {
    matchSettings: { stageId },
    frames,
    countdownFrames,
  } as unknown as Replay;
}

function interestOf(
  fighters: Fighter[],
  { items = [] as ItemUpdate[], stageId = StageId.DreamLand as number } = {},
): CameraInterest {
  return computeInterest(
    replayOf([frame(0, fighters, items)], [], stageId),
    0,
    stageCameraData(stageId),
    { x: 0, y: 0, halfWidth: 0, halfHeight: 0 },
  );
}

const newState = (): CameraState => ({
  atX: 0,
  atY: 0,
  eyeX: 0,
  eyeY: 0,
  eyeZ: 0,
  dist: 0,
});

const dreamLand = stageCameraData(StageId.DreamLand);

const pikaVsFox = (extra: Fighter = {}): Fighter[] => [
  { characterId: PIKACHU, positionX: -1000, facingDirection: 1, ...extra },
  { characterId: FOX, positionX: 1000, facingDirection: -1, ...extra },
];

describe("worked example on Dream Land", () => {
  it("frames two standing fighters", () => {
    const state = newState();
    settleCamera(state, interestOf(pikaVsFox()), dreamLand);
    expect(state.atX).toBeCloseTo(0, 6);
    expect(state.atY).toBeCloseTo(174.8, 1);
    expect(state.dist).toBeCloseTo(4098, 0);

    const view = cameraViewRect(state, {
      centerX: 0,
      centerY: 0,
      width: 0,
      height: 0,
    });
    expect(view.height).toBeCloseTo(2 * state.dist * TAN, 6);
    expect(view.width / view.height).toBeCloseTo(15 / 11, 10);
  });

  it("moves in once both have idled for 120 frames", () => {
    const idle = { actionStateId: 10, actionFrameCounter: 120 };
    const state = newState();
    settleCamera(state, interestOf(pikaVsFox(idle)), dreamLand);
    expect(state.atY).toBeCloseTo(181.1, 1);
    expect(state.dist).toBeCloseTo(3606, 0);

    const almost = interestOf(pikaVsFox({ ...idle, actionFrameCounter: 119 }));
    expect(almost).toEqual(interestOf(pikaVsFox()));
  });
});

describe("stepping", () => {
  const near: CameraInterest = {
    x: 0,
    y: 0,
    halfWidth: 1500,
    halfHeight: 700,
  };
  const far: CameraInterest = {
    x: 1000,
    y: 0,
    halfWidth: 4000,
    halfHeight: 700,
  };

  it("zooms out at once and eases back in", () => {
    const state = newState();
    settleCamera(state, near, dreamLand);
    const nearDist = state.dist;
    stepCamera(state, far, dreamLand);
    const farDist = 4000 / ((TAN * 15) / 11);
    expect(state.dist).toBeCloseTo(farDist, 6);
    stepCamera(state, near, dreamLand);
    expect(state.dist).toBeCloseTo(farDist - (farDist - nearDist) * 0.075, 6);
  });

  it("pans at a rate set by the new distance", () => {
    const state = newState();
    settleCamera(state, near, dreamLand);
    stepCamera(state, far, dreamLand);
    const rate = 0.05 + 0.05 * (1 - (state.dist - 2000) / 13000);
    expect(state.atX).toBeCloseTo(1000 * rate, 6);
  });

  it("never comes closer than 2500", () => {
    const state = newState();
    settleCamera(state, { ...near, halfWidth: 10, halfHeight: 10 }, dreamLand);
    expect(state.dist).toBe(2500);
  });

  it("keeps Mushroom Kingdom's eye from turning", () => {
    const state = newState();
    const interest = { ...near, x: 2000 };
    settleCamera(state, interest, stageCameraData(StageId.MushroomKingdom));
    expect(state.eyeX).toBeCloseTo(2000, 6);
    settleCamera(state, interest, dreamLand);
    expect(state.eyeX).toBeLessThan(2000);
  });
});

describe("targets", () => {
  it("clamps a fighter to the stage's camera bounds", () => {
    const fighter = { positionX: -9000, positionY: -3500 };
    const interest = interestOf([fighter]);
    // One target: factor 1.5 around (-3900, -2000).
    expect(interest.halfWidth).toBeCloseTo(1275, 6);
    expect(interest.x).toBeCloseTo(-3900 + 225, 6);
    expect(interest.halfHeight).toBeCloseTo(1050, 6);

    const unknown = interestOf([fighter], { stageId: UNKNOWN_STAGE_ID });
    expect(unknown.x).toBeCloseTo(-9000 + 225, 6);
  });

  it("looks above each character by its own offset", () => {
    const height = (characterId: number) => interestOf([{ characterId }]).y;
    const fox = height(FOX);
    // The fighter stands at y=0, so the centre is proportional to the offset.
    expect(height(PIKACHU) / fox).toBeCloseTo(150 / 250, 10);
    expect(height(0x17)).toBe(height(PIKACHU)); // Polygon Pikachu
    expect(height(0x35) / fox).toBeCloseTo(500 / 250, 10); // Giga Bowser
    expect(height(0x47) / fox).toBeCloseTo(350 / 250, 10); // Dragon King
    expect(height(0x34)).toBe(fox); // Bowser
  });

  it("shows the centre of the stage when there is nobody to follow", () => {
    expect(interestOf([{ actionStateId: 4 }])).toEqual({
      x: 0,
      y: 0,
      halfWidth: 2000,
      halfHeight: 2000,
    });
  });

  it("keeps a down KO as a target, even on the last stock", () => {
    const interest = interestOf([
      { actionStateId: 0, positionY: -3500, stocksRemaining: -1 },
    ]);
    expect(interest.halfWidth).toBeCloseTo(1275, 6);
  });

  it("ignores a respawning fighter for 45 frames, then zooms closer on them", () => {
    const other = { positionX: 500 };
    const respawn = { actionStateId: 7, positionY: 8300 };
    expect(interestOf([{ ...respawn, actionFrameCounter: 44 }, other])).toEqual(
      interestOf([other]),
    );

    const followed = interestOf([{ ...respawn, actionFrameCounter: 45 }]);
    // Factor 1.5 * 0.6, at the top camera bound.
    expect(followed.halfWidth).toBeCloseTo(850 * 0.9, 6);
    expect(followed.halfHeight).toBeCloseTo(700 * 0.9, 6);
  });

  it("holds a top KO where it started", () => {
    const frames = [0, 1, 2].map((i) =>
      frame(i, [
        {
          actionStateId: 3,
          actionFrameCounter: i,
          // The body flies elsewhere after the KO.
          positionX: i === 0 ? 1660 : -500,
          positionY: 8400 - i * 1000,
        },
      ]),
    );
    const out = { x: 0, y: 0, halfWidth: 0, halfHeight: 0 };
    computeInterest(replayOf(frames), 2, dreamLand, out);
    // x = 4000 * 1660 / 8300 = 800, then the box's lean to the right.
    expect(out.x).toBeCloseTo(800 + 225, 6);
    const still = interestOf([{ positionX: 800, positionY: 4000 - 250 }]);
    expect(out.y).toBeCloseTo(still.y, 6);

    const unknown = stageCameraData(UNKNOWN_STAGE_ID);
    computeInterest(replayOf(frames, [], UNKNOWN_STAGE_ID), 2, unknown, out);
    expect(out.x).toBeCloseTo(1660 + 225, 6);
  });

  it("follows a thrown weapon no further than 1000 past the fighters", () => {
    const weapon = (kind: number, positionX: number) =>
      ({ linkId: 5, kind, positionX, positionY: 250 }) as ItemUpdate;
    const fighters = [{ positionX: 0 }];
    const alone = interestOf(fighters);
    const followed = interestOf(fighters, {
      items: [weapon(WPKind.EggThrow, 3000)],
    });
    expect(followed.x + followed.halfWidth).toBeCloseTo(2000, 6);
    expect(followed.x - followed.halfWidth).toBeCloseTo(
      alone.x - alone.halfWidth,
      6,
    );
    expect(
      interestOf(fighters, { items: [weapon(WPKind.Fireball, 3000)] }),
    ).toEqual(alone);
  });
});

describe("Smash Remix stages", () => {
  const settings = (hazardMode: number, cameraMode = 0) =>
    ({ hazardMode, cameraMode }) as RemixStageSettings;

  it("clamps to a Remix stage's bounds", () => {
    expect(stageCameraData(StageId.Battlefield).bounds).toEqual({
      top: 3500,
      bottom: -1500,
      right: 4500,
      left: -4500,
      mapTop: 7500,
    });
  });

  it("enlarges every fighter's box on Venom", () => {
    const normal = interestOf([{}]);
    const venom = interestOf([{}], { stageId: 0x7e });
    expect(venom.halfWidth).toBeCloseTo(normal.halfWidth * 1.75, 6);
    expect(venom.halfHeight).toBeCloseTo(normal.halfHeight * 1.75, 6);
  });

  it("holds GB Land's fixed camera only while the stage can move", () => {
    const frames = [frame(0, [{ positionX: 900, positionY: 900 }])];
    const viewWith = (hazardMode: number) => {
      const replay = {
        matchSettings: {
          stageId: 0x88,
          stageSettings: settings(hazardMode),
        },
        frames,
      } as unknown as Replay;
      return { ...new OriginalCameraSimulator(replay).viewAt(0) };
    };
    for (const hazardMode of [0, 2]) {
      const view = viewWith(hazardMode);
      expect(view.centerX).toBe(0);
      expect(view.centerY).toBe(1250);
      expect(view.height).toBeCloseTo(2 * 7000 * TAN, 6);
    }
    for (const hazardMode of [1, 3]) {
      expect(viewWith(hazardMode).centerX).toBeGreaterThan(0);
    }
  });

  it("stops the eye turning under the Bonus camera setting", () => {
    const fixed = (cameraMode: number) =>
      stageCameraData(StageId.DreamLand, settings(0, cameraMode)).fixedEyeAngle;
    expect([0, 1, 2, 3].map(fixed)).toEqual([false, true, false, false]);
  });
});

describe("OriginalCameraSimulator", () => {
  const expectSameView = (replay: Replay, indices: number[]) => {
    const played = new OriginalCameraSimulator(replay);
    let next = -(replay.countdownFrames?.length ?? 0);
    for (const index of indices) {
      while (next < index) played.viewAt(next++);
      const a = { ...played.viewAt(index) };
      next = index + 1;
      const b = new OriginalCameraSimulator(replay).viewAt(index);
      for (const key of ["centerX", "centerY", "width", "height"] as const) {
        expect(Math.abs(a[key] - b[key]), `${key} at ${index}`).toBeLessThan(
          0.1,
        );
      }
    }
  };

  it("covers countdown frames", () => {
    const at = (i: number) =>
      frame(i, [{ positionX: i * 5 }, { positionX: -i * 5 }]);
    const countdown = Array.from({ length: 200 }, (_, i) => at(i - 200));
    const frames = Array.from({ length: 400 }, (_, i) => at(i));
    const replay = replayOf(frames, countdown);
    expectSameView(replay, [-200, -100, 0, 150, 399]);
  });

  it("stays on the starting spots while a fighter flies in", () => {
    const waiting = { actionStateId: 0x05, facingDirection: 1 as const };
    const flying = {
      actionStateId: 0xe0,
      facingDirection: 0 as unknown as 1,
      positionY: -3000,
    };
    const viewWhile = (entering: Fighter) =>
      computeInterest(
        replayOf(
          [],
          [
            frame(-2, [{ positionX: -1000, ...waiting }, { positionX: 1000 }]),
            frame(-1, [entering, { positionX: 1000 }]),
          ],
        ),
        -1,
        dreamLand,
        { x: 0, y: 0, halfWidth: 0, halfHeight: 0 },
      );
    expect(viewWhile({ positionX: -4500, ...flying })).toEqual(
      viewWhile({ positionX: -1000, facingDirection: 1, actionStateId: 0x0a }),
    );
  });

  it("gives the same view after rewinding", () => {
    const frames = Array.from({ length: 800 }, (_, i) =>
      frame(i, [{ positionX: 2000 * Math.sin(i / 50) }, { positionX: 0 }]),
    );
    const sim = new OriginalCameraSimulator(replayOf(frames));
    const first = { ...sim.viewAt(500) };
    sim.viewAt(799);
    expect(sim.viewAt(500).centerX).toBeCloseTo(first.centerX, 1);
  });

  it("matches between playing and seeking on a demo replay", async () => {
    const replay = await parseReplay(
      readFileSync(
        resolve(
          dirname(fileURLToPath(import.meta.url)),
          "../public/replays",
          DEMO_REPLAY_FILENAMES[0]!,
        ),
      ),
    );
    const last = replay.frames.length - 1;
    // Include the frames just after the first KO of each kind, and respawns.
    const interesting = [0, 2, 7].flatMap((action) => {
      const i = replay.frames.findIndex((f) =>
        Object.values(f.ports).some((p) => p.state?.actionStateId === action),
      );
      return i < 0 ? [] : [i + 20, i + 60];
    });
    const indices = [1, 299, 600, ...interesting, last]
      .filter((i) => i <= last)
      .sort((a, b) => a - b);
    expectSameView(replay, indices);
  });
});

describe("Camera.showRect", () => {
  const rect = { centerX: 0, centerY: 0, width: 1500, height: 1100 };

  it("fits the whole rectangle inside a wider canvas", () => {
    const camera = new Camera(2200, 1100);
    camera.showRect(rect);
    expect(camera.worldToScreen(-750, 550)).toEqual({ x: 350, y: 0 });
    expect(camera.worldToScreen(750, -550)).toEqual({ x: 1850, y: 1100 });
  });

  it("leaves a locked view alone", () => {
    const camera = new Camera(1500, 1100);
    camera.showRect(rect);
    camera.lockView();
    camera.showRect({ ...rect, centerX: 500 });
    expect(camera.worldToScreen(0, 0)).toEqual({ x: 750, y: 550 });
  });
});
