import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { assertPublicKey, verifySignature } from "./signature";
import { disposableKey } from "./testSigning";

const data = Buffer.from("installer bytes");

describe("verifySignature", () => {
  const key = disposableKey();

  it("accepts a matching signature", () => {
    expect(() =>
      verifySignature(data, key.sign(data, "1.2.3"), key.publicKey, "1.2.3"),
    ).not.toThrow();
  });

  it("rejects tampering, another key and another version", () => {
    const signature = key.sign(data, "1.2.3");
    expect(() =>
      verifySignature(Buffer.from("other"), signature, key.publicKey, "1.2.3"),
    ).toThrow(/does not match/);
    expect(() =>
      verifySignature(data, signature, disposableKey().publicKey, "1.2.3"),
    ).toThrow(/different key/);
    expect(() =>
      verifySignature(data, signature, key.publicKey, "1.2.4"),
    ).toThrow(/version/);
    expect(() =>
      verifySignature(data, key.sign(data), key.publicKey, "1.2.3"),
    ).toThrow(/version/);
  });

  it("rejects an edited trusted comment", () => {
    const text = Buffer.from(key.sign(data, "1.2.3"), "base64")
      .toString()
      .replace("version:1.2.3", "version:9.9.9");
    expect(() =>
      verifySignature(
        data,
        Buffer.from(text).toString("base64"),
        key.publicKey,
        "9.9.9",
      ),
    ).toThrow(/trusted comment/);
  });

  it("rejects the committed placeholder and malformed input", () => {
    expect(() =>
      assertPublicKey("REPLACE_WITH_PROD_UPDATER_PUBLIC_KEY"),
    ).toThrow(/placeholder/);
    expect(() => assertPublicKey("bm90IGEga2V5")).toThrow(/public key/);
    expect(() => verifySignature(data, "", key.publicKey, "1.2.3")).toThrow(
      /signature/,
    );
  });
});

describe("verifySignature against the installed Tauri CLI", () => {
  const cli = resolve("node_modules/@tauri-apps/cli/tauri.js");
  let dir: string;
  const tauri = (...args: string[]) =>
    execFileSync(process.execPath, [cli, "signer", ...args], {
      // Never let the runner's own signing variables into a disposable run.
      env: { PATH: process.env.PATH },
      stdio: "pipe",
    });

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "rmgr-sign-"));
    for (const name of ["right", "wrong"])
      tauri("generate", "--ci", "-p", "disposable", "-w", join(dir, name));
    writeFileSync(join(dir, "app"), data);
    tauri(
      "sign",
      "-f",
      join(dir, "right"),
      "-p",
      "disposable",
      "--app-version",
      "0.3.0-dev.12",
      join(dir, "app"),
    );
  }, 60_000);
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("accepts the signed file and rejects a tampered file or wrong key", () => {
    const read = (name: string) => readFileSync(join(dir, name), "utf8");
    const signature = read("app.sig");
    const check = (bytes: Buffer, key: string) => () =>
      verifySignature(bytes, signature, read(key), "0.3.0-dev.12");
    expect(check(data, "right.pub")).not.toThrow();
    expect(check(Buffer.from("tampered"), "right.pub")).toThrow();
    expect(check(data, "wrong.pub")).toThrow();
  });
});
