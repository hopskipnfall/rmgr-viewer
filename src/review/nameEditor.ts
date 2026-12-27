import type { GameSummary } from "../data/gameSummary";
import {
  isUsablePlayerName,
  normalizeName,
  type Identity,
} from "../data/identity";
import {
  mergeName,
  NameResolver,
  recordedLobby,
  type PlayerNames,
} from "../data/playerNames";
import { char, count, esc } from "./shared";

interface Editor {
  games(): GameSummary[];
  names(): PlayerNames;
  profile(): Identity;
  save(names: PlayerNames): void;
}
type Field = {
  recorded: string;
  value: string;
  detail: string;
  targets: Map<string, string[]>;
  changed: boolean;
};

// Match the original tag, never the port or the merged player name.
// A shared or missing tag needs an explicit choice for each seat.
export function sessionFields(
  games: readonly GameSummary[],
  names: PlayerNames,
) {
  const resolver = new NameResolver(names);
  const fields = new Map<string, Field>();
  for (const [index, game] of games.entries()) {
    const gameLabel = games.length > 1 ? `Game ${index + 1} · ` : "";
    const lobby = recordedLobby(game);
    const ports = game.ports.map((p) => resolver.original(game, p.port));
    const add = (raw: string, key: string, detail: string) => {
      const tag = normalizeName(raw);
      const matches = (n: string) => normalizeName(n) === tag;
      const unique =
        isUsablePlayerName(raw) &&
        ports.filter(matches).length <= 1 &&
        lobby.filter(matches).length <= 1;
      const override = names.overrides[game.id]?.[key];
      const id = unique
        ? JSON.stringify([tag, override ?? null])
        : JSON.stringify([index, key]);
      const field = fields.get(id) ?? {
        recorded: raw,
        value: resolver.resolve(override ?? raw),
        detail: unique ? "" : detail,
        targets: new Map<string, string[]>(),
        changed: override !== undefined,
      };
      const keys = field.targets.get(game.id) ?? [];
      keys.push(key);
      field.targets.set(game.id, keys);
      fields.set(id, field);
    };
    for (const [i, p] of game.ports.entries()) {
      add(
        ports[i]!,
        String(p.port),
        `${gameLabel}Port ${p.port + 1} · ${char(p.characterId)}`,
      );
    }
    if (game.lobbyNames?.length)
      lobby.forEach((name, i) => {
        if (!isUsablePlayerName(name)) return;
        const key = normalizeName(name);
        if (
          lobby.filter((n) => normalizeName(n) === key).length === 1 &&
          ports.filter((n) => normalizeName(n) === key).length <= 1
        )
          add(name, `lobby:${i}`, "");
      });
  }
  return [...fields.values()];
}

export function editSessionNames(
  names: PlayerNames,
  edits: Map<Field, string | null>,
) {
  const overrides = { ...names.overrides };
  const resolver = new NameResolver(names);
  for (const [field, value] of edits) {
    const next = value?.trim();
    if (value !== null && (!next || !isUsablePlayerName(next)))
      throw new Error("Enter a player name or reset the change.");
    for (const [id, keys] of field.targets) {
      const ports = { ...overrides[id] };
      for (const key of keys) {
        if (!next || next === resolver.resolve(field.recorded))
          delete ports[key];
        else ports[key] = next;
      }
      if (Object.keys(ports).length) overrides[id] = ports;
      else delete overrides[id];
    }
  }
  return { ...names, overrides };
}

export function checkCollisions(
  games: readonly GameSummary[],
  next: PlayerNames,
) {
  const resolver = new NameResolver(next);
  for (const game of games) {
    const copy = { ...game };
    resolver.apply(copy);
    for (const [i, p] of copy.ports.entries()) {
      if (!isUsablePlayerName(p.playerName)) continue;
      for (let j = 0; j < i; j++) {
        if (
          normalizeName(copy.ports[j]!.playerName) ===
            normalizeName(p.playerName) &&
          normalizeName(game.ports[j]!.playerName) !==
            normalizeName(game.ports[i]!.playerName)
        )
          throw new Error(
            `Two players would be named “${p.playerName}” in the same game. Choose a different name.`,
          );
      }
    }
  }
}

export function createNameEditor(editor: Editor) {
  function open(
    title: string,
    body: string,
    saveLabel: string,
    choices: string[],
  ) {
    const dialog = document.createElement("dialog");
    dialog.className = "rm recording-dialog name-editor";
    dialog.setAttribute("aria-labelledby", "nameEditorTitle");
    dialog.innerHTML = `<h2 id="nameEditorTitle">${title}</h2><form>
      ${body}
      <datalist id="knownPlayers">${choices.map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist>
      <div class="identity-error" role="alert"></div>
      <div class="rm-row identity-actions"><button type="button" data-cancel>Cancel</button>
      <button class="primary push" type="submit">${saveLabel}</button></div></form>`;
    document.body.append(dialog);
    dialog.onclose = () => dialog.remove();
    dialog.querySelector<HTMLButtonElement>("[data-cancel]")!.onclick = () =>
      dialog.close();
    const form = dialog.querySelector("form")!;
    for (const input of form.querySelectorAll("input"))
      input.onfocus = () => input.select();
    const error = form.querySelector<HTMLElement>("[role=alert]")!;
    function submit(build: () => PlayerNames, games: readonly GameSummary[]) {
      form.onsubmit = (e) => {
        e.preventDefault();
        try {
          const next = build();
          checkCollisions(games, next);
          editor.save(next);
          dialog.close();
        } catch (err) {
          error.textContent =
            err instanceof Error ? err.message : "Could not save player names.";
        }
      };
    }
    dialog.showModal();
    return { dialog, form, submit };
  }

  function knownNames() {
    const resolver = new NameResolver(editor.names());
    const values = new Map<string, string>();
    const add = (name: string) => {
      if (isUsablePlayerName(name) && !values.has(normalizeName(name)))
        values.set(normalizeName(name), name.trim());
    };
    for (const name of editor.profile().aliases) add(name);
    for (const name of editor.profile().notMe ?? []) add(name);
    for (const game of editor.games()) {
      for (const p of game.ports) {
        add(p.playerName);
        add(resolver.original(game, p.port));
      }
      for (const name of recordedLobby(game)) add(name);
    }
    for (const [from, to] of Object.entries(editor.names().aliases)) {
      add(from);
      add(to);
    }
    return [...values.values()].sort((a, b) => a.localeCompare(b));
  }

  function session(games: readonly GameSummary[]) {
    const singleGame = games.length === 1;
    const names = editor.names();
    const fields = sessionFields(games, names);
    const resolver = new NameResolver(names);
    const { form, dialog, submit } = open(
      singleGame ? "Edit game names" : "Edit session names",
      `
      <p>${singleGame ? "Changes apply only to this game." : `Update names for ${count(games.length)} in this session. Replay files stay untouched.`}</p>
      <div class="name-fields">${fields
        .map(
          (field, i) => `
        <div class="name-row">
          <label for="name-${i}">${esc(field.recorded.trim() || "Unnamed")}<small>${esc(field.detail || count(field.targets.size))}</small></label>
          <input id="name-${i}" list="knownPlayers" autocomplete="off" placeholder="Player name" value="${esc(field.value)}">
          <button type="button" class="link" data-reset ${field.changed ? "" : "hidden"}>Reset</button>
        </div>`,
        )
        .join("")}</div>
      <button type="button" class="link" data-aliases>Manage aliases across the library →</button>`,
      "Save names",
      knownNames(),
    );
    const edits = new Map<Field, string | null>();
    const save = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
    save.disabled = true;
    form.querySelectorAll<HTMLElement>(".name-row").forEach((row, i) => {
      const field = fields[i]!;
      const input = row.querySelector("input")!;
      const reset = row.querySelector("button")!;
      function update() {
        reset.hidden = !field.changed && !edits.has(field);
        save.disabled = !edits.size;
        form.querySelector<HTMLButtonElement>("[data-aliases]")!.disabled =
          !!edits.size;
      }
      input.oninput = () => {
        if (input.value === field.value) edits.delete(field);
        else edits.set(field, input.value);
        update();
      };
      reset.onclick = () => {
        input.value = resolver.resolve(field.recorded);
        if (field.changed) edits.set(field, null);
        else edits.delete(field);
        update();
      };
    });
    form.querySelector<HTMLButtonElement>("[data-aliases]")!.onclick = () => {
      dialog.close();
      dialog.remove();
      aliases();
    };
    submit(() => editSessionNames(names, edits), games);
  }

  function aliases() {
    const choices = knownNames();
    const names = editor.names();
    const { form, submit } = open(
      "Player aliases",
      `
      <p>Use one name for a player across this library, including future imports. Replay files stay untouched.</p>
      <div class="name-fields">
        <label>Existing tag<input name="source" placeholder="Find a player" list="knownPlayers" autocomplete="off"></label>
        <label>Show as<input name="target" placeholder="Choose or enter a name" list="knownPlayers" autocomplete="off"></label>
      </div>
      <small role="status"></small>
      <div class="alias-list">${Object.entries(names.aliases)
        .map(
          ([from, to]) => `
        <label><input type="checkbox" value="${esc(from)}" checked><span>${esc(from)} → <b>${esc(to)}</b></span></label>`,
        )
        .join("")}</div>
      ${Object.keys(names.aliases).length ? "<small>Uncheck a mapping to separate those names again.</small>" : ""}`,
      "Save aliases",
      choices,
    );
    const source = form.querySelector<HTMLInputElement>('[name="source"]')!;
    const target = form.querySelector<HTMLInputElement>('[name="target"]')!;
    const removed = () => [
      ...form.querySelectorAll<HTMLInputElement>(
        'input[type="checkbox"]:not(:checked)',
      ),
    ];
    const games = editor.games();
    const resolver = new NameResolver(names);
    const counts = new Map<string, number>();
    for (const game of games) {
      const tags = new Set(
        game.ports
          .flatMap((p) => [
            p.playerName,
            names.overrides[game.id]?.[p.port] ??
              resolver.original(game, p.port),
          ])
          .map(normalizeName),
      );
      for (const key of tags) counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    function update() {
      const key = normalizeName(source.value);
      form.querySelector('[role="status"]')!.textContent = key
        ? `${count(counts.get(key) ?? 0)} under this name`
        : "";
      form.querySelector<HTMLButtonElement>('[type="submit"]')!.disabled = !(
        removed().length ||
        (key && target.value.trim())
      );
    }
    form.oninput = update;
    update();
    submit(() => {
      let next = { ...names, aliases: { ...names.aliases } };
      for (const input of removed()) delete next.aliases[input.value];
      if (source.value.trim() || target.value.trim()) {
        const from = choices.find(
          (n) => normalizeName(n) === normalizeName(source.value),
        );
        if (!from) throw new Error("Choose an existing player tag.");
        if (from === target.value.trim())
          throw new Error("Choose a different display name.");
        next = mergeName(next, from, target.value);
      }
      const projected = new NameResolver(next).identity(editor.profile());
      const mine = new Set([...projected.aliases].map(normalizeName));
      if ([...(projected.notMe ?? [])].some((n) => mine.has(normalizeName(n))))
        throw new Error(
          "These tags are marked Me and Not me. Check Your names in Settings first.",
        );
      return next;
    }, games);
  }
  return { session, aliases };
}
