import { StageId, type Frame } from "@hopskipnfall/rmgr";
import { describe, expect, it, vi } from "vitest";
import { Camera } from "../../camera.js";
import { characterSize } from "../../../packages/smash-analysis/src/index.js";
import { StageRenderer } from "../../renderer.js";
import { platformPalette } from "../common/platformPalette.js";
import { drawBlastZone } from "../stage/hazards.js";
import { drawPlatform } from "../stage/stageGeometry.js";
import {
  computeMagnifier,
  drawMagnifier,
  LENS_SPAN,
  lensPatch,
  type MagnifierFighter,
} from "./magnifier.js";

/** A camera showing the game's picture, `zoom` canvas pixels per game pixel. */
function view(width = 300, height = 220, worldHeight = 4400, centerY = 0) {
  const camera = new Camera(width, height);
  camera.showRect({
    centerX: 0,
    centerY,
    width: (worldHeight * 15) / 11,
    height: worldHeight,
  });
  return camera;
}

/** Mario, standing wherever it's put. */
function fighter(
  positionX: number,
  positionY: number,
  extra: Partial<MagnifierFighter> = {},
): MagnifierFighter {
  return {
    positionX,
    positionY,
    characterId: 0x00,
    actionStateId: 0x0a,
    stocksRemaining: 3,
    ...extra,
  };
}

// The default view is 6000 wide and 4400 tall: 0.05 pixels per world unit, so
// the bubble's scale is 100/3 * 0.05 = 5/3.
const bubble = (f: MagnifierFighter, camera = view()) =>
  computeMagnifier(camera, 300, 220, f);

describe("magnifying glass", () => {
  it("appears once the point above the feet is 250 units past the edge", () => {
    // Level with the view's centre, so the pull is straight sideways.
    expect(bubble(fighter(3249, -250))).toBeNull();
    expect(bubble(fighter(3251, -250))).not.toBeNull();
    expect(bubble(fighter(-3251, -250))).not.toBeNull();
    // Vertically: 2200 to the edge, plus the offset.
    expect(bubble(fighter(0, 2199))).toBeNull();
    expect(bubble(fighter(0, 2201))).not.toBeNull();
  });

  it("uses the character's own camera offset", () => {
    // Pikachu's is 150, so the same spot is already out.
    const at = (characterId: number) =>
      bubble(fighter(3200, -150, { characterId }));
    expect(at(0x09)).not.toBeNull();
    expect(at(0x00)).toBeNull();
  });

  it("sits where the ray to the fighter meets the inset edges", () => {
    const s = 5 / 3;
    const right = bubble(fighter(5000, -300))!;
    expect(right.x).toBeCloseTo(300 - (20 * s + 5));
    expect(right.y).toBeCloseTo(110);
    expect(right.angle).toBeCloseTo(0);
    expect(right.radius).toBeCloseTo(11 * s);
    expect(right.innerRadius).toBeCloseTo(9 * s);
    expect(right.tip).toBeCloseTo(20 * s);

    const left = bubble(fighter(-5000, -300))!;
    expect(left.x).toBeCloseTo(20 * s + 5);

    // Straight up and down (x = 0).
    const top = bubble(fighter(0, 4000))!;
    expect(top.x).toBeCloseTo(150);
    expect(top.y).toBeCloseTo(20 * s);
    expect(top.angle).toBeCloseTo(-Math.PI / 2);
    expect(bubble(fighter(0, -4000))!.y).toBeCloseTo(220 - 20 * s);

    // Into a corner: it stays on whichever edge the ray reaches first.
    const corner = bubble(fighter(6000, 5000))!;
    expect(corner.y).toBeCloseTo(20 * s);
    expect(corner.x).toBeLessThan(300 - (20 * s + 5));
    expect((corner.x - 150) / (110 - corner.y)).toBeCloseTo(6000 / 5300);
  });

  it("shrinks as the camera backs away, and never grows past 3", () => {
    const radiusAt = (worldHeight: number) =>
      bubble(fighter(20000, 0), view(300, 220, worldHeight))!.radius;
    expect(radiusAt(1000)).toBeCloseTo(33);
    expect(radiusAt(2200)).toBeCloseTo(33);
    expect(radiusAt(4400)).toBeCloseTo((11 * 5) / 3);
    expect(radiusAt(8800)).toBeCloseTo((11 * 5) / 6);
  });

  it("leaves alone a fighter visible in a wide canvas's margins", () => {
    // Outside the 15:11 picture, inside a 600x220 canvas.
    const spot = fighter(4000, -250);
    expect(bubble(spot)).not.toBeNull();
    expect(computeMagnifier(view(600, 220), 600, 220, spot)).toBeNull();
  });

  it("follows the camera when it's locked and zoomed", () => {
    const camera = view();
    const spot = fighter(2500, -250);
    expect(bubble(spot, camera)).toBeNull();
    camera.lockView();
    camera.zoomAtScreenPoint(2, 150, 110);
    expect(bubble(spot, camera)).not.toBeNull();
  });

  it("is not shown for dead, reviving, entering or invisible fighters", () => {
    const off = (extra: Partial<MagnifierFighter>) =>
      bubble(fighter(9000, 0, extra));
    for (const actionStateId of [0x00, 0x03, 0x04, 0x05, 0x07, 0x09, 0xb2]) {
      expect(off({ actionStateId })).toBeNull();
    }
    expect(off({ stocksRemaining: -1 })).toBeNull();
    expect(off({})).not.toBeNull();
  });

  it("centres the window on the fighter's body", () => {
    const layout = bubble(fighter(5000, -300))!;
    expect(layout.lensX).toBe(5000);
    expect(layout.lensY).toBe(-300 + characterSize(0x00).height / 2);
  });
});

describe("the background inside the magnifying glass", () => {
  const patch = (x: number, y: number, camera = view()) =>
    lensPatch(
      camera,
      300,
      220,
      computeMagnifier(camera, 300, 220, fighter(x, y))!,
    );

  it("is the nearest part of the picture, on every edge", () => {
    const side = 0.3 * 220;
    expect(patch(-5000, 0)).toMatchObject({ x: 0, side });
    expect(patch(5000, 0)).toMatchObject({ x: 300 - side, side });
    expect(patch(0, 4000)).toMatchObject({ y: 0, side });
    expect(patch(0, -4000)).toMatchObject({ y: 220 - side, side });
  });

  it("follows the fighter along the edge", () => {
    expect(patch(5000, 0).y).toBeLessThan(patch(5000, -1000).y);
    expect(patch(-500, 4000).x).toBeLessThan(patch(500, 4000).x);
  });

  it("covers the window's span when the camera is far out", () => {
    const camera = view(300, 220, 44000);
    expect(patch(0, 30000, camera).side).toBeCloseTo(
      camera.worldLengthToScreen(LENS_SPAN),
    );
  });
});

describe("the blast line", () => {
  /** The strokes made: colour, width, dash and alpha-bearing fill alike. */
  function strokes(bold?: boolean) {
    const made: string[] = [];
    let dash: number[] = [];
    const ctx = new Proxy({} as Record<string | symbol, unknown>, {
      get(target, name) {
        if (name in target) return target[name];
        if (name === "setLineDash") return (d: number[]) => (dash = d);
        if (name === "stroke")
          return () =>
            made.push(`${target.strokeStyle} ${target.lineWidth} ${dash}`);
        return () => ({ addColorStop: () => {} });
      },
    });
    drawBlastZone(
      ctx as unknown as CanvasRenderingContext2D,
      { width: 66, height: 66 } as HTMLCanvasElement,
      view(),
      StageId.DreamLand,
      bold,
    );
    return made;
  }

  it("is solid, opaque and edged inside a bubble", () => {
    expect(strokes(true)).toEqual(["#ffffff 6 ", "#f5101c 3 "]);
  });

  it("is unchanged in the main view", () => {
    expect(strokes()).toEqual(strokes(false));
    expect(strokes()[0]).toBe("rgba(255, 60, 40, 0.4) 1.5 8,6");
  });
});

describe("the view inside the magnifying glass", () => {
  /** A renderer on a canvas that records what's drawn, with spies on the parts. */
  function setup(magnifier: boolean) {
    const log: string[] = [];
    const gradient = { addColorStop: () => {} };
    const ctx = new Proxy({} as Record<string | symbol, unknown>, {
      get(target, name) {
        if (name in target) return target[name];
        return (...args: unknown[]) => {
          log.push(`${String(name)} ${JSON.stringify(args)}`);
          return name === "measureText" ? { width: 10 } : gradient;
        };
      },
    });
    const canvas = { width: 300, height: 220, getContext: () => ctx };
    const renderer = new StageRenderer(canvas as unknown as HTMLCanvasElement);
    renderer.setMagnifierEnabled(magnifier);
    const spy = (name: string) =>
      vi.spyOn(renderer as unknown as Record<string, () => void>, name);
    return {
      renderer,
      canvas,
      log,
      players: spy("drawPlayer"),
      blastZone: spy("drawBlastZone"),
      magnifiers: spy("drawMagnifiers"),
      flashes: spy("drawDeathDirectionFlashes"),
      render(...positions: number[]) {
        const ports = Object.fromEntries(
          positions.map((positionX, port) => [
            port,
            {
              state: {
                ...fighter(positionX, 0),
                facingDirection: 1,
                damagePercent: 50,
                actionFrameCounter: 0,
                jumpsRemaining: 1,
              },
            },
          ]),
        );
        const frame = { frame: 0, ports, items: [] } as unknown as Frame;
        renderer.render(view(), frame, StageId.DreamLand, null, 0);
      },
    };
  }

  const text = (log: string[]) =>
    log.filter((call) => /^(fill|stroke)Text/.test(call));

  it("draws the blast zone and the other fighters, but no labels or HUD", () => {
    const off = setup(false);
    off.render(0, 5000);
    const on = setup(true);
    on.render(0, 5000);

    // Once for the main view, once through the lens.
    expect(on.blastZone).toHaveBeenCalledTimes(2);
    const lensPlayers = on.players.mock.calls.slice(2) as unknown[][];
    expect(lensPlayers.map((args) => args[1])).toEqual([0, 1]);
    expect(lensPlayers.every((args) => args.at(-1) === true)).toBe(true);
    expect(on.flashes).toHaveBeenCalledTimes(1);
    expect(text(on.log).length).toBeGreaterThan(0);
    expect(text(on.log)).toEqual(text(off.log));
    // The canvas the helpers see is the real one again.
    expect((on.renderer as unknown as { canvas: unknown }).canvas).toBe(
      on.canvas,
    );
  });

  it("draws the blast line boldly, only inside the bubble", () => {
    const on = setup(true);
    on.render(0, 5000);
    expect(
      (on.blastZone.mock.calls as unknown[][]).map((args) => args[2]),
    ).toEqual([false, true]);
  });

  it("doesn't put bubbles inside bubbles", () => {
    const on = setup(true);
    on.render(-5000, 5000);
    expect(on.magnifiers).toHaveBeenCalledTimes(1);
    expect(on.blastZone).toHaveBeenCalledTimes(3);
  });

  it("leaves the main view as it was", () => {
    const off = setup(false);
    off.render(0, 5000);
    const on = setup(true);
    on.render(0, 5000);
    // The bubble is only added after everything the main view draws.
    expect(on.log.slice(0, off.log.length)).toEqual(off.log);
    expect(on.log.length).toBeGreaterThan(off.log.length);

    const still = setup(true);
    still.render(0, 500);
    const plain = setup(false);
    plain.render(0, 500);
    expect(still.log).toEqual(plain.log);
    expect(still.blastZone).toHaveBeenCalledTimes(1);
  });
});

describe("the bubble's material", () => {
  /** The colours a drawing puts in gradients, fills and strokes. */
  function colours(draw: (ctx: CanvasRenderingContext2D) => void) {
    const stops: string[] = [];
    const painted: string[] = [];
    const gradient = {
      addColorStop: (_: number, colour: string) => stops.push(colour),
    };
    const ctx = new Proxy({} as Record<string | symbol, unknown>, {
      get(target, name) {
        if (name in target) return target[name];
        if (name === "createLinearGradient") return () => gradient;
        if (name === "fill") return () => painted.push(`${target.fillStyle}`);
        if (name === "stroke")
          return () => painted.push(`${target.strokeStyle}`);
        return () => {};
      },
    });
    draw(ctx as unknown as CanvasRenderingContext2D);
    return { stops, painted };
  }

  it.each(["grid", "mountain", "beach", "autumn"] as const)(
    "is the %s platforms', with the player's colour added",
    (theme) => {
      for (const isLight of [false, true]) {
        const palette = platformPalette(theme, isLight);
        const platform = colours((ctx) =>
          drawPlatform(
            ctx,
            view(),
            { kind: "ground", leftX: -100, rightX: 100, y: 0 },
            theme,
            isLight,
          ),
        );
        const ring = colours((ctx) =>
          drawMagnifier(
            ctx,
            bubble(fighter(5000, 0))!,
            { theme, isLight, playerColor: "#123456" },
            () => {},
          ),
        );
        expect(ring.stops).toEqual(platform.stops);
        expect(platform.painted).toContain(palette.core);
        expect(ring.painted).toContain(palette.core);
        expect(ring.painted).toContain("#123456");
      }
    },
  );
});
