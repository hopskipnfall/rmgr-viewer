import type { GameSummary } from "../data/gameSummary";
import {
  resolveIdentity,
  sessionCorrections,
  type Perspective,
} from "../data/identity";
import { char, clock, day, esc, icon, type Library } from "./shared";

export function renderChoice(
  node: HTMLDialogElement,
  lib: Library,
  game: GameSummary,
  sessionGames: readonly GameSummary[],
  afterSave: (game: GameSummary, choice: Perspective | null) => void,
  manage?: () => void,
  scope: "game" | "session" = "game",
) {
  function matchingGames() {
    const identity = lib.identity();
    const samePair = sessionCorrections(sessionGames, game, "neither");
    return sessionGames.filter(
      (candidate) =>
        candidate.id !== game.id &&
        samePair.has(candidate.id) &&
        resolveIdentity(candidate, identity).kind === "unknown",
    );
  }

  const total = matchingGames().length + 1;
  const wholePair = scope === "session" && total > 1;
  const manual = game.manualPerspectivePort;
  const players = game.ports
    .map(
      ({ port, playerName, characterId }) =>
        `<button type="button" class="identity-choice" data-choice="${port}" aria-pressed="${manual === port}">
          ${wholePair ? `<b>${esc(playerName.trim())}</b>` : `${icon(characterId)}<span><b>${esc(playerName.trim() || "Unnamed player")}</b><small>Port ${port + 1} · ${esc(char(characterId))}</small></span>`}
        </button>`,
    )
    .join("");
  const index = sessionGames.findIndex(({ id }) => id === game.id);
  const gameNumber = index >= 0 ? `Game ${sessionGames.length - index} · ` : "";
  node.insertAdjacentHTML(
    "beforeend",
    `<small class="identity-game-date">${wholePair ? `Applies to ${total} games in this session` : `${gameNumber}${day(game.recordedAt)} · ${clock(game.recordedAt)}`}</small>
    <div class="identity-options">
      <div class="identity-players">${players}</div>
      <button type="button" class="identity-choice identity-neither" data-choice="neither" aria-pressed="${manual === "neither"}">Neither</button>
    </div>
    ${!wholePair && total > 1 ? `<label class="identity-apply"><input type="checkbox" data-apply checked> Apply to ${total} games with these players in this session</label>` : ""}
    <div class="identity-error" role="alert"></div>
    <div class="rm-row identity-actions">
      <button type="button" data-close>Cancel</button>
      ${manage ? '<button type="button" class="link" data-manage>Manage replay…</button>' : ""}
      ${manual != null ? '<button type="button" class="link push" data-clear>Clear saved choice</button>' : ""}
    </div>`,
  );

  const apply = node.querySelector<HTMLInputElement>("[data-apply]");
  const error = node.querySelector<HTMLElement>(".identity-error")!;
  const buttons = [...node.querySelectorAll<HTMLButtonElement>("button")];
  const manageButton = node.querySelector<HTMLButtonElement>("[data-manage]");
  node.querySelector<HTMLButtonElement>("[data-close]")!.onclick = () =>
    node.close();
  if (manageButton && manage) {
    manageButton.onclick = () => {
      node.close();
      manage();
    };
  }

  let saving = false;
  async function save(choice: Perspective | null) {
    if (saving) return;
    saving = true;
    const previousCancel = node.oncancel;
    node.oncancel = (event) => event.preventDefault();
    for (const button of buttons) button.disabled = true;
    if (apply) apply.disabled = true;
    error.textContent = "";
    try {
      const changes =
        choice !== null && (wholePair || apply?.checked)
          ? sessionCorrections(matchingGames(), game, choice)
          : new Map([[game.id, choice]]);
      await lib.correctPlayers(changes);
    } catch {
      error.textContent = "Could not save your choice. Try again.";
      return;
    } finally {
      saving = false;
      node.oncancel = previousCancel;
      for (const button of buttons) button.disabled = false;
      if (apply) apply.disabled = false;
    }
    node.close();
    afterSave(game, choice);
  }

  for (const button of buttons) {
    const value = button.dataset.choice;
    const player = game.ports.find(({ port }) => String(port) === value);
    if (player) button.onclick = () => void save(player.port);
    if (value === "neither") button.onclick = () => void save("neither");
  }
  const clear = node.querySelector<HTMLButtonElement>("[data-clear]");
  if (clear) clear.onclick = () => void save(null);
}
