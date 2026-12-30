import { expect, it } from "vitest";
import { Camera } from "./camera";

it("keeps the tracked view visible and pointer mapping aligned when making space for stocks", () => {
  const camera = new Camera(1200, 600, 60);
  camera.showRect({ centerX: 0, centerY: 0, width: 800, height: 600 });
  expect(camera.worldToScreen(0, 0).x).toBe(540);
  expect(camera.screenToWorld(540, 300).x).toBe(0);
  camera.resize(840, 600, 42);
  expect(camera.worldToScreen(-400, 0).x).toBe(0);
  camera.resize(840, 600);
  expect(camera.worldToScreen(0, 0).x).toBe(420);
});
