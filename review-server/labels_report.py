#!/usr/bin/env python3 -I
"""Turn labels.jsonl into LABELS.md rows, a check.py regression fixture, and a
confusion summary (checker verdict vs the user's label, by reason code).

    python3 -I review-server/labels_report.py                 # confusion summary + LABELS.md rows to stdout
    python3 -I review-server/labels_report.py --fixture out.json
    python3 -I review-server/labels_report.py --append-md     # append new rows to LABELS.md

Retracted labels are dropped; "skip" is ignored everywhere. Rows already in
LABELS.md (same session+match) are never duplicated.

Fixture format (JSON list): {session, match, file, label, desync_frame, note,
expect, checker_verdict}, where expect is "ok" for a user "good" (the checker
must say ok) and "not_ok" for a user "desync" (suspect or desync). "unsure"
entries are left out because they prove nothing either way.
"""
import argparse, collections, json, os, re, sys

HANDOFF = os.environ.get("HANDOFF_DIR")


def active_labels(path):
    state = collections.OrderedDict()
    if not os.path.exists(path):
        return []
    for line in open(path, encoding="utf-8"):
        try:
            r = json.loads(line)
        except Exception:
            continue
        if r.get("type") == "retract":
            state.pop(r.get("id"), None)
        elif r.get("type") == "label":
            state.pop(r["id"], None)  # latest label moves to the end
            state[r["id"]] = r
    return [r for r in state.values() if r["label"] != "skip"]


def md_row(r):
    note = r.get("note", "").replace("|", "/").replace("\n", " ").strip()
    if r["label"] == "desync" and r.get("desync_frame") is not None:
        note = ("from about f%d" % r["desync_frame"]) + (", " + note if note else "")
    return "| %s | %d | %s | %s |" % (r["session"], r["match"], r["label"], note)


def existing_keys(md_path):
    keys = set()
    if os.path.exists(md_path):
        for line in open(md_path, encoding="utf-8"):
            m = re.match(r"\|\s*([0-9a-f]{8,})\s*\|\s*(\d+)\s*\|", line)
            if m:
                keys.add((m.group(1), int(m.group(2))))
    return keys


def fixture(rows):
    out = []
    for r in rows:
        if r["label"] not in ("good", "desync"):
            continue
        out.append({
            "session": r["session"], "match": r["match"], "file": r["file"],
            "label": r["label"], "desync_frame": r.get("desync_frame"), "note": r.get("note", ""),
            "expect": "ok" if r["label"] == "good" else "not_ok",
            "checker_verdict": r["checker_verdict"],
        })
    return out


def confusion(rows):
    lines = []
    cmp_rows = [r for r in rows if r["label"] in ("good", "desync")]
    lines.append("Checker verdict vs your label (good/desync only; %d of %d labels):" % (len(cmp_rows), len(rows)))
    tab = collections.Counter((r["checker_verdict"], r["label"]) for r in cmp_rows)
    verdicts = sorted({v for v, _ in tab})
    lines.append("  %-10s %6s %7s" % ("checker", "good", "desync"))
    for v in verdicts:
        lines.append("  %-10s %6d %7d" % (v, tab[(v, "good")], tab[(v, "desync")]))
    strict = [r for r in cmp_rows if r["checker_verdict"] != "ok" and r["label"] == "good"]
    loose = [r for r in cmp_rows if r["checker_verdict"] == "ok" and r["label"] == "desync"]
    ok_total = sum(1 for r in cmp_rows if r["checker_verdict"] == "ok")
    flag_total = len(cmp_rows) - ok_total
    lines.append("")
    lines.append("Too strict (checker flagged, you said good): %d of %d flagged" % (len(strict), flag_total))
    lines.append("Too loose  (checker said ok, you said desync): %d of %d ok" % (len(loose), ok_total))
    lines.append("")
    lines.append("By reason code (a match counts under every code it carries):")
    lines.append("  %-20s %5s %7s %9s" % ("code", "good", "desync", "unsure"))
    per = collections.defaultdict(collections.Counter)
    for r in rows:
        codes = r.get("checker_reasons") or ["(none)"]
        for c in codes:
            per[c][r["label"]] += 1
    for c in sorted(per):
        n = per[c]
        flag = ""
        if c != "(none)" and n["good"] > n["desync"]:
            flag = "  <- mostly good: possibly too strict"
        if c == "(none)" and n["desync"]:
            flag = "  <- %d desyncs the checker missed: too loose" % n["desync"]
        lines.append("  %-20s %5d %7d %9d%s" % (c, n["good"], n["desync"], n["unsure"], flag))
    for title, rs in (("Too strict", strict), ("Too loose", loose)):
        if rs:
            lines.append("")
            lines.append(title + " cases:")
            for r in rs:
                lines.append("  %s m%d  checker=%s %s  you=%s %s" % (
                    r["session"], r["match"], r["checker_verdict"], ",".join(r.get("checker_reasons") or []) or "-",
                    r["label"], ("f%d" % r["desync_frame"]) if r.get("desync_frame") is not None else ""))
    return "\n".join(lines)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--labels", default=None, help="default: $HANDOFF_DIR/labels/labels.jsonl")
    ap.add_argument("--md", default=None, help="default: $HANDOFF_DIR/LABELS.md")
    ap.add_argument("--fixture", help="write the regression fixture JSON here")
    ap.add_argument("--append-md", action="store_true", help="append new rows to LABELS.md")
    a = ap.parse_args(argv)
    if (a.labels is None or a.md is None) and not HANDOFF:
        ap.error("set HANDOFF_DIR or pass both --labels and --md")
    a.labels = a.labels or os.path.join(HANDOFF, "labels", "labels.jsonl")
    a.md = a.md or os.path.join(HANDOFF, "LABELS.md")
    rows = active_labels(a.labels)
    have = existing_keys(a.md)
    new = [r for r in rows if (r["session"], r["match"]) not in have]
    print("%d active labels (%d new vs LABELS.md)\n" % (len(rows), len(new)))
    print(confusion(rows))
    print("\nNew LABELS.md rows:")
    for r in new:
        print(md_row(r))
    if a.append_md and new:
        with open(a.md, "a", encoding="utf-8") as f:
            f.write("\n".join(md_row(r) for r in new) + "\n")
        print("appended %d rows to %s" % (len(new), a.md))
    if a.fixture:
        with open(a.fixture, "w", encoding="utf-8") as f:
            json.dump(fixture(rows), f, ensure_ascii=False, indent=1)
        print("wrote fixture", a.fixture)
    return 0


if __name__ == "__main__":
    sys.exit(main())
