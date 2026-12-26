import { t } from "../i18n.js";
import type { GameSummary } from "../data/gameSummary.js";
import {
  type Identity,
  extractAllPlayerNames,
  normalizeName,
} from "../data/identity.js";

export class IdentityPanel {
  private container: HTMLElement;
  private identity: Identity;
  private onIdentityChanged: (identity: Identity) => void;
  private getSummaries: () => GameSummary[];

  constructor(
    container: HTMLElement,
    identity: Identity,
    getSummaries: () => GameSummary[],
    onIdentityChanged: (identity: Identity) => void,
  ) {
    this.container = container;
    this.identity = identity;
    this.getSummaries = getSummaries;
    this.onIdentityChanged = onIdentityChanged;
  }

  public setIdentity(identity: Identity): void {
    this.identity = identity;
    this.render();
  }

  public render(): void {
    const tr = t();
    this.container.innerHTML = `
      <div class="identity-card-header">
        <span class="section-title">Your names</span>
        <button class="edit-identity-btn" id="editIdentityBtn">${tr.edit}</button>
      </div>
      <div class="identity-name"></div>
      <div class="identity-aliases-count"></div>
      <small class="settings-only">Names apply across folders. Corrections to individual games take priority.</small>
    `;
    this.container.querySelector(".identity-name")!.textContent =
      [...this.identity.aliases].join(", ") || tr.noNamesSelected;
    const others = [...(this.identity.notMe ?? [])];
    if (others.length)
      this.container.querySelector(".identity-aliases-count")!.textContent =
        "Not me · " + others.join(", ");
    this.container
      .querySelector("#editIdentityBtn")!
      .addEventListener("click", () => this.openModal());
  }

  private openModal(): void {
    const dialog = document.createElement("dialog");
    dialog.className = "rm recording-dialog names-dialog";
    dialog.setAttribute("aria-labelledby", "namesHeading");
    dialog.innerHTML = `
      <h2 id="namesHeading">Your names</h2>
      <p>Choose how each name is used across your library. Leave shared names undecided and identify those games in Sessions.</p>
      <form class="rm-row">
        <input type="search" placeholder="Find or add a name" aria-label="Find or add a name" autofocus />
        <button class="outline" type="submit">Add mine</button>
      </form>
      <div class="names-list"></div>
      <small role="alert"></small>
      <div class="rm-row"><button class="push" type="button">${t().cancel}</button><button class="primary" type="button">${t().save}</button></div>`;
    const list = dialog.querySelector<HTMLElement>(".names-list")!;
    const find = dialog.querySelector("input")!;
    const items = new Map<
      string,
      { name: string; select: HTMLSelectElement }
    >();
    const observed = extractAllPlayerNames(this.getSummaries());
    const counts = new Map(
      observed.map((o) => [normalizeName(o.name), o.count]),
    );
    function add(name: string, value: string) {
      const key = normalizeName(name);
      if (!key || items.has(key)) return;
      const label = document.createElement("label");
      label.className = "rm-row";
      const text = document.createElement("span");
      text.textContent = name;
      const count = counts.get(key);
      if (count) {
        const info = document.createElement("small");
        info.textContent = count === 1 ? "1 game" : count + " games";
        text.append(info);
      }
      const select = document.createElement("select");
      select.className = "push";
      select.add(new Option("Undecided", ""));
      select.add(new Option("Me", "me"));
      select.add(new Option("Not me", "other"));
      select.value = value;
      label.append(text, select);
      list.append(label);
      items.set(key, { name, select });
    }
    for (const name of this.identity.aliases) add(name, "me");
    for (const name of this.identity.notMe ?? []) add(name, "other");
    for (const row of observed) add(row.name, "");
    find.oninput = () => {
      const query = normalizeName(find.value);
      for (const [key, item] of items)
        item.select.parentElement!.hidden = !key.includes(query);
    };
    dialog.querySelector("form")!.onsubmit = (event) => {
      event.preventDefault();
      const name = find.value.trim();
      if (!name) return;
      add(name, "me");
      const item = items.get(normalizeName(name))!;
      item.select.value = "me";
      item.select.focus();
    };
    dialog.querySelector<HTMLButtonElement>("button.push")!.onclick = () =>
      dialog.close();
    dialog.querySelector<HTMLButtonElement>("button.primary")!.onclick = () => {
      const aliases = new Set<string>(),
        notMe = new Set<string>();
      for (const { name, select } of items.values()) {
        if (select.value === "me") aliases.add(name);
        if (select.value === "other") notMe.add(name);
      }
      const displayName = aliases.has(this.identity.displayName)
        ? this.identity.displayName
        : ([...aliases][0] ?? "");
      try {
        this.onIdentityChanged({ aliases, notMe, displayName });
        dialog.close();
      } catch {
        dialog.querySelector("small[role=alert]")!.textContent =
          "Could not save your names. Check available storage and retry.";
      }
    };
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
  }
}
