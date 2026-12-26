import type { GameSummary } from "../data/gameSummary";
import {
  normalizeName,
  resolveIdentity,
  extractAllPlayerNames,
  type Identity,
  type Perspective,
} from "../data/identity";
import { char, clock, count, day, esc, type Library } from "./shared";
import { groupChanges, type IdentityGroup } from "./identityGroups";
import { renderChoice } from "./identityChoice";

type NamedGames = { name: string; count: number };

export function addNames(
  identity: Identity,
  names: readonly string[],
): Identity {
  const aliases = new Map(
    [...identity.aliases, ...names].map((name) => [normalizeName(name), name]),
  );
  return {
    displayName: identity.displayName || names[0] || "",
    aliases: new Set(aliases.values()),
    ...(identity.notMe && {
      notMe: new Set(
        [...identity.notMe].filter((name) => !aliases.has(normalizeName(name))),
      ),
    }),
  };
}

/** Keep confirmed absences distinct from games still awaiting a choice. */
export function participationLabels(
  games: readonly GameSummary[],
  identity: Identity,
) {
  let absent = 0,
    unknown = 0;
  for (const game of games) {
    if (game.ports.length !== 2) continue;
    const { kind } = resolveIdentity(game, identity);
    if (kind === "neither" || kind === "satOut") absent++;
    else if (kind === "unknown") unknown++;
  }
  const labels: string[] = [];
  if (unknown)
    labels.push(
      `<span class="participation unresolved">${unknown === games.length ? "Player unknown" : unknown + " unknown"}</span>`,
    );
  if (absent)
    labels.push(
      `<span class="participation absent">${absent === games.length ? "Didn’t play" : absent + " sat out"}</span>`,
    );
  return labels.join(" ");
}

export const suggestedNameLimit = 5;

export function nameOptions(
  names: NamedGames[],
  selected: ReadonlySet<string>,
  query: string,
  expanded = false,
) {
  const search = normalizeName(query);
  const visible = search
    ? names.filter(({ name }) => normalizeName(name).includes(search))
    : expanded
      ? names
      : names.filter(
          ({ name }, i) =>
            i < suggestedNameLimit || selected.has(normalizeName(name)),
        );
  return visible.length
    ? visible
        .map(
          ({ name, count: games }) =>
            `<label class="identity-name"><input type="checkbox" data-player="${esc(name)}" ${selected.has(normalizeName(name)) ? "checked" : ""}><span>${esc(name)}</span><small>${count(games)}</small></label>`,
        )
        .join("")
    : '<p class="identity-no-names">No matching names.</p>';
}

export function createIdentityDialogs(
  lib: Library,
  refresh: () => void,
  afterSave: (game: GameSummary, choice: Perspective | null) => void,
) {
  let dialog: HTMLDialogElement | undefined;

  function show(title: string, body = "") {
    if (!dialog) {
      dialog = document.createElement("dialog");
      dialog.className = "rm recording-dialog identity-dialog";
      dialog.setAttribute("aria-labelledby", "identity-dialog-title");
      document.body.append(dialog);
    }
    dialog.innerHTML = `<h2 id="identity-dialog-title" tabindex="-1">${title}</h2>${body}`;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLElement>("h2")!.focus();
    return dialog;
  }

  function correction(
    game: GameSummary,
    sessionGames: readonly GameSummary[],
    manage?: () => void,
    scope: "game" | "session" = "game",
  ) {
    renderChoice(
      show("Which player are you?"),
      lib,
      game,
      sessionGames,
      afterSave,
      manage,
      scope,
    );
  }

  function review(
    groups: IdentityGroup[],
    scope: "library" | "session" = "library",
  ) {
    const names = extractAllPlayerNames(
      groups.filter((g) => g.named).flatMap((g) => g.games),
    );
    const node = show(
      "Which player are you?",
      `
      <p>Pick your name for each pair ${scope === "library" ? "across your library" : "in this session"}. Choose Neither if you didn’t play. Games already matched to you or marked as skipped are excluded.</p>
      <fieldset class="identity-bulk">
        <div class="identity-tools">
          <select aria-label="Filter by player name"><option value="">All players</option>${names.map(({ name, count: n }) => `<option value="${esc(normalizeName(name))}">${esc(name)} · ${count(n)}</option>`).join("")}</select>
          <button data-mine hidden></button>
          <button data-neither>Neither in all shown</button>
        </div>
        <div class="identity-review-list"></div>
        <div class="identity-error" role="alert"></div>
        <div class="rm-row identity-actions">
          <button data-close>Cancel</button>
          <button data-clear class="link">Clear selections</button>
          <button class="primary push" data-save></button>
        </div>
      </fieldset>`,
    );
    const field = node.querySelector("fieldset")!;
    const filter = field.querySelector("select")!;
    const list = field.querySelector<HTMLElement>(".identity-review-list")!;
    const button = (key: string) =>
      field.querySelector<HTMLButtonElement>(`[data-${key}]`)!;
    const save = button("save");
    const mine = button("mine");
    const selected = new Map<IdentityGroup, Perspective>();
    const rows = groups.map((group) => {
      const game = group.games[0]!;
      const row = document.createElement("div");
      row.className = "identity-pair";
      const sessionCount =
        scope === "library" ? ` · ${count(group.sessions, "session")}` : "";
      const caption = group.named
        ? `${count(group.games.length)}${sessionCount}`
        : `${day(game.recordedAt)} · ${clock(game.recordedAt)} · one game`;
      row.innerHTML = `<small>${caption}</small>`;
      const options = [
        ...game.ports.map((p) => ({
          choice: p.port,
          label: p.playerName.trim() || "Unnamed",
          detail: group.named
            ? ""
            : `Port ${p.port + 1} · ${char(p.characterId)}`,
        })),
        { choice: "neither" as const, label: "Neither", detail: "" },
      ];
      for (const { choice, label, detail } of options) {
        const option = document.createElement("button");
        option.dataset.choice = String(choice);
        option.innerHTML =
          esc(label) + (detail ? `<small>${esc(detail)}</small>` : "");
        option.onclick = () => {
          if (selected.get(group) === choice) selected.delete(group);
          else selected.set(group, choice);
          update();
        };
        row.append(option);
      }
      list.append(row);
      return { row, group, game };
    });
    function update() {
      let total = 0;
      for (const { row, group } of rows) {
        const choice = selected.get(group);
        if (choice !== undefined) total += group.games.length;
        for (const option of row.querySelectorAll("button")) {
          const pressed = String(choice) === option.dataset.choice;
          if (option.getAttribute("aria-pressed") !== String(pressed))
            option.setAttribute("aria-pressed", String(pressed));
        }
      }
      save.disabled = button("clear").disabled = !total;
      save.textContent = total ? `Save ${count(total)}` : "Save";
    }
    filter.onchange = () => {
      const key = filter.value;
      mine.hidden = !key;
      mine.textContent = key
        ? `I’m ${names.find((n) => normalizeName(n.name) === key)!.name}`
        : "";
      for (const { row, group, game } of rows)
        row.hidden =
          !!key &&
          !(
            group.named &&
            game.ports.some((p) => normalizeName(p.playerName) === key)
          );
      list.scrollTop = 0;
    };
    mine.onclick = () => {
      for (const { row, group, game } of rows)
        if (!row.hidden) {
          const player = game.ports.find(
            (p) => normalizeName(p.playerName) === filter.value,
          );
          if (player) selected.set(group, player.port);
        }
      update();
    };
    button("neither").onclick = () => {
      for (const { row, group } of rows)
        if (!row.hidden) selected.set(group, "neither");
      update();
    };
    button("clear").onclick = () => {
      selected.clear();
      update();
    };
    button("close").onclick = () => node.close();
    save.onclick = async () => {
      const changes = new Map<string, Perspective>();
      for (const [group, choice] of selected)
        for (const [id, port] of groupChanges(group, choice))
          changes.set(id, port);
      field.disabled = true;
      node.oncancel = (e) => e.preventDefault();
      try {
        await lib.correctPlayers(changes);
      } catch {
        field.querySelector(".identity-error")!.textContent =
          "Could not save your choices. Try again.";
        return;
      } finally {
        field.disabled = false;
        node.oncancel = null;
      }
      node.close();
      refresh();
    };
    update();
  }
  return { correction, review };
}
