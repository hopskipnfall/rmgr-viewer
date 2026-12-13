import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  ButtonBit,
  type InputFrame,
  type PortIndex,
  type Replay,
  type SlotType,
} from "@hopskipnfall/rmgr";
import {
  INPUT_VIEW_STORAGE_KEY,
  getStoredInputViewMode,
  isAppliedInputDerivable,
  rawCoverage,
  analysisInput,
  selectDisplayedInput,
  storeInputViewMode,
} from "./inputView.js";

const R = ButtonBit.R;
const A_Z = ButtonBit.A | ButtonBit.Z;

function makeReplay(opts: {
  familyVersion: number;
  gameFamily?: string;
  backupErrorFlags?: number;
  dpadControl?: number;
  dpadFunctions?: number;
  slotType?: SlotType[];
}): Replay {
  // RemixSettings kind 1 is item-major (item * 4 + port); DpadFunctions is
  // item 15 and DpadControl item 16.
  const css = new Array<number>(76).fill(0);
  css[15 * 4 + 0] = opts.dpadFunctions ?? 0;
  css[16 * 4 + 0] = opts.dpadControl ?? 0;
  return {
    header: {
      gameFamily: opts.gameFamily ?? "smash64",
      familyVersion: opts.familyVersion,
    },
    matchStart: {
      slotType: opts.slotType ?? ["human", "human", "empty", "empty"],
    },
    matchSettings: { backupErrorFlags: opts.backupErrorFlags },
    remixSettings:
      opts.dpadControl !== undefined || opts.dpadFunctions !== undefined
        ? { cssDebugMenu: css }
        : null,
  } as unknown as Replay;
}

function input(
  frame: number,
  port: PortIndex,
  buttons: number,
  stickX: number,
  stickY: number,
): InputFrame {
  return { frame, port, buttons, stickX, stickY };
}

describe("selectDisplayedInput", () => {
  it("raw mode shows a raw frame as recorded with no note", () => {
    const replay = makeReplay({ familyVersion: 6 });
    const rec = input(10, 0, R, 100, -90);
    expect(selectDisplayedInput(replay, rec, "raw")).toEqual({
      input: rec,
      note: null,
      cpuPadOnly: false,
      stickMax: 128,
    });
  });

  it("applied mode derives R to A|Z and clamps the stick on a raw frame", () => {
    const replay = makeReplay({ familyVersion: 6, backupErrorFlags: 0 });
    const shown = selectDisplayedInput(
      replay,
      input(10, 0, R, 100, -127),
      "applied",
    );
    expect(shown.note).toBeNull();
    expect(shown.input).toMatchObject({
      frame: 10,
      port: 0,
      buttons: R | A_Z,
      stickX: 80,
      stickY: -80,
    });
  });

  it("applied mode halves the stick when the half-stick flag is set", () => {
    const replay = makeReplay({ familyVersion: 6, backupErrorFlags: 0x02 });
    const shown = selectDisplayedInput(
      replay,
      input(10, 0, 0, 100, -41),
      "applied",
    );
    expect(shown.input).toMatchObject({ stickX: 40, stickY: -20 });
  });

  it("applied mode treats missing backupErrorFlags as 0", () => {
    const replay = makeReplay({ familyVersion: 6 });
    const shown = selectDisplayedInput(
      replay,
      input(10, 0, 0, 50, 0),
      "applied",
    );
    expect(shown.input?.stickX).toBe(50);
  });

  it("raw mode flags processed frames of older files", () => {
    const replay = makeReplay({ familyVersion: 5 });
    const rec = input(10, 0, A_Z, 80, 0);
    expect(selectDisplayedInput(replay, rec, "raw")).toEqual({
      input: rec,
      note: "processed-source",
      cpuPadOnly: false,
      stickMax: 80,
    });
  });

  it("applied mode shows processed frames as-is without a note", () => {
    const replay = makeReplay({ familyVersion: 4 });
    const rec = input(10, 0, R, 80, 0);
    expect(selectDisplayedInput(replay, rec, "applied")).toEqual({
      input: rec,
      note: null,
      cpuPadOnly: false,
      stickMax: 80,
    });
  });

  it("on familyVersion 4-5, frame 0 and countdown frames are raw and frame 1 is processed", () => {
    const replay = makeReplay({ familyVersion: 5 });
    const raw0 = input(0, 0, R, 100, 0);
    const rawNeg = input(-3, 0, R, 100, 0);
    const proc1 = input(1, 0, R | A_Z, 80, 0);
    expect(selectDisplayedInput(replay, raw0, "raw").note).toBeNull();
    expect(selectDisplayedInput(replay, rawNeg, "raw").note).toBeNull();
    expect(selectDisplayedInput(replay, proc1, "raw").note).toBe(
      "processed-source",
    );
    expect(selectDisplayedInput(replay, proc1, "applied").input).toBe(proc1);
  });

  it("applied mode shows zeros and a locked note on raw countdown frames and frame 0", () => {
    const replay = makeReplay({ familyVersion: 6 });
    for (const frame of [-5, 0]) {
      const shown = selectDisplayedInput(
        replay,
        input(frame, 0, R | ButtonBit.B, 100, -100),
        "applied",
      );
      expect(shown.note).toBe("controls-locked");
      expect(shown.input).toMatchObject({
        frame,
        buttons: 0,
        stickX: 0,
        stickY: 0,
      });
    }
    // Frame 1 is the first controllable frame.
    expect(
      selectDisplayedInput(replay, input(1, 0, R, 100, 0), "applied").note,
    ).toBeNull();
  });

  it("locked frames are zero even on a port with Remix D-pad settings, and raw mode is unchanged", () => {
    const replay = makeReplay({ familyVersion: 6, dpadControl: 2 });
    const rec = input(0, 0, R, 100, 0);
    expect(selectDisplayedInput(replay, rec, "applied").note).toBe(
      "controls-locked",
    );
    expect(selectDisplayedInput(replay, rec, "raw").input).toBe(rec);
  });

  it("uses the raw stick range for raw values and the game range for applied ones", () => {
    const replay = makeReplay({ familyVersion: 6 });
    const rec = input(10, 0, 0, 127, 0);
    expect(selectDisplayedInput(replay, rec, "raw").stickMax).toBe(128);
    expect(selectDisplayedInput(replay, rec, "applied").stickMax).toBe(80);
    expect(
      selectDisplayedInput(
        makeReplay({ familyVersion: 5 }),
        input(10, 0, 0, 80, 0),
        "raw",
      ).stickMax,
    ).toBe(80);
  });

  it("applied mode falls back to raw with a note when DpadControl is set", () => {
    const replay = makeReplay({ familyVersion: 6, dpadControl: 2 });
    const rec = input(10, 0, R, 100, 0);
    expect(selectDisplayedInput(replay, rec, "applied")).toEqual({
      input: rec,
      note: "applied-unavailable",
      cpuPadOnly: false,
      stickMax: 128,
    });
  });

  it("applied mode falls back to raw with a note when DpadFunctions is set", () => {
    const replay = makeReplay({ familyVersion: 6, dpadFunctions: 1 });
    const rec = input(10, 0, R, 100, 0);
    expect(selectDisplayedInput(replay, rec, "applied").note).toBe(
      "applied-unavailable",
    );
  });

  it("only the port with the Dpad setting loses the applied view", () => {
    const replay = makeReplay({ familyVersion: 6, dpadControl: 1 });
    expect(isAppliedInputDerivable(replay, 0)).toBe(false);
    expect(isAppliedInputDerivable(replay, 1)).toBe(true);
    const shown = selectDisplayedInput(
      replay,
      input(10, 1, R, 100, 0),
      "applied",
    );
    expect(shown.note).toBeNull();
    expect(shown.input?.buttons).toBe(R | A_Z);
  });

  it("raw mode ignores Dpad settings", () => {
    const replay = makeReplay({ familyVersion: 6, dpadControl: 2 });
    expect(
      selectDisplayedInput(replay, input(10, 0, R, 100, 0), "raw").note,
    ).toBeNull();
  });

  it("marks raw CPU frames as pad-only in both modes", () => {
    const replay = makeReplay({
      familyVersion: 6,
      slotType: ["human", "cpu", "empty", "empty"],
    });
    const rec = input(10, 1, 0, 0, 0);
    expect(selectDisplayedInput(replay, rec, "raw").cpuPadOnly).toBe(true);
    expect(selectDisplayedInput(replay, rec, "applied").cpuPadOnly).toBe(true);
    expect(
      selectDisplayedInput(replay, input(10, 0, 0, 0, 0), "raw").cpuPadOnly,
    ).toBe(false);
  });

  it("does not mark processed CPU frames, which hold the AI output", () => {
    const replay = makeReplay({
      familyVersion: 5,
      slotType: ["human", "cpu", "empty", "empty"],
    });
    expect(
      selectDisplayedInput(replay, input(10, 1, A_Z, 10, 0), "raw").cpuPadOnly,
    ).toBe(false);
  });

  it("returns nothing for a missing frame", () => {
    const replay = makeReplay({ familyVersion: 6 });
    expect(selectDisplayedInput(replay, undefined, "applied")).toEqual({
      input: undefined,
      note: null,
      cpuPadOnly: false,
      stickMax: 80,
    });
  });

  it("treats non-smash64 files as raw", () => {
    const replay = makeReplay({ familyVersion: 0, gameFamily: "" });
    const shown = selectDisplayedInput(
      replay,
      input(10, 0, R, 100, 0),
      "applied",
    );
    expect(shown.input?.buttons).toBe(R | A_Z);
  });
});

describe("analysisInput", () => {
  it("clamps raw sticks to the game range", () => {
    const replay = makeReplay({ familyVersion: 6 });
    expect(analysisInput(replay, input(10, 0, 0, 110, -127))).toEqual({
      stickX: 80,
      stickY: -80,
      status: "ok",
    });
  });

  it("halves under the half-stick flag", () => {
    const replay = makeReplay({ familyVersion: 6, backupErrorFlags: 0x02 });
    expect(analysisInput(replay, input(10, 0, 0, 110, 0)).stickX).toBe(40);
  });

  it("uses processed frames as-is", () => {
    const replay = makeReplay({ familyVersion: 5 });
    expect(analysisInput(replay, input(10, 0, 0, 33, 7))).toEqual({
      stickX: 33,
      stickY: 7,
      status: "ok",
    });
  });

  it("is zero on control-locked frames", () => {
    const replay = makeReplay({ familyVersion: 6 });
    expect(analysisInput(replay, input(0, 0, 0, 100, 100))).toEqual({
      stickX: 0,
      stickY: 0,
      status: "ok",
    });
  });

  it("reports cpu and unavailable ports", () => {
    const cpu = makeReplay({
      familyVersion: 6,
      slotType: ["human", "cpu", "empty", "empty"],
    });
    expect(analysisInput(cpu, input(10, 1, 0, 0, 0)).status).toBe("cpu");
    const dpad = makeReplay({ familyVersion: 6, dpadFunctions: 3 });
    expect(analysisInput(dpad, input(10, 0, 0, 50, 0)).status).toBe(
      "unavailable",
    );
  });

  it("is neutral for a missing frame", () => {
    expect(analysisInput(makeReplay({ familyVersion: 6 }), undefined)).toEqual({
      stickX: 0,
      stickY: 0,
      status: "ok",
    });
  });
});

describe("rawCoverage", () => {
  it("is full for familyVersion 6+, partial for 4-5, none for 3 and below", () => {
    expect(rawCoverage(makeReplay({ familyVersion: 6 }))).toBe("full");
    expect(rawCoverage(makeReplay({ familyVersion: 5 }))).toBe("partial");
    expect(rawCoverage(makeReplay({ familyVersion: 4 }))).toBe("partial");
    expect(rawCoverage(makeReplay({ familyVersion: 3 }))).toBe("none");
    expect(rawCoverage(makeReplay({ familyVersion: 0 }))).toBe("none");
  });
});

describe("input view preference", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
  });

  it("defaults to raw", () => {
    expect(getStoredInputViewMode()).toBe("raw");
  });

  it("round-trips and ignores unknown stored values", () => {
    storeInputViewMode("applied");
    expect(getStoredInputViewMode()).toBe("applied");
    localStorage.setItem(INPUT_VIEW_STORAGE_KEY, "bogus");
    expect(getStoredInputViewMode()).toBe("raw");
  });
});
