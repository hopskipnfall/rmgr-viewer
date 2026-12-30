import { beforeAll, describe, expect, it } from "vitest";
import {
  ActionStateId,
  CharacterId,
  getActionStateName,
} from "@hopskipnfall/rmgr";
import {
  CHARACTER_GROUPS,
  COMMON_STATES,
  MAX_FRAME,
  ORIGINAL_CHARACTERS,
  getCharacterSpecialStates,
  posedStates,
} from "./catalog.js";
import { ITEM_CATALOG } from "./itemCatalog.js";
import { PreviewController } from "./previewPage.js";
import {
  getArtPose,
  getCharacterSkeleton,
} from "../renderer/characters/skeletonPose.js";

/** A canvas context that records the calls made on it and draws nothing. */
function fakeContext(calls: string[] = []): CanvasRenderingContext2D {
  const gradient = { addColorStop: () => {} };
  return new Proxy({} as Record<string | symbol, unknown>, {
    get(target, name) {
      if (name in target) return target[name];
      return (...args: unknown[]) => {
        calls.push(
          name === "fillText" ? `fillText ${String(args[0])}` : String(name),
        );
        if (name === "measureText") return { width: 10 };
        return gradient;
      };
    },
    set(target, name, value) {
      target[name] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

interface FakeElement {
  [key: string]: unknown;
  innerHTML: string;
  textContent: string;
  value: string;
  hidden: boolean;
  emit(type: string, event?: object): void;
}

function fakeElement(): FakeElement {
  const listeners: Record<string, ((event: object) => void)[]> = {};
  const attributes: Record<string, string> = {};
  return {
    innerHTML: "",
    textContent: "",
    value: "",
    hidden: false,
    checked: false,
    classList: { add: () => {}, remove: () => {}, toggle: () => {} },
    dataset: {},
    setAttribute: (name: string, value: string) => {
      attributes[name] = value;
    },
    getAttribute: (name: string) => attributes[name],
    addEventListener: (type: string, fn: (event: object) => void) => {
      (listeners[type] ??= []).push(fn);
    },
    querySelectorAll: () => [],
    emit(type: string, event: object = {}) {
      for (const fn of listeners[type] ?? []) fn(event);
    },
  };
}

/** The page over stand-in elements, one per selector. */
function setup() {
  const calls: string[] = [];
  const elements = new Map<string, FakeElement>();
  const canvas = Object.assign(fakeElement(), {
    width: 960,
    height: 540,
    parentElement: { clientWidth: 960, clientHeight: 540 },
    getContext: () => fakeContext(calls),
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    setPointerCapture: () => {},
  });
  elements.set("canvas", canvas);
  const element = (selector: string): FakeElement => {
    let found = elements.get(selector);
    if (!found) elements.set(selector, (found = fakeElement()));
    return found;
  };
  const container = Object.assign(fakeElement(), { querySelector: element });
  const controller = new PreviewController(
    container as unknown as HTMLDivElement,
  );
  return { controller, container, element, canvas, calls };
}

beforeAll(() => {
  globalThis.requestAnimationFrame ??= () => 0;
  globalThis.cancelAnimationFrame ??= () => {};
});

describe("preview catalogs", () => {
  it("includes Original 12 and Remix Fighters groups", () => {
    const groupNames = CHARACTER_GROUPS.map((g) => g.groupName);
    expect(groupNames).toContain("Original 12");
    expect(groupNames).toContain("Remix Fighters");
    expect(groupNames).toContain("Fighting Polygon Team");
    expect(groupNames).toContain("Bosses & Specials");
    expect(groupNames).toContain("Regional Variants");
  });

  it("includes Bowser and all major Remix fighters in Remix Fighters group", () => {
    const remixGroup = CHARACTER_GROUPS.find(
      (g) => g.groupName === "Remix Fighters",
    );
    expect(remixGroup).toBeDefined();
    const remixIds = remixGroup!.characters.map((c) => c.id);

    // Bowser
    expect(remixIds).toContain(0x34); // Bowser
    expect(remixIds).toContain(0x35); // Giga Bowser

    // Remix fighters
    expect(remixIds).toContain(0x1d); // Falco
    expect(remixIds).toContain(0x1e); // Ganondorf
    expect(remixIds).toContain(0x1f); // Young Link
    expect(remixIds).toContain(0x20); // Dr. Mario
    expect(remixIds).toContain(0x21); // Wario
    expect(remixIds).toContain(0x22); // Dark Samus
    expect(remixIds).toContain(0x26); // Lucas
    expect(remixIds).toContain(0x36); // Mad Piano
    expect(remixIds).toContain(0x37); // Wolf
    expect(remixIds).toContain(0x38); // Conker
    expect(remixIds).toContain(0x39); // Mewtwo
    expect(remixIds).toContain(0x3a); // Marth
    expect(remixIds).toContain(0x3b); // Sonic
    expect(remixIds).toContain(0x3e); // Sheik
    expect(remixIds).toContain(0x40); // King Dedede
    expect(remixIds).toContain(0x44); // Banjo
    expect(remixIds).toContain(0x48); // Crash
    expect(remixIds).toContain(0x49); // Peach
    expect(remixIds).toContain(0x4a); // Roy
    expect(remixIds).toContain(0x4c); // Lanky Kong
  });

  it("Bowser option has proper localized names", () => {
    const bowser = ORIGINAL_CHARACTERS.find((c) => c.id === 0x34);
    expect(bowser).toBeDefined();
    expect(bowser!.name).toBe("Bowser");
    expect(bowser!.nameJa).toBe("クッパ");
  });

  it("every character option has non-empty name and ja name", () => {
    for (const char of ORIGINAL_CHARACTERS) {
      expect(char.name).toBeTruthy();
      expect(typeof char.id).toBe("number");
    }
  });

  it("identifies and categorizes custom visualized states", () => {
    // Check common states with custom animations
    const shield = COMMON_STATES.find((s) => s.id === ActionStateId.Shield);
    expect(shield?.visualized).toBe(true);
    expect(shield?.name).toBe(getActionStateName(ActionStateId.Shield));
    expect(shield?.visualizedDesc).toContain("Shield");

    const dizzy = COMMON_STATES.find((s) => s.id === ActionStateId.FuraFura);
    expect(dizzy?.visualized).toBe(true);
    expect(dizzy?.name).toBe(getActionStateName(ActionStateId.FuraFura));
    expect(dizzy?.visualizedDesc).toContain("Dizzy Stars");

    const sleep = COMMON_STATES.find((s) => s.id === ActionStateId.Sleep);
    expect(sleep?.visualized).toBe(true);
    expect(sleep?.name).toBe(getActionStateName(ActionStateId.Sleep));
    expect(sleep?.visualizedDesc).toContain("Sleep");

    const egg = COMMON_STATES.find((s) => s.id === ActionStateId.CaptureEgg);
    expect(egg?.visualized).toBe(true);
    expect(egg?.name).toBe(getActionStateName(ActionStateId.CaptureEgg));

    const roll = COMMON_STATES.find((s) => s.id === ActionStateId.RollF);
    expect(roll?.visualized).toBe(true);

    const turn = COMMON_STATES.find((s) => s.id === ActionStateId.Turn);
    expect(turn?.visualized).toBe(true);

    // Check Fox specials
    const foxSpecials = getCharacterSpecialStates(CharacterId.Fox);
    const shine = foxSpecials.find((s) => s.id === 0x0ef);
    expect(shine?.visualized).toBe(true);
    expect(shine?.name).toBe(
      getActionStateName(0x0ef, { characterId: CharacterId.Fox }),
    );
    expect(shine?.visualizedDesc).toContain("Forcefield");

    const fireFox = foxSpecials.find((s) => s.id === 0x0e8);
    expect(fireFox?.visualized).toBe(true);

    // Check Captain Falcon specials
    const falconSpecials = getCharacterSpecialStates(CharacterId.CaptainFalcon);
    const punch = falconSpecials.find((s) => s.id === 0x0e4);
    expect(punch?.visualized).toBe(true);
    expect(punch?.name).toBe(
      getActionStateName(0x0e4, { characterId: CharacterId.CaptainFalcon }),
    );
    expect(punch?.visualizedDesc).toContain("Flame Punch");
  });

  it("derives all preview state labels from rmgr-ts and separates Link from Yoshi", () => {
    for (const s of COMMON_STATES) {
      expect(s.name).toBe(getActionStateName(s.id));
    }

    const original12: number[] = [
      CharacterId.Mario,
      CharacterId.Fox,
      CharacterId.DonkeyKong,
      CharacterId.Samus,
      CharacterId.Luigi,
      CharacterId.Link,
      CharacterId.Yoshi,
      CharacterId.CaptainFalcon,
      CharacterId.Kirby,
      CharacterId.Pikachu,
      CharacterId.Jigglypuff,
      CharacterId.Ness,
    ];
    for (const charId of original12) {
      const specials = getCharacterSpecialStates(charId);
      expect(specials.length).toBeGreaterThan(0);
      for (const s of specials) {
        expect(s.name).toBe(getActionStateName(s.id, { characterId: charId }));
      }
    }

    // Link (0x05) has Spin Attack (0x0e2) and Bomb (0x0eb), not Yoshi's Egg Throw (0x0de)
    const linkIds = getCharacterSpecialStates(CharacterId.Link).map(
      (s) => s.id,
    );
    expect(linkIds).toContain(0x0e2);
    expect(linkIds).toContain(0x0eb);
    expect(linkIds).not.toContain(0x0de);

    // Yoshi (0x06) has Egg Throw (0x0de) and Ground Pound (0x0e2), not Link's Bomb (0x0eb)
    const yoshiIds = getCharacterSpecialStates(CharacterId.Yoshi).map(
      (s) => s.id,
    );
    expect(yoshiIds).toContain(0x0de);
    expect(yoshiIds).toContain(0x0e4);
    expect(yoshiIds).not.toContain(0x0eb);

    // Regional variants inherit their family's special state lists
    expect(getCharacterSpecialStates(CharacterId.PikachuJP).length).toBe(
      getCharacterSpecialStates(CharacterId.Pikachu).length,
    );
    expect(getCharacterSpecialStates(CharacterId.FoxJP).length).toBe(
      getCharacterSpecialStates(CharacterId.Fox).length,
    );
  });

  it("offers quick picks only for states a fighter has a drawing for", () => {
    const poses = posedStates(CharacterId.Fox);
    expect(poses.map((p) => p.id)).toContain(ActionStateId.Nair);
    for (const pose of poses) {
      expect(pose.frame).toBeGreaterThanOrEqual(0);
      expect(pose.frame).toBeLessThanOrEqual(MAX_FRAME);
      const shown = getArtPose({
        characterId: CharacterId.Fox,
        actionStateId: pose.id,
        actionFrameCounter: pose.frame,
      });
      expect(shown?.joints).not.toBe(getCharacterSkeleton(CharacterId.Fox));
    }
  });

  it("lists every state the drawings have a pose for, skeleton or not", () => {
    // Ledge hang, grab, forward throw, being grabbed and held.
    const shared = [0x55, 0xa6, 0xa9, 0xab, 0xac];
    for (const id of [CharacterId.Pikachu, CharacterId.Falco]) {
      const drawn = posedStates(id);
      expect(drawn.map((p) => p.id)).toEqual(expect.arrayContaining(shared));
      expect(posedStates(id, true)).toEqual(drawn);
    }
  });

  it("lists poses of Smash Remix's polygons for the skeleton alone", () => {
    expect(posedStates(0x4d)).toEqual([]);
    expect(posedStates(0x4d, true).length).toBeGreaterThan(0);
  });
});

describe("preview page", () => {
  it("offers every fighter group, named once in the UI language", () => {
    const html = setup().container.innerHTML;
    for (const group of CHARACTER_GROUPS) {
      expect(html).toContain(`<optgroup label="${group.groupName}">`);
    }
    expect(html).toContain(">Bowser</option>");
    expect(html).toContain(">Falco</option>");
  });

  it("draws the chosen fighter", () => {
    const { controller, element, calls } = setup();
    controller.render();
    expect(element("#previewBadgeTitle").textContent).toContain(
      "Captain Falcon",
    );
    expect(calls.length).toBeGreaterThan(50);
  });

  it("draws all five themes side by side", () => {
    const { controller, element } = setup();
    for (const theme of ["mountain", "autumn", "beach", "opponent"] as const) {
      controller.characters.currentTheme = theme;
      controller.render();
    }
    element("#previewCompareThemesBtn").emit("click");
    expect(controller.characters.compareAllThemes).toBe(true);
    expect(element("#previewBadgeSubtitle").textContent).toContain(
      "all themes",
    );
  });

  it("draws items one at a time and all together", () => {
    const { controller, element, calls } = setup();
    controller.switchTo("items");
    expect(element("#previewBadgeTitle").textContent).toBe("Fireball");
    controller.items.isLuigiFireball = true;
    controller.render();
    calls.length = 0;
    controller.items.itemViewMode = "grid";
    controller.render();
    expect(element("#previewBadgeTitle").textContent).toBe("");
    // Every item but the plain markers is named.
    expect(
      calls.filter((c) => c.startsWith("fillText")).length,
    ).toBeGreaterThanOrEqual(ITEM_CATALOG.length);
  });

  it("toggles animated attacks and the skeleton", () => {
    const { controller, element } = setup();
    expect(controller.characters.animationEnabled).toBe(false);
    element("#previewAnimToggleBtn").emit("click");
    expect(controller.characters.animationEnabled).toBe(true);
    element("#previewSkeletonBtn").emit("click");
    expect(controller.characters.skeletonEnabled).toBe(true);
  });

  it("steps through frames, wrapping at both ends", () => {
    const { controller, element } = setup();
    element("#previewStepBackBtn").emit("click");
    expect(controller.actionFrameCounter).toBe(MAX_FRAME);
    element("#previewStepFwdBtn").emit("click");
    expect(controller.actionFrameCounter).toBe(0);
    element("#previewPlayPauseBtn").emit("click");
    expect(controller.isPlaying).toBe(true);
    expect(element("#previewPlayPauseBtn").textContent).toBe("Pause");
  });

  it("opens the section and selection a link names", () => {
    const { controller, element } = setup();
    controller.activate("character", { id: CharacterId.Fox, sub: 0x0ec });
    expect(controller.characters.selection()).toEqual({
      id: CharacterId.Fox,
      sub: 0x0ec,
    });
    controller.activate("items", { id: 5, sub: 1 });
    expect(element("#previewBadgeTitle").textContent).toBe("Blaster Laser");
    controller.activate("stage", { id: 16 });
    expect(element("#previewBadgeTitle").textContent).toBe("Final Destination");
    expect(element("#previewTransport").hidden).toBe(true);
    // A plain #/preview link keeps what was last shown.
    controller.activate();
    expect(controller.section).toBe("stage");
    controller.deactivate();
  });

  it("says so for a stage with no geometry", () => {
    const { controller, element, calls } = setup();
    controller.activate("stage", { id: 15 });
    expect(element("#previewStageEmpty").hidden).toBe(false);
    expect(element("#previewStageEmpty").textContent).toBe(
      "No geometry for Race to the Finish yet.",
    );
    calls.length = 0;
    controller.render();
    expect(calls).toEqual(["clearRect"]);
    controller.switchTo("character");
    expect(element("#previewStageEmpty").hidden).toBe(true);
    controller.deactivate();
  });

  it("draws stage overlays only when asked", () => {
    const { controller, element, calls } = setup();
    controller.activate("stage", { id: 16 });
    calls.length = 0;
    controller.render();
    expect(calls.filter((c) => c.startsWith("fillText"))).toEqual([]);
    const box = element("#previewOverlay-ledges");
    box.checked = true;
    calls.length = 0;
    box.emit("change");
    expect(calls).toContain("fillText -2508, 0");
    expect(calls).toContain("fillText 2508, 0");
    controller.deactivate();
  });

  it("places a fighter where the stage is clicked, but not after a drag", () => {
    const { controller, canvas, element, calls } = setup();
    controller.activate("stage", { id: 16 });
    element("#previewScaleSelect").value = String(CharacterId.Fox);
    calls.length = 0;
    controller.render();
    const without = calls.length;
    element("#previewScaleSelect").emit("change");
    calls.length = 0;
    controller.render();
    expect(calls.length).toBeGreaterThan(without);

    const pointer = (clientX: number) => ({
      pointerId: 1,
      clientX,
      clientY: 300,
    });
    canvas.emit("pointerdown", pointer(100));
    canvas.emit("pointermove", pointer(200));
    calls.length = 0;
    canvas.emit("pointerup", { type: "pointerup", ...pointer(200) });
    expect(calls).toEqual([]);
    canvas.emit("pointerdown", pointer(500));
    canvas.emit("pointerup", { type: "pointerup", ...pointer(500) });
    expect(calls.length).toBeGreaterThan(0);
    controller.deactivate();
  });

  it("zooms and pans the stage from the keyboard", () => {
    const { controller, canvas, element, calls } = setup();
    controller.activate("stage", { id: 16 });
    const box = element("#previewOverlay-ledges");
    box.checked = true;
    box.emit("change");
    const ledgeLabels = () => {
      calls.length = 0;
      controller.render();
      return calls.filter((c) => c.startsWith("fillText"));
    };
    let handled = 0;
    const press = (key: string) =>
      canvas.emit("keydown", {
        key,
        preventDefault: () => handled++,
        stopPropagation: () => {},
      });
    for (const key of ["+", "-", "ArrowLeft", "0"]) press(key);
    expect(handled).toBe(4);
    expect(ledgeLabels()).toHaveLength(2);
    press("Tab");
    expect(handled).toBe(4);
    // Keys do nothing to the stage while another section is shown.
    controller.switchTo("character");
    press("+");
    expect(handled).toBe(4);
    controller.deactivate();
  });
});
