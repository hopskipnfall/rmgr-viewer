/* global process, console, Buffer, URL */
// Review-queue server: serves the built viewer (dist/), read-only .rmgr files
// from an allow-list of folders, the queue JSON, and an append-only label log.
// No dependencies. Bound to 127.0.0.1 only.
//
//   REVIEW_BUILD=1 npm run build && node review-server/server.mjs
//   env: PORT (8790), HANDOFF_DIR, LABELS_FILE, QUEUE_FILE, DIST_DIR
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ALLOWED_ROOTS = ["full-out", "round4-out"];
const LABELS = new Set(["good", "desync", "unsure", "skip"]);
const MAX_BODY = 16 * 1024;
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".rmgr": "application/octet-stream",
};

export function loadConfig(env = process.env) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const handoff = env.HANDOFF_DIR;
  if (!handoff)
    throw new Error("HANDOFF_DIR must point at the conversion output folder");
  return {
    port: Number(env.PORT ?? 8790),
    handoff,
    labelsFile: env.LABELS_FILE ?? path.join(handoff, "labels", "labels.jsonl"),
    queueFile:
      env.QUEUE_FILE ?? path.join(handoff, "labels", "queue-current.json"),
    distDir: env.DIST_DIR ?? path.join(here, "..", "dist"),
  };
}

/** Resolve /replay/<root>/<session>/<file> to a real path inside an allowed root, or null. */
export function resolveReplayPath(handoff, urlPath) {
  let parts;
  try {
    parts = urlPath
      .split("/")
      .filter((p) => p !== "")
      .map(decodeURIComponent);
  } catch {
    return null;
  }
  if (parts.length !== 3) return null;
  const [root, session, file] = parts;
  if (!ALLOWED_ROOTS.includes(root)) return null;
  if (!/^[0-9a-f]{6,32}$/.test(session)) return null;
  if (!/^[A-Za-z0-9._-]+\.rmgr$/.test(file) || file.includes("..")) return null;
  const rootDir = path.join(handoff, root);
  let real, realRoot;
  try {
    realRoot = fs.realpathSync(rootDir);
    real = fs.realpathSync(path.join(rootDir, session, file));
  } catch {
    return null;
  }
  if (!real.startsWith(realRoot + path.sep)) return null;
  return real;
}

export function readQueue(cfg) {
  try {
    return JSON.parse(fs.readFileSync(cfg.queueFile, "utf8"));
  } catch {
    return { version: "none", entries: [] };
  }
}

export function readLabelLines(cfg) {
  let text;
  try {
    text = fs.readFileSync(cfg.labelsFile, "utf8");
  } catch {
    return [];
  }
  const out = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line));
    } catch {
      /* ignore a torn line */
    }
  }
  return out;
}

function send(
  res,
  status,
  body,
  type = "application/json; charset=utf-8",
  extra = {},
) {
  const buf =
    typeof body === "string" || Buffer.isBuffer(body)
      ? body
      : JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...extra,
  });
  res.end(buf);
}

function serveFile(req, res, file, type, extra = {}) {
  let st;
  try {
    st = fs.statSync(file);
  } catch {
    return send(res, 404, { error: "not found" });
  }
  if (!st.isFile()) return send(res, 404, { error: "not found" });
  res.writeHead(200, {
    "Content-Type": type,
    "Content-Length": st.size,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...extra,
  });
  if (req.method === "HEAD") return res.end();
  fs.createReadStream(file).pipe(res);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error("too large"));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

/** Validate a POST /label body against the current queue; returns {line} or {error}. */
export function buildLine(cfg, body, now = new Date()) {
  const queue = readQueue(cfg);
  const entry = queue.entries.find((e) => e.id === body.id);
  if (!entry) return { error: "unknown entry id" };
  const ts = now.toISOString();
  const base = {
    ts,
    id: entry.id,
    session: entry.session,
    match: entry.match,
    file: entry.file,
    queue_version: queue.version,
  };
  if (body.type === "retract") return { line: { ...base, type: "retract" } };
  if (body.type !== "label" || !LABELS.has(body.label))
    return { error: "bad label" };
  let desync = null;
  if (body.desync_frame !== null && body.desync_frame !== undefined) {
    if (
      !Number.isInteger(body.desync_frame) ||
      body.desync_frame < 0 ||
      body.desync_frame > 10_000_000
    )
      return { error: "bad desync_frame" };
    desync = body.desync_frame;
  }
  if (body.label !== "desync") desync = null;
  const note = typeof body.note === "string" ? body.note.slice(0, 2000) : "";
  return {
    line: {
      ...base,
      type: "label",
      label: body.label,
      desync_frame: desync,
      note,
      checker_verdict: entry.verdict,
      checker_reasons: entry.reason_codes ?? [],
    },
  };
}

export function createServer(cfg) {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      const p = url.pathname;
      if (req.method === "POST" && p === "/label") {
        let body;
        try {
          body = JSON.parse(await readBody(req));
        } catch {
          return send(res, 400, { error: "bad json" });
        }
        const r = buildLine(cfg, body ?? {});
        if (r.error) return send(res, 400, { error: r.error });
        fs.mkdirSync(path.dirname(cfg.labelsFile), { recursive: true });
        fs.appendFileSync(cfg.labelsFile, JSON.stringify(r.line) + "\n");
        return send(res, 200, { ok: true, line: r.line });
      }
      if (req.method !== "GET" && req.method !== "HEAD")
        return send(res, 405, { error: "method" });
      if (p === "/api/queue") return send(res, 200, readQueue(cfg));
      if (p === "/api/labels")
        return send(res, 200, { lines: readLabelLines(cfg) });
      if (p.startsWith("/replay/")) {
        const real = resolveReplayPath(cfg.handoff, p.slice("/replay".length));
        if (!real) return send(res, 404, { error: "not found" });
        return serveFile(req, res, real, MIME[".rmgr"]);
      }
      // Static viewer build. "/" opens the review page.
      let rel = p === "/" ? "/review.html" : p;
      let dec;
      try {
        dec = decodeURIComponent(rel);
      } catch {
        return send(res, 400, { error: "bad path" });
      }
      const full = path.resolve(cfg.distDir, "." + dec);
      const distReal = path.resolve(cfg.distDir);
      if (full !== distReal && !full.startsWith(distReal + path.sep))
        return send(res, 404, { error: "not found" });
      return serveFile(
        req,
        res,
        full,
        MIME[path.extname(full)] ?? "application/octet-stream",
      );
    } catch (e) {
      return send(res, 500, { error: String(e?.message ?? e) });
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cfg = loadConfig();
  createServer(cfg).listen(cfg.port, "127.0.0.1", () => {
    console.log(
      `review server on http://127.0.0.1:${cfg.port} labels=${cfg.labelsFile} queue=${cfg.queueFile}`,
    );
  });
}
