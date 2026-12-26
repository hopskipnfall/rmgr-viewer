import {
  type Identity,
  createDefaultIdentity,
  normalizeName,
  parseIdentity,
  serializeIdentity,
} from "../data/identity";

// Separate from the old web library and from folder-specific SQLite annotations.
const key = "rmgr-viewer-player-profile";

export function mergeNames(
  current: Identity,
  incoming: Identity,
  excluded = new Set<string>(),
): Identity {
  const taken = new Set<string>();
  const aliases = new Set<string>();
  const notMe = new Set<string>();
  function add(from: Identity, skip: Set<string>) {
    for (const [names, target] of [
      [from.aliases, aliases],
      [from.notMe, notMe],
    ] as const) {
      for (const name of names ?? []) {
        const id = normalizeName(name);
        if (!id || taken.has(id) || skip.has(id)) continue;
        taken.add(id);
        target.add(name.trim());
      }
    }
  }
  add(current, new Set());
  add(incoming, excluded);
  const preferred = normalizeName(current.displayName || incoming.displayName);
  const displayName =
    [...aliases].find((n) => normalizeName(n) === preferred) ??
    [...aliases][0] ??
    "";
  return { displayName, aliases, notMe };
}

// Legacy folders can be opened in any order. Remember explicit removals so
// another folder with an old copy cannot silently bring an alias back.
export function openPlayerProfile(
  legacy: Identity,
  storage: Pick<Storage, "getItem" | "setItem"> = localStorage,
) {
  const raw = storage.getItem(key);
  const saved = raw ? parseIdentity(raw) : createDefaultIdentity();
  let retired = new Set<string>(raw ? JSON.parse(raw).retired : []);
  let current = mergeNames(saved, legacy, retired);
  function save(next: Identity) {
    const updated = mergeNames(next, createDefaultIdentity());
    const removed = new Set(retired);
    for (const name of [...current.aliases, ...(current.notMe ?? [])])
      removed.add(normalizeName(name));
    for (const name of [...updated.aliases, ...(updated.notMe ?? [])])
      removed.delete(normalizeName(name));
    storage.setItem(
      key,
      JSON.stringify({ ...serializeIdentity(updated), retired: [...removed] }),
    );
    current = updated;
    retired = removed;
    return current;
  }
  if (
    current.aliases.size !== saved.aliases.size ||
    current.notMe?.size !== (saved.notMe?.size ?? 0)
  )
    save(current);
  return { initial: current, save };
}
