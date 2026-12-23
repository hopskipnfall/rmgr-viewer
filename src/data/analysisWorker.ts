// Only plain data crosses the worker boundary. The reader closure and the
// persistent library stay on the UI side. Never send a replay's frames back.
import { analyzeBytes } from "./importer";
import type { FileMeta } from "./replayFileSource";

self.onmessage = async ({
  data,
}: MessageEvent<{
  name: string;
  meta: FileMeta;
  indexOnly: boolean;
  bytes: Uint8Array;
}>) => {
  try {
    self.postMessage({
      game: await analyzeBytes(
        data.bytes,
        data.name,
        data.meta,
        data.indexOnly,
      ),
    });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
