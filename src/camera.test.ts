import { expect, it } from "vitest";
import { Camera } from "./camera";

it("keeps the tracked view visible and pointer mapping aligned when making space for stocks", () => {
  const camera = new Camera(1200, 600, { right: 120 });
  camera.showRect({ centerX: 0, centerY: 0, width: 800, height: 600 });
  expect(camera.worldToScreen(0, 0).x).toBe(540);
  expect(camera.screenToWorld(540, 300).x).toBe(0);
  camera.resize(840, 600, { right: 84 });
  expect(camera.worldToScreen(-400, 0).x).toBe(0);
  camera.resize(840, 600);
  expect(camera.worldToScreen(0, 0).x).toBe(420);
});

it("fits the view above stacked port cards and restores it on resize", () => {
  const camera = new Camera(800, 600, { bottom: 120 });
  camera.showRect({ centerX: 0, centerY: 0, width: 800, height: 600 });
  expect(camera.worldToScreen(0, 0)).toEqual({ x: 400, y: 240 });
  expect(camera.worldToScreen(0, -300).y).toBe(480);
  expect(camera.screenToWorld(400, 240).y).toBe(0);
  camera.resize(800, 600);
  expect(camera.worldToScreen(0, 0).y).toBe(300);
});
