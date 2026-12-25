const MAX_REPLAY_BYTES = 64 * 1024 * 1024;

function replayUrl(src: string): URL {
  if (!src.trim()) throw new Error("A replay source is required.");
  let url: URL;
  try {
    url = new URL(src, document.baseURI);
  } catch {
    throw new Error("Invalid replay URL.");
  }
  const loopback = ["localhost", "127.0.0.1", "[::1]"];
  const local =
    loopback.includes(url.hostname) &&
    loopback.includes(new URL(document.baseURI).hostname);
  if (
    url.username ||
    url.password ||
    (url.protocol !== "https:" && !(url.protocol === "http:" && local))
  ) {
    throw new Error(
      "Replay URL must use HTTPS (or HTTP on localhost) without credentials.",
    );
  }
  return url;
}

export async function fetchReplay(
  src: string,
  signal: AbortSignal,
): Promise<File> {
  const url = replayUrl(src);
  const response = await fetch(url.href, {
    signal,
    mode: "cors",
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok)
    throw new Error(`Could not fetch replay (HTTP ${response.status}).`);
  const length = response.headers.get("content-length");
  if (length && Number(length) > MAX_REPLAY_BYTES) {
    await response.body?.cancel();
    throw new Error("Replay exceeds the 64 MiB limit.");
  }
  if (!response.body) throw new Error("Replay response has no body.");
  const reader = response.body.getReader();
  const chunks: ArrayBuffer[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_REPLAY_BYTES) {
        await reader.cancel();
        throw new Error("Replay exceeds the 64 MiB limit.");
      }
      chunks.push(new Uint8Array(value).buffer);
    }
  } finally {
    reader.releaseLock();
  }
  let name = url.pathname.split("/").pop() || "replay.rmgr";
  try {
    name = decodeURIComponent(name);
  } catch {
    name = "replay.rmgr";
  }
  name = name.replace(/[\\/]/g, "_");
  if (!name.toLowerCase().endsWith(".rmgr")) name += ".rmgr";
  return new File(chunks, name, { type: "application/octet-stream" });
}
