import { describe, expect, it } from "vitest";
import {
  activeLabels,
  agreementCount,
  agrees,
  clampFrame,
  firstUnlabelled,
  keyAction,
  type LabelLine,
  type QueueEntry,
} from "./reviewState.js";

const e = (id: string, verdict: string): QueueEntry =>
  ({ id, verdict }) as unknown as QueueEntry;
const L = (id: string, label: LabelLine["label"], ts = "t"): LabelLine => ({
  ts,
  type: "label",
  id,
  label,
});

describe("labels", () => {
  it("retraction clears and resume finds first unlabelled", () => {
    const entries = [e("a", "ok"), e("b", "desync"), e("c", "ok")];
    const lines: LabelLine[] = [
      L("a", "good"),
      L("b", "desync"),
      { ts: "t", type: "retract", id: "b" },
    ];
    const act = activeLabels(lines);
    expect(act.has("b")).toBe(false);
    expect(firstUnlabelled(entries, act)).toBe(1);
    expect(
      firstUnlabelled(
        entries,
        activeLabels([...lines, L("b", "unsure"), L("c", "skip")]),
      ),
    ).toBe(-1);
  });
  it("agreement", () => {
    expect(agrees("ok", "good")).toBe(true);
    expect(agrees("ok", "desync")).toBe(false);
    expect(agrees("suspect", "good")).toBe(false);
    expect(agrees("desync", "desync")).toBe(true);
    expect(agrees("ok", "unsure")).toBeNull();
    const entries = [e("a", "ok"), e("b", "desync"), e("c", "ok")];
    const act = activeLabels([
      L("a", "good"),
      L("b", "good"),
      L("c", "unsure"),
    ]);
    expect(agreementCount(entries, act)).toEqual({ agree: 1, compared: 2 });
  });
});

describe("keyAction", () => {
  it("maps shortcuts", () => {
    expect(keyAction({ key: "g" })).toEqual({ kind: "label", label: "good" });
    expect(keyAction({ key: "D" })).toEqual({ kind: "label", label: "desync" });
    expect(keyAction({ key: "u" })).toEqual({ kind: "label", label: "unsure" });
    expect(keyAction({ key: "s" })).toEqual({ kind: "label", label: "skip" });
  });
  it("is disabled while typing in a note", () => {
    for (const key of ["g", "d", "u", "s", "ArrowLeft", " "]) {
      expect(keyAction({ key, targetTag: "TEXTAREA" })).toBeNull();
      expect(keyAction({ key, targetTag: "input" })).toBeNull();
    }
  });
  it("arrows seek without clashing with label keys", () => {
    expect(keyAction({ key: "ArrowRight" })).toEqual({
      kind: "seek",
      delta: 300,
    });
    expect(keyAction({ key: "ArrowLeft", shiftKey: true })).toEqual({
      kind: "seek",
      delta: -1,
    });
    expect(keyAction({ key: "ArrowRight", targetIsScrubber: true })).toBeNull();
    expect(keyAction({ key: "g", ctrlKey: true })).toBeNull();
  });
  it("clamps frames", () => {
    expect(clampFrame(-5, 100)).toBe(0);
    expect(clampFrame(500, 100)).toBe(99);
  });
});
