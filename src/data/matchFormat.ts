import {
  GoodName,
  getCharacterGroup,
  getSeatedPorts,
  type Replay,
} from "@hopskipnfall/rmgr";
import { DREAM_LAND_STAGE_ID } from "../stageGeometry";
export type Rules = "J" | "U" | "Other" | "Unknown";
// Vanilla and 19XX have no Remix toggles. Zeroes in those fields do
// not establish U rules, and original roster slots are shared by both ROMs.
export function romRegion(r: Replay) {
  switch (r.header.goodName) {
    case GoodName.SuperSmashBros_J:
    case GoodName.Te19XXJ_1_1:
      return "J";
    case GoodName.SuperSmashBros_U:
    case GoodName.Te19XX_1_6:
      return "U";
  }
}
export function recordedRules(r: Replay): Rules {
  const native = romRegion(r);
  if (native) return native;
  const s = r.matchSettings,
    g = s?.gameplaySettings;
  if (!g || !s) return "Unknown";
  const flags = [
    g.hitlag,
    g.di,
    g.japaneseStunSleep,
    g.momentumSlide,
    g.shieldStun,
  ];
  if (s.stageId === DREAM_LAND_STAGE_ID) {
    const wind = s.stageSettings?.whispyMode;
    if (wind === undefined) return "Unknown";
    flags.push(wind);
  }
  return flags.every((v) => v === 1)
    ? "J"
    : flags.every((v) => v === 0)
      ? "U"
      : "Other";
}
export function formatFor(
  ids: number[],
  rules: Rules = "Unknown",
  native?: "J" | "U",
) {
  const groups = new Set(ids.map((id) => getCharacterGroup(id)));
  if (groups.has("remix")) return "Remix";
  if (native && groups.size === 1 && groups.has("na")) return native;
  if (groups.size !== 1) return "Other";
  if (rules === "Unknown") return rules;
  return groups.has("jp") && rules === "J"
    ? "J"
    : groups.has("na") && rules === "U"
      ? "U"
      : "Other";
}
export function replayFormat(r: Replay) {
  const rules = recordedRules(r);
  return formatFor(
    getSeatedPorts(r).map((p) => r.matchSettings?.characterId[p] ?? -1),
    rules,
    romRegion(r),
  );
}
