import { describe, expect, it, vi } from "vitest";
import { installUpdate, type InstallSteps } from "./install";

function steps(overrides: Partial<InstallSteps> = {}) {
  const log: string[] = [];
  const record = (name: string) => () => {
    log.push(name);
    return Promise.resolve();
  };
  const all: InstallSteps = {
    blocker: () => undefined,
    confirm: async () => {
      log.push("confirm");
      return true;
    },
    block: () => {
      log.push("block");
      return () => log.push("unblock");
    },
    stopAnalysis: record("stopAnalysis"),
    saveAll: record("saveAll"),
    install: record("install"),
    resume: () => log.push("resume"),
    ...overrides,
  };
  return { all, log };
}

describe("installing an update", () => {
  it("saves everything after approval and before installing", async () => {
    const { all, log } = steps();
    await expect(installUpdate(all)).resolves.toBe("installing");
    expect(log).toEqual([
      "confirm",
      "block",
      "stopAnalysis",
      "saveAll",
      "install",
    ]);
  });

  it("aborts the install when a save fails", async () => {
    const install = vi.fn();
    const { all, log } = steps({
      saveAll: () => Promise.reject(new Error("disk full")),
      install,
    });
    await expect(installUpdate(all)).rejects.toThrow("disk full");
    expect(install).not.toHaveBeenCalled();
    expect(log).toEqual([
      "confirm",
      "block",
      "stopAnalysis",
      "resume",
      "unblock",
    ]);
  });

  it("resumes the app when the installer fails", async () => {
    const { all, log } = steps({
      install: () => Promise.reject(new Error("installer")),
    });
    await expect(installUpdate(all)).rejects.toThrow("installer");
    expect(log.slice(-2)).toEqual(["resume", "unblock"]);
  });

  it("does nothing without approval", async () => {
    const { all, log } = steps({ confirm: async () => false });
    await expect(installUpdate(all)).resolves.toBe("cancelled");
    expect(log).toEqual([]);
  });

  it("refuses to start over unsaved work, checked again after approval", async () => {
    const early = steps({ blocker: () => "draft" });
    await expect(installUpdate(early.all)).resolves.toBe("draft");
    expect(early.log).toEqual([]);
    let asked = 0;
    const late = steps({ blocker: () => (asked++ ? "importing" : undefined) });
    await expect(installUpdate(late.all)).resolves.toBe("importing");
    expect(late.log).toEqual(["confirm"]);
  });
});
