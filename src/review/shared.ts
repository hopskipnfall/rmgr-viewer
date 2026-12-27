import { libraryStorage } from "../data/libraryStorage";
import { format, type Entry } from "./model";
import type { GameSummary } from "../data/gameSummary";
import type { Identity, Perspective } from "../data/identity";
import type { Replay } from "@hopskipnfall/rmgr";
import { characterIconUrl } from "../characterIcons";
import { characterName } from "../lookups";
import { practiceChoicesKey } from "../practiceChoices";
import type { MatchViewController } from "../match/matchView";
export interface Library {
  games(): GameSummary[];
  identity(): Identity;
  setIdentity(identity: Identity): void;
  editNames?(games: readonly GameSummary[]): void;
  correctPlayers(changes: Map<string, Perspective | null>): Promise<void>;
  read(game: GameSummary): Promise<Replay>;
  desktop: boolean;
  folderConfigured?: boolean;
  manage?(game: GameSummary): void;
  archived?(game: GameSummary): boolean;
  standalone?: boolean;
  folder(): void;
  files(): void;
  player: MatchViewController;
  search(sessionId: string): void;
}
export const el = (id: string) => document.getElementById(id)!;
export const esc = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export const btn = (a: string, label: string, cls = "") =>
  `<button type="button" data-rm="${a}" class="${cls}">${label}</button>`;
export const select = (
  id: string,
  label: string,
  options: string[],
  index: number,
) =>
  `<select id="${id}" aria-label="${label}">${options.map((s, i) => `<option value="${i}" ${i === index ? "selected" : ""}>${esc(s)}</option>`).join("")}</select>`;
export const day = (d: Date) =>
  d.toLocaleDateString("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
export const clock = (d: Date) =>
  d.toLocaleTimeString("en", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
export const time = (frame: number) =>
  Math.floor(frame / 3600) +
  ":" +
  String(Math.floor(frame / 60) % 60).padStart(2, "0");
export const icon = (id: number) =>
  characterIconUrl(id)
    ? `<img class="rm-icon" alt="" src="${characterIconUrl(id)}">`
    : "";
export const char = (id: number) => characterName(id).replace(" 🇯🇵", "");
export function fighterLabel(g: GameSummary, e?: Entry, withIcons = false) {
  const ports = e ? [e.me, e.opp] : g.ports;
  return ports
    .map(
      (p, i) =>
        (withIcons ? icon(p.characterId) : "") +
        esc(char(p.characterId)) +
        (e && i === 0 ? ' <span class="rm-you">You</span>' : ""),
    )
    .join(" vs. ");
}
export const count = (n: number, thing = "game") =>
  n + " " + thing + (n === 1 ? "" : "s");
export function wire(node: HTMLElement, act: (cmd: string, i: number) => void) {
  node.addEventListener("click", (e) => {
    const a = (e.target as Element).closest("button")?.dataset.rm;
    if (a) {
      const [cmd, n] = a.split(":");
      act(cmd!, Number(n));
    }
  });
}

export const choices = ["Moved inward", "Up tilt", "Other", "Unclear"];
const habitKey = (e: Entry) => practiceChoicesKey(e.game.id, e.me.port);
export function marks(e: Entry): Record<string, number> {
  try {
    return JSON.parse(libraryStorage().getItem(habitKey(e)) || "{}");
  } catch {
    return {};
  }
}
export function markChoice(e: Entry, at: number, choice: number) {
  const m = marks(e);
  if (m[at] === choice) delete m[at];
  else m[at] = choice;
  try {
    libraryStorage().setItem(habitKey(e), JSON.stringify(m));
  } catch {
    alert("Could not save your choice.");
  }
}
export function habitSummary(rows: Entry[]) {
  const tags = rows
    .flatMap((e) => Object.values(marks(e)))
    .filter((x) => x !== 3);
  return tags.length
    ? tags.filter((x) => x === 0).length +
        "/" +
        tags.length +
        " inward · " +
        tags.filter((x) => x === 1).length +
        " up tilt"
    : "No choices logged";
}

// Inline flags stay visible on desktop systems without flag emoji fonts.
const flags = {
  J: '<svg aria-hidden="true" viewBox="0 0 21 14"><circle cx="10.5" cy="7" r="4.2" fill="#bc002d"/></svg>',
  U: '<svg aria-hidden="true" viewBox="0 0 21 14"><path stroke="#b22234" stroke-width="1.08" d="M0 .54H21M0 2.69H21M0 4.85H21M0 7H21M0 9.15H21M0 11.31H21M0 13.46H21"/><path fill="#3c3b6e" d="M0 0H9V7.54H0Z"/><path stroke="white" stroke-dasharray="1 1" d="M1 1.75H9M2 3.75H8M1 5.75H9"/></svg>',
};
export function formatBadge(game: GameSummary) {
  const version = format(game);
  if (version === "J" || version === "U") {
    const description = game.romRegion
      ? `NTSC-${version} ROM`
      : `NTSC-${version} characters and ${version} settings`;
    return `<span class="rm-format" role="img" aria-label="${description}" title="${description}">${flags[version]}${version}</span>`;
  }
  const title = {
    Remix: "Remix character in play",
    Other: "Mixed characters or settings",
    Unknown: "Game settings unavailable",
  }[version];
  return `<span class="rm-format-text" title="${title}">${version}</span>`;
}
