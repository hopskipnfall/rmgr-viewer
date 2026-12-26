import type { GameSummary } from "../data/gameSummary";
import {
  isUsablePlayerName,
  matchesAlias,
  normalizeName,
  resolveIdentity,
  sessionCorrections,
  type Identity,
  type Perspective,
} from "../data/identity";
import type { Session } from "./model";
import {
  btn,
  char,
  clock,
  count,
  day,
  esc,
  icon,
  type Library,
} from "./shared";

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

export function aliasForChoice(
  game: GameSummary,
  identity: Identity,
  choice: Perspective | null,
): string {
  if (choice === null || choice === "neither") return "";
  const name =
    game.ports.find(({ port }) => port === choice)?.playerName.trim() ?? "";
  if (
    !isUsablePlayerName(name) ||
    matchesAlias(name, identity) ||
    (game.manualPerspectivePort != null &&
      game.manualPerspectivePort !== choice)
  )
    return "";
  const resolved = resolveIdentity(
    { ...game, manualPerspectivePort: undefined },
    addNames(identity, [name]),
  );
  return resolved.kind === "me" && resolved.port === choice ? name : "";
}

export function nameOptions(
  names: NamedGames[],
  selected: ReadonlySet<string>,
  query: string,
) {
  const search = normalizeName(query);
  const visible = search
    ? names.filter(({ name }) => normalizeName(name).includes(search))
    : names.filter(({ name }, i) => i < 5 || selected.has(normalizeName(name)));
  return visible.length
    ? visible
        .map(
          ({ name, count: games }) =>
            `<label class="identity-name"><input type="checkbox" data-player="${esc(name)}" ${selected.has(normalizeName(name)) ? "checked" : ""}><span>${esc(name)}</span><small>${count(games)}</small></label>`,
        )
        .join("")
    : '<p class="identity-no-names">No matching names.</p>';
}

type ReviewSession = {
  session: Session;
  game: GameSummary;
  count: number;
  priority: number;
};

export function pendingSessions(sessions: Session[], identity: Identity) {
  const opponents = new Set<string>();
  for (const { entries } of sessions) {
    for (const { me, opp } of entries) {
      if (
        isUsablePlayerName(opp.playerName) &&
        normalizeName(me.playerName) !== normalizeName(opp.playerName)
      )
        opponents.add(normalizeName(opp.playerName));
    }
  }
  const pending: ReviewSession[] = [];
  for (const session of sessions) {
    let candidate: ReviewSession | undefined;
    let unresolved = 0;
    for (const game of session.group.games) {
      if (
        game.ports.length !== 2 ||
        resolveIdentity(game, identity).kind !== "unknown"
      )
        continue;
      unresolved++;
      const priority = game.ports.filter(({ playerName }) =>
        opponents.has(normalizeName(playerName)),
      ).length;
      if (!candidate || priority < candidate.priority)
        candidate = { session, game, count: 0, priority };
    }
    if (candidate) pending.push({ ...candidate, count: unresolved });
  }
  return pending.sort((a, b) => a.priority - b.priority);
}

export function createIdentityDialogs(
  lib: Library,
  afterSave: (game: GameSummary, choice: Perspective | null) => void,
) {
  let dialog: HTMLDialogElement | undefined;

  function show(title: string, body: string) {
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
    back?: () => void,
  ) {
    const before = game.manualPerspectivePort ?? "automatic";
    const playerChoices = game.ports
      .map(
        ({ port, playerName, characterId }) =>
          `<label class="identity-choice"><input type="radio" name="player" value="${port}" ${before === port ? "checked" : ""}>
            ${icon(characterId)}<span><b>${esc(playerName.trim() || "Unnamed player")}</b><small>Port ${port + 1} · ${esc(char(characterId))}</small></span></label>`,
      )
      .join("");
    const selectedBefore =
      before === "neither" || game.ports.some(({ port }) => before === port);
    const number =
      sessionGames.length - sessionGames.findIndex(({ id }) => id === game.id);
    const node = show(
      "Which player are you?",
      `<small class="identity-game-date">Game ${number} · ${day(game.recordedAt)} · ${clock(game.recordedAt)}</small>
      <form class="identity-form">
        <fieldset class="identity-options"><legend class="identity-sr">Player</legend>
          <div class="identity-players">${playerChoices}</div>
          <label class="identity-choice"><input type="radio" name="player" value="neither" ${before === "neither" ? "checked" : ""}>Neither</label>
          <label class="identity-choice"><input type="radio" name="player" value="automatic" ${selectedBefore ? "" : "checked"}>Decide automatically</label>
        </fieldset>
        <fieldset class="identity-options identity-scopes"><legend>Apply to</legend><div data-scopes></div></fieldset>
        <div class="identity-error" role="alert"></div>
        <div class="rm-row identity-actions">
          <button type="button" data-close>${back ? "Back" : "Cancel"}</button>
          ${manage ? '<button type="button" class="link" data-manage>Manage replay…</button>' : ""}
          <button type="submit" class="primary push">Save</button>
        </div>
      </form>`,
    );
    const form = node.querySelector<HTMLFormElement>("form")!;
    const scopes = form.querySelector<HTMLElement>("[data-scopes]")!;
    const error = form.querySelector<HTMLElement>(".identity-error")!;
    const submit = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
    const fieldsets = form.querySelectorAll<HTMLFieldSetElement>("fieldset");
    const close = form.querySelector<HTMLButtonElement>("[data-close]")!;
    const manageButton = form.querySelector<HTMLButtonElement>("[data-manage]");
    function options() {
      const value = form.querySelector<HTMLInputElement>(
        'input[name="player"]:checked',
      )!.value;
      const player = game.ports.find(({ port }) => String(port) === value);
      const choice: Perspective | null =
        player?.port ?? (value === "neither" ? "neither" : null);
      const changes =
        choice === null
          ? new Map<string, Perspective>()
          : sessionCorrections(sessionGames, game, choice);
      const alias = lib.standalone
        ? ""
        : aliasForChoice(game, lib.identity(), choice);
      return { choice, changes, alias };
    }
    function updateScopes() {
      const { changes, alias, choice } = options();
      const session = choice !== null && sessionGames.length > 1;
      scopes.innerHTML = `<label><input type="radio" name="scope" value="game" checked>This game</label>
        ${session ? `<label><input type="radio" name="scope" value="session" ${changes.size <= 1 ? "disabled" : ""}>This session (${count(changes.size)})</label>` : ""}
        ${alias ? `<label><input type="radio" name="scope" value="name"><span>All games under this name<small>Add “${esc(alias)}” to Your names. Game corrections still take precedence.</small></span></label>` : ""}`;
    }
    updateScopes();
    close.onclick = () => (back ? back() : node.close());
    if (manageButton)
      manageButton.onclick = () => {
        node.close();
        manage?.();
      };
    form.onchange = (event) => {
      if ((event.target as HTMLInputElement).name === "player") updateScopes();
    };
    form.onsubmit = async (event) => {
      event.preventDefault();
      if (submit.disabled) return;
      const scope =
        scopes.querySelector<HTMLInputElement>("input:checked")?.value;
      const { choice, changes, alias } = options();
      error.textContent = "";
      for (const control of [...fieldsets, submit, close])
        control.disabled = true;
      if (manageButton) manageButton.disabled = true;
      node.oncancel = (event) => event.preventDefault();
      try {
        if (scope === "name") {
          if (!alias) {
            updateScopes();
            error.textContent =
              "This name no longer identifies that player. Choose a scope again.";
            return;
          }
          lib.setIdentity(addNames(lib.identity(), [alias]));
        } else
          await lib.correctPlayers(
            scope === "session" ? changes : new Map([[game.id, choice]]),
          );
      } catch {
        error.textContent = "Could not save your choice. Try again.";
        return;
      } finally {
        for (const control of [...fieldsets, submit, close])
          control.disabled = false;
        if (manageButton) manageButton.disabled = false;
        node.oncancel = null;
      }
      node.close();
      afterSave(game, choice);
    };
  }

  function review(pending: ReviewSession[]) {
    const node = show(
      "Review player identity",
      `<div class="identity-review-list">${pending
        .map(({ session, count: games }, i) => {
          const { startTime, opponentName } = session.group;
          return btn(
            "review-identity:" + i,
            `<span><b>${esc(opponentName || "Local games")}</b><small>${day(startTime)} · ${clock(startTime)}</small></span><small>${count(games)} to review</small>`,
            "identity-review-session",
          );
        })
        .join(
          "",
        )}</div><div class="rm-row identity-actions"><button type="button" data-close>Close</button></div>`,
    );
    node.querySelector<HTMLButtonElement>("[data-close]")!.onclick = () =>
      node.close();
    for (const [index, button] of [
      ...node.querySelectorAll<HTMLButtonElement>(".identity-review-session"),
    ].entries()) {
      const { session, game } = pending[index]!;
      button.onclick = () =>
        correction(game, session.group.games, undefined, () => review(pending));
    }
  }

  return { correction, review };
}
