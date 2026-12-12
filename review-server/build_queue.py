#!/usr/bin/env python3 -I
"""Build the next labelling batch for the review queue.

    python3 -I review-server/build_queue.py            # next batch (batch-N+1)
    python3 -I review-server/build_queue.py --size 60 --dry-run

Reads manifests from full-out/ and round4-out/ (read-only; folders without a
complete manifest.json are skipped), drops CPU-skipped matches and anything
already labelled (labels.jsonl, LABELS.md), samples ~60 entries stratified by
checker verdict/reason, spread across sessions, and writes
labels/queue-batch-N.json plus labels/queue-current.json (what the server
serves). Re-run to get the next batch; already-labelled matches never recur.
When a (session, match) is in both folders, round4-out wins.
"""
import argparse, collections, glob, json, os, random, re, sys

HANDOFF = os.environ.get("HANDOFF_DIR")
ROOTS = ["full-out", "round4-out"]  # later root wins on duplicates
REASONS = ["length_mismatch", "unprovoked_deaths", "distance_shift", "aborted"]
# stratum -> quota (per batch of ~60)
QUOTAS = [
    ("opening_sds", 6),
    ("twelve_char", 6),
    ("reason:aborted", 6),
    ("reason:distance_shift", 6),
    ("reason:unprovoked_deaths", 6),
    ("borderline", 8),
    ("reason:length_mismatch", 6),
    ("ok_m1", 8),
    ("ok_m2plus", 8),
]


def load_entries(handoff):
    out = {}
    for root in ROOTS:
        for p in sorted(glob.glob(os.path.join(handoff, root, "*", "manifest.json"))):
            try:
                with open(p, encoding="utf-8") as f:
                    m = json.load(f)
                matches = m["matches"]
                session = m["session"]
                assert isinstance(matches, list)
            except Exception:
                continue  # half-written / incomplete: skip
            d = os.path.dirname(p)
            names = (m.get("players") or {}).get("names_from_drops") or {}
            twelve = {n for s in (m.get("twelve_char_series") or []) for n in s.get("matches", [])}
            for x in matches:
                try:
                    if x.get("skipped"):  # CPU / skipped_0x18
                        continue
                    f = x["file"]
                    if not os.path.isfile(os.path.join(d, f)):
                        continue
                    reasons = [{"code": r["code"], "level": r.get("level"), "detail": r.get("detail", "")}
                               for r in x.get("reasons", [])]
                    tol = 360
                    for r in reasons:
                        mt = re.search(r"tolerance \+/-(\d+)", r["detail"])
                        if mt:
                            tol = int(mt.group(1))
                    out[(session, int(x["match"]))] = {
                        "id": "%s/%s/%s" % (root, session, f),
                        "root": root, "session": session, "match": int(x["match"]), "file": f,
                        "frames": x.get("frames"), "expected_frames": x.get("expected_frames"),
                        "length_diff": x.get("length_diff"), "tolerance": tol,
                        "verdict": x["verdict"], "reasons": reasons,
                        "reason_codes": sorted({r["code"] for r in reasons}),
                        "chosen_rewind": x.get("chosen_rewind"), "needs_review": x.get("needs_review"),
                        "opening_sds": x.get("opening_sds"), "twelve_char": int(x["match"]) in twelve,
                        "characters": x.get("characters"), "stage": x.get("stage"),
                        "placements": x.get("placements"),
                        "players": [{"port": int(k), "name": v} for k, v in sorted(names.items())],
                        "user_port": (m.get("players") or {}).get("user_port"),
                    }
                except Exception:
                    continue
    return out


def labelled(handoff, labels_file):
    done = set()
    md = os.path.join(handoff, "LABELS.md")
    if os.path.exists(md):
        for line in open(md, encoding="utf-8"):
            mt = re.match(r"\|\s*([0-9a-f]{8,})\s*\|\s*(\d+)\s*\|", line)
            if mt:
                done.add((mt.group(1), int(mt.group(2))))
    state = {}
    if os.path.exists(labels_file):
        for line in open(labels_file, encoding="utf-8"):
            try:
                r = json.loads(line)
            except Exception:
                continue
            if r.get("type") == "retract":
                state.pop(r.get("id"), None)
            elif r.get("type") == "label":
                state[r["id"]] = r
    for r in state.values():
        if r["label"] != "skip":  # skipped ones may be re-sampled later
            done.add((r["session"], int(r["match"])))
    return done


def strata_of(e):
    s = []
    if e["verdict"] == "ok":
        s.append("ok_m1" if e["match"] == 1 else "ok_m2plus")
    for r in REASONS:
        if r in e["reason_codes"] and e["verdict"] != "ok":
            s.append("reason:" + r)
    if e["opening_sds"]:
        s.append("opening_sds")
    if e["twelve_char"]:
        s.append("twelve_char")
    return s


def border(e):
    if e["length_diff"] is None or not e["expected_frames"] or not e["tolerance"]:
        return None
    return abs(abs(e["length_diff"]) - e["tolerance"]) / e["tolerance"]


def build(handoff, labels_file, size, batch, seed=None):
    pool = load_entries(handoff)
    done = labelled(handoff, labels_file)
    pool = {k: v for k, v in pool.items() if k not in done}
    rng = random.Random(batch if seed is None else seed)
    chosen = collections.OrderedDict()
    why = collections.defaultdict(list)
    per_session = collections.Counter()

    def members(stratum):
        if stratum == "borderline":
            c = [(border(e), k) for k, e in pool.items() if border(e) is not None and border(e) <= 1.0]
            return [k for _, k in sorted(c)]
        return [k for k, e in pool.items() if stratum in strata_of(e)]

    def add(k, stratum):
        if k not in chosen:
            chosen[k] = pool[k]
            per_session[k[0]] += 1
        if stratum not in why[k]:
            why[k].append(stratum)

    for stratum, base_quota in QUOTAS:
        # Quotas are set for a 60-entry batch; scale them so a smaller batch
        # keeps the same mix of flagged and ok entries.
        quota = max(1, round(base_quota * size / 60))
        mem = members(stratum)
        have = [k for k in mem if k in chosen]
        for k in have[:quota]:
            add(k, stratum)
        need = quota - min(len(have), quota)
        rest = [k for k in mem if k not in chosen]
        if stratum != "borderline":
            rng.shuffle(rest)
        while need > 0 and rest:
            if stratum == "borderline":
                k = rest.pop(0)  # closest to tolerance first
            else:  # spread: least-represented session first
                rest.sort(key=lambda k: per_session[k[0]])
                k = rest.pop(0)
            add(k, stratum)
            need -= 1
    # top up with remaining entries, spreading across sessions
    rest = [k for k in pool if k not in chosen]
    rng.shuffle(rest)
    while len(chosen) < size and rest:
        rest.sort(key=lambda k: per_session[k[0]])
        k = rest.pop(0)
        add(k, "topup")
    chosen_items = list(chosen.items())[:size]
    entries = []
    for k, e in chosen_items:
        e = dict(e)
        e["sampled_for"] = why[k]
        entries.append(e)
    rng.shuffle(entries)  # blind: don't order by stratum
    counts = collections.Counter(s for e in entries for s in e["sampled_for"])
    return entries, counts, len(pool)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--handoff", default=HANDOFF)
    ap.add_argument("--labels-dir", default=None)
    ap.add_argument("--size", type=int, default=60)
    ap.add_argument("--batch", type=int, default=None)
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args(argv)
    if not a.handoff:
        ap.error("set HANDOFF_DIR or pass --handoff (the conversion output folder)")
    ldir = a.labels_dir or os.path.join(a.handoff, "labels")
    labels_file = os.path.join(ldir, "labels.jsonl")
    nums = [int(m.group(1)) for f in glob.glob(os.path.join(ldir, "queue-batch-*.json"))
            for m in [re.search(r"queue-batch-(\d+)\.json$", f)] if m]
    batch = a.batch or (max(nums) + 1 if nums else 1)
    entries, counts, pool_n = build(a.handoff, labels_file, a.size, batch)
    q = {"version": "batch-%d" % batch, "built_from": ROOTS, "entries": entries}
    print("batch-%d: %d entries from a pool of %d, %d sessions" % (
        batch, len(entries), pool_n, len({e["session"] for e in entries})))
    for k, v in sorted(counts.items()):
        print("  %-26s %d" % (k, v))
    if a.dry_run:
        return 0
    os.makedirs(ldir, exist_ok=True)
    for name in ("queue-batch-%d.json" % batch, "queue-current.json"):
        tmp = os.path.join(ldir, name + ".tmp")
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(q, f, ensure_ascii=False, indent=1)
        os.replace(tmp, os.path.join(ldir, name))
    print("wrote", os.path.join(ldir, "queue-batch-%d.json" % batch), "and queue-current.json")
    return 0


if __name__ == "__main__":
    sys.exit(main())
