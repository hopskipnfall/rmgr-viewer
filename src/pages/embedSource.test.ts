// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchReplay } from "./embedSource";

afterEach(() => vi.unstubAllGlobals());

function setup(response: Response) {
  vi.stubGlobal("document", { baseURI: "https://pages.example/project/" });
  const fetch = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

describe("fetchReplay", () => {
  it("resolves relative sources and preserves query strings without credentials or referrers", async () => {
    const fetch = setup(new Response(new Uint8Array([1, 2, 3])));
    const signal = new AbortController().signal;
    const file = await fetchReplay("demo.rmgr?token=abc", signal);
    expect(fetch).toHaveBeenCalledWith(
      "https://pages.example/project/demo.rmgr?token=abc",
      {
        signal,
        mode: "cors",
        credentials: "omit",
        referrerPolicy: "no-referrer",
      },
    );
    expect(file.name).toBe("demo.rmgr");
    expect(file.size).toBe(3);
  });

  it("rejects unsafe URLs before fetching", async () => {
    const fetch = setup(new Response());
    for (const src of [
      "javascript:alert(1)",
      "http://example.com/a.rmgr",
      "http://localhost/a.rmgr",
      "https://user:pass@example.com/a.rmgr",
    ]) {
      await expect(
        fetchReplay(src, new AbortController().signal),
      ).rejects.toThrow();
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it("allows localhost HTTP and reports HTTP errors", async () => {
    const fetch = setup(new Response(null, { status: 404 }));
    vi.stubGlobal("document", { baseURI: "http://localhost:5173/" });
    await expect(
      fetchReplay("http://localhost/a.rmgr", new AbortController().signal),
    ).rejects.toThrow("404");
    expect(fetch).toHaveBeenCalled();
  });

  it("rejects oversized declared responses", async () => {
    setup(
      new Response("x", {
        headers: { "content-length": String(64 * 1024 * 1024 + 1) },
      }),
    );
    await expect(
      fetchReplay("a.rmgr", new AbortController().signal),
    ).rejects.toThrow("64 MiB");
  });
});

it("cancels a stream that exceeds the limit even without a size header", async () => {
  const cancel = vi.fn();
  const block = new Uint8Array(1024 * 1024);
  const reader = {
    read: async () => ({ done: false, value: block }),
    cancel,
    releaseLock: vi.fn(),
  };
  setup({
    ok: true,
    headers: new Headers(),
    body: { getReader: () => reader },
  } as unknown as Response);
  await expect(
    fetchReplay("demo.rmgr", new AbortController().signal),
  ).rejects.toThrow("64 MiB");
  expect(cancel).toHaveBeenCalledOnce();
});
