/* global Buffer */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { createServer, resolveReplayPath } from "./server.mjs";

let dir, srv, port, cfg;
const SESSION = "66e17b850202";

function req(method, p, body) {
  return new Promise((resolve, reject) => {
    const r = http.request(
      {
        host: "127.0.0.1",
        port,
        method,
        path: p,
        headers: body ? { "Content-Type": "application/json" } : {},
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () =>
          resolve({
            status: res.statusCode,
            text: Buffer.concat(chunks).toString("utf8"),
          }),
        );
      },
    );
    r.on("error", reject);
    if (body) r.write(typeof body === "string" ? body : JSON.stringify(body));
    r.end();
  });
}

beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "reviewsrv-"));
  fs.mkdirSync(path.join(dir, "full-out", SESSION), { recursive: true });
  fs.writeFileSync(path.join(dir, "full-out", SESSION, "a-1.rmgr"), "RMGRDATA");
  fs.mkdirSync(path.join(dir, "secret"));
  fs.writeFileSync(path.join(dir, "secret", "x.rmgr"), "SECRET");
  fs.symlinkSync(
    path.join(dir, "secret", "x.rmgr"),
    path.join(dir, "full-out", SESSION, "evil.rmgr"),
  );
  fs.mkdirSync(path.join(dir, "dist"));
  fs.writeFileSync(
    path.join(dir, "dist", "review.html"),
    "<html>review</html>",
  );
  fs.mkdirSync(path.join(dir, "labels"));
  fs.writeFileSync(
    path.join(dir, "labels", "queue.json"),
    JSON.stringify({
      version: "batch-9",
      entries: [
        {
          id: `full-out/${SESSION}/a-1.rmgr`,
          session: SESSION,
          match: 1,
          file: "a-1.rmgr",
          verdict: "ok",
          reason_codes: [],
        },
      ],
    }),
  );
  cfg = {
    port: 0,
    handoff: dir,
    labelsFile: path.join(dir, "labels", "scratch-labels.jsonl"),
    queueFile: path.join(dir, "labels", "queue.json"),
    distDir: path.join(dir, "dist"),
  };
  srv = createServer(cfg);
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  port = srv.address().port;
});
afterAll(() => {
  srv.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("replay serving", () => {
  it("serves an allowed replay", async () => {
    const r = await req("GET", `/replay/full-out/${SESSION}/a-1.rmgr`);
    expect(r.status).toBe(200);
    expect(r.text).toBe("RMGRDATA");
  });
  it("rejects traversal, encoded traversal, other roots, symlink escapes", async () => {
    for (const p of [
      `/replay/full-out/${SESSION}/..%2f..%2fsecret%2fx.rmgr`,
      `/replay/full-out/${SESSION}/../../secret/x.rmgr`,
      `/replay/full-out/..%2fsecret/x.rmgr`,
      `/replay/full-out/%2e%2e/secret/x.rmgr`,
      `/replay/secret/${SESSION}/x.rmgr`,
      `/replay/round3-out/${SESSION}/a-1.rmgr`,
      `/replay/full-out/${SESSION}/evil.rmgr`,
      `/replay/full-out/${SESSION}/a-1.txt`,
      `/replay/full-out/${SESSION}`,
      `/replay/%00`,
    ]) {
      const r = await req("GET", p);
      expect(r.status, p).toBe(404);
      expect(r.text).not.toContain("SECRET");
    }
    expect(
      resolveReplayPath(dir, `/full-out/${SESSION}/..%2fa-1.rmgr`),
    ).toBeNull();
  });
  it("does not serve files outside dist", async () => {
    expect((await req("GET", "/..%2fsecret%2fx.rmgr")).status).toBe(404);
    expect((await req("GET", "/../secret/x.rmgr")).status).toBe(404);
    expect((await req("GET", "/")).text).toContain("review");
  });
});

describe("labels", () => {
  const id = `full-out/${SESSION}/a-1.rmgr`;
  it("appends labels and retractions, validating input", async () => {
    expect(
      (
        await req("POST", "/label", {
          type: "label",
          id: "nope",
          label: "good",
        })
      ).status,
    ).toBe(400);
    expect(
      (await req("POST", "/label", { type: "label", id, label: "maybe" }))
        .status,
    ).toBe(400);
    expect(
      (
        await req("POST", "/label", {
          type: "label",
          id,
          label: "desync",
          desync_frame: -3,
        })
      ).status,
    ).toBe(400);
    expect((await req("POST", "/label", "{not json")).status).toBe(400);
    expect(fs.existsSync(cfg.labelsFile)).toBe(false);
    const r = await req("POST", "/label", {
      type: "label",
      id,
      label: "desync",
      desync_frame: 2086,
      note: "日本語 note",
    });
    expect(r.status).toBe(200);
    const g = await req("POST", "/label", {
      type: "label",
      id,
      label: "good",
      desync_frame: 5,
    });
    expect(JSON.parse(g.text).line.desync_frame).toBeNull();
    expect((await req("POST", "/label", { type: "retract", id })).status).toBe(
      200,
    );
    const rows = fs
      .readFileSync(cfg.labelsFile, "utf8")
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l));
    expect(rows.map((x) => x.type)).toEqual(["label", "label", "retract"]);
    expect(rows[0]).toMatchObject({
      session: SESSION,
      match: 1,
      file: "a-1.rmgr",
      label: "desync",
      desync_frame: 2086,
      note: "日本語 note",
      checker_verdict: "ok",
      queue_version: "batch-9",
    });
    expect(typeof rows[0].ts).toBe("string");
    const api = JSON.parse((await req("GET", "/api/labels")).text);
    expect(api.lines).toHaveLength(3);
  });
});
