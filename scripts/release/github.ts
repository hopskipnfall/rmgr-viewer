// The few GitHub REST calls the release workflows need.
import { REPOSITORY } from "./manifest";
import type { Release } from "./draft";

const API = `https://api.github.com/repos/${REPOSITORY}`;

export interface Asset {
  id: number;
  name: string;
}

async function request(
  url: string,
  init: RequestInit & { accept?: string } = {},
) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("GITHUB_TOKEN is required.");
  const response = await fetch(url.startsWith("https:") ? url : API + url, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      accept: init.accept ?? "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "content-type": "application/json",
    },
  });
  if (!response.ok)
    throw new Error(
      `GitHub ${init.method ?? "GET"} ${url} returned ${response.status}: ${await response.text()}`,
    );
  return response;
}

const json = async <T>(url: string, method = "GET", body?: unknown) =>
  (await (
    await request(url, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  ).json()) as T;

async function paginate<T>(path: string): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; ; page++) {
    const batch = await json<T[]>(`${path}?per_page=100&page=${page}`);
    items.push(...batch);
    if (batch.length < 100) return items;
  }
}

/** Includes drafts when the token can write. */
export const listReleases = () => paginate<Release>("/releases");

export const getRelease = (id: number) => json<Release>(`/releases/${id}`);

export const createRelease = (body: Record<string, unknown>) =>
  json<Release>("/releases", "POST", body);

export const updateRelease = (id: number, body: Record<string, unknown>) =>
  json<Release>(`/releases/${id}`, "PATCH", body);

export const listAssets = (releaseId: number) =>
  paginate<Asset>(`/releases/${releaseId}/assets`);

export const downloadAsset = async (asset: Asset) =>
  Buffer.from(
    await (
      await request(`/releases/assets/${asset.id}`, {
        accept: "application/octet-stream",
      })
    ).arrayBuffer(),
  );

export const uploadAsset = (releaseId: number, name: string, text: string) =>
  request(
    `https://uploads.github.com/repos/${REPOSITORY}/releases/${releaseId}/assets?name=${encodeURIComponent(name)}`,
    { method: "POST", body: text },
  ).then((response) => response.json() as Promise<Asset>);

export const renameAsset = (id: number, name: string) =>
  json<Asset>(`/releases/assets/${id}`, "PATCH", { name });

export const deleteAsset = (id: number) =>
  request(`/releases/assets/${id}`, { method: "DELETE" });

/** The message of an annotated tag; undefined for a lightweight one. */
export async function tagMessage(tag: string): Promise<string | undefined> {
  const ref = await json<{ object: { type: string; sha: string } }>(
    `/git/ref/tags/${tag}`,
  );
  if (ref.object.type !== "tag") return undefined;
  return (await json<{ message: string }>(`/git/tags/${ref.object.sha}`))
    .message;
}

/** Fetches a public download the way an installed app does: no credentials. */
export async function download(url: string) {
  const response = await fetch(url, {
    headers: { "cache-control": "no-cache" },
  });
  if (!response.ok) throw new Error(`${url} returned ${response.status}.`);
  return Buffer.from(await response.arrayBuffer());
}
