import { isHitstunState } from "@hopskipnfall/rmgr-analysis/detectors";
import type { Frame, PortIndex, Replay } from "@hopskipnfall/rmgr";
import { characterIconUrl } from "../characterIcons";
import { getPlayerColor, PORT_LABELS } from "../players";
import "./portHud.css";

// Index by hit count so seeking to a hit always shows the same color.
const comboColors = [
  "blue",
  "cyan",
  "violet",
  "lavender",
  "magenta",
  "pink",
  "crimson",
  "orange",
];
const longComboColors = ["gold", "mint", "lemon", "sky"];

// Restart on rapid hits without forcing layout or stacking animations.
function pulse(element: HTMLElement) {
  let animation: Animation | undefined;
  return (frames?: Keyframe[], duration?: number) => {
    animation?.cancel();
    animation = frames
      ? element.animate(frames, { duration, easing: "ease-out" })
      : undefined;
  };
}

function portCard(port: PortIndex, replay: Replay) {
  const card = document.createElement("div");
  card.className = "port-card";
  card.innerHTML = `<div class="port-glow"></div><div class="port-name"><b></b><span></span></div>
    <div class="port-readout"><span class="port-stocks"></span><strong></strong></div>
    <div class="port-combo" hidden></div>`;
  const name = replay.matchStart.playerNames[port]?.trim();
  card.querySelector(".port-name b")!.textContent = PORT_LABELS[port];
  card.querySelector(".port-name span")!.textContent = name || "";
  const stocks = card.querySelector(".port-stocks")!;
  const damage = card.querySelector("strong")!;
  const combo = card.querySelector<HTMLElement>(".port-combo")!;
  const flashCard = pulse(card.querySelector(".port-glow")!);
  const bumpDamage = pulse(damage);
  const bumpCombo = pulse(combo);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let character: number | undefined;
  let lastStocks: number | undefined;
  let lastDamage: number | undefined;
  let lastHits: number | undefined;
  return {
    card,
    port,
    update(frame: Frame | undefined, tick: boolean) {
      const state = frame?.ports[port]?.state;
      const hidden = !state;
      if (card.hidden !== hidden) card.hidden = hidden;
      if (!tick || hidden) {
        flashCard();
        bumpDamage();
        bumpCombo();
      }
      if (!state) return;
      if (
        character !== state.characterId ||
        lastStocks !== state.stocksRemaining
      ) {
        character = state.characterId;
        lastStocks = state.stocksRemaining;
        const count = Math.max(0, lastStocks + 1);
        const url = characterIconUrl(character);
        stocks.replaceChildren();
        stocks.setAttribute("aria-label", String(count));
        if (url) {
          for (let i = 0; i < (count > 4 ? 1 : count); i++) {
            const icon = new Image();
            icon.alt = "";
            icon.src = url;
            stocks.append(icon);
          }
        }
        if (count > 4 || !url) stocks.append("×" + count);
      }
      if (lastDamage !== state.damagePercent) {
        if (tick && lastDamage !== undefined && !reducedMotion.matches) {
          bumpDamage(
            [{ transform: "scale(1.09)" }, { transform: "scale(1)" }],
            200,
          );
        }
        lastDamage = state.damagePercent;
        damage.textContent = lastDamage + "%";
      }
      // The engine stores the chain on the player receiving the hits.
      const hits = isHitstunState(
        state.actionStateId,
        state.hitstunCounter ?? 0,
      )
        ? (state.comboHitCount ?? 0)
        : 0;
      if (lastHits !== hits) {
        const increment = tick && lastHits !== undefined && hits > lastHits;
        lastHits = hits;
        combo.hidden = hits < 2;
        combo.textContent = hits >= 2 ? String(hits) : "";
        if (hits >= 2) {
          combo.setAttribute("aria-label", `Combo ${hits}`);
          card.dataset.tier =
            hits < 10
              ? comboColors[hits - 2]
              : longComboColors[(hits - 10) % longComboColors.length];
          if (increment) {
            flashCard(
              [{ opacity: 1 }, { opacity: 0.9, offset: 0.3 }, { opacity: 0 }],
              900,
            );
          }
          if (increment && !reducedMotion.matches) {
            bumpCombo(
              [
                {
                  transform: "translateX(-4px) scale(1.25)",
                  filter: "brightness(1.18)",
                },
                { transform: "translateX(2px) scale(1.18)" },
                { transform: "translateX(-2px) scale(1.12)" },
                { transform: "translateX(1px) scale(1.06)" },
                { transform: "none", filter: "brightness(1)" },
              ],
              310,
            );
          }
        }
        card.classList.toggle("in-combo", hits >= 2);
      }
    },
  };
}

/** Keep nodes stable and only write changed values during playback. */
export class PortHud {
  private readonly root = document.createElement("div");
  private cards: ReturnType<typeof portCard>[] = [];
  constructor(stage: HTMLElement) {
    this.root.className = "port-hud";
    stage.append(this.root);
  }
  /** Read the container-query layout only when sizing the canvas. */
  cameraShift(width: number) {
    const style = getComputedStyle(this.root);
    if (
      style.display === "none" ||
      style.flexDirection !== "column" ||
      width < 760
    )
      return 0;
    return Math.min(64, Math.round(width * 0.05));
  }
  load(
    replay: Replay,
    ports: readonly PortIndex[],
    perspective: PortIndex | null,
  ) {
    this.cards = ports.map((port) => portCard(port, replay));
    this.root.replaceChildren(...this.cards.map((item) => item.card));
    this.setPerspective(perspective);
  }
  setPerspective(perspective: PortIndex | null) {
    for (const { port, card } of this.cards)
      card.style.setProperty("--port-color", getPlayerColor(port, perspective));
  }
  update(frame: Frame | undefined, tick: boolean) {
    for (const card of this.cards) card.update(frame, tick);
  }
}
