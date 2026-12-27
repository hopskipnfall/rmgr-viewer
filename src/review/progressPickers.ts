import { characterIconUrl } from "../characterIcons";
import { CustomDropdown } from "../ui/customDropdown";
import { chooseMatchup, formatLabel, version, type Entry } from "./model";
import { char, esc, select } from "./shared";

function variants(options: Entry[], current: Entry) {
  return options.filter(
    (e) =>
      e.me.characterId === current.me.characterId &&
      e.opp.characterId === current.opp.characterId,
  );
}
export function matchupControls(options: Entry[], current: Entry) {
  const formats = variants(options, current);
  return `<div class="rm-row matchup-pickers">
 <div class="fighter-picker"><small>Your character</small><div id="rmMe"></div></div>
 <span class="versus">vs.</span>
 <div class="fighter-picker"><small>Opponent’s character</small><div id="rmOpp"></div></div>
 <div class="progress-format"><small>Game format</small>${
   formats.length > 1
     ? select(
         "rmFormat",
         "Game format",
         formats.map(formatLabel),
         formats.findIndex((e) => e.pair === current.pair),
       )
     : `<span>${esc(formatLabel(current))}</span>`
 }</div>
 </div>`;
}

export function mountPickers(
  root: HTMLElement,
  options: Entry[],
  current: Entry,
  pinned: (e: Entry) => boolean,
  change: (next: Entry) => void,
) {
  const format = root.querySelector<HTMLSelectElement>("#rmFormat");
  if (format)
    format.onchange = () => {
      change(variants(options, current)[format.selectedIndex]!);
      root.querySelector<HTMLSelectElement>("#rmFormat")?.focus();
    };
  const pickers = (["me", "opp"] as const).map((side) => {
    const own = side === "me";
    const selector = own ? "#rmMe" : "#rmOpp";
    const host = root.querySelector<HTMLElement>(selector)!;
    const fighters = new Map<number, Entry>();
    for (const option of options) {
      if (!own && option.me.characterId !== current.me.characterId) continue;
      const id = option[side].characterId;
      if (!fighters.has(id)) fighters.set(id, option);
    }
    const choices = [...fighters].map(([id, e]) => ({
      value: id,
      label: (own && pinned(e) ? "★ " : "") + char(id),
      iconUrl: characterIconUrl(id),
      badge: version(id).replace("NTSC-", ""),
    }));
    const id = current[side].characterId;
    const picker = new CustomDropdown<number>(host, {
      ariaLabel:
        (own ? "Your character, " : "Opponent’s character, ") +
        char(id) +
        " " +
        version(id),
      options: choices,
      selectedValue: id,
      searchable: choices.length > 10,
      searchPlaceholder: "Find character",
      onChange(value) {
        change(chooseMatchup(options, current, side, value));
        root
          .querySelector<HTMLButtonElement>(selector + " button")
          ?.focus({ preventScroll: true });
      },
    });
    host.addEventListener("focusout", (event) => {
      if (event.relatedTarget && !host.contains(event.relatedTarget as Node))
        picker.close();
    });
    if (own) {
      const menu = host.querySelector<HTMLElement>(".custom-dropdown-menu")!;
      menu.removeAttribute("role");
      menu
        .querySelector(".custom-dropdown-list")!
        .setAttribute("role", "listbox");
      const pin = document.createElement("button");
      pin.type = "button";
      pin.className = "link pin-order";
      pin.dataset.rm = "pin";
      pin.textContent = pinned(current)
        ? `★ Unpin ${char(id)}`
        : `☆ Pin ${char(id)} to top`;
      menu.append(pin);
    }
    return picker;
  });
  return () => pickers.forEach((p) => p.destroy());
}
