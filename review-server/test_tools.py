"""python3 -I review-server/test_tools.py  (run from the repo root)"""
import importlib.util, json, os, tempfile, unittest

here = os.path.dirname(os.path.abspath(__file__))


def load(name):
    spec = importlib.util.spec_from_file_location(name, os.path.join(here, name + ".py"))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


class T(unittest.TestCase):
    def test_report_and_queue(self):
        rep, bq = load("labels_report"), load("build_queue")
        d = tempfile.mkdtemp()
        lab = os.path.join(d, "labels.jsonl")
        base = {"queue_version": "batch-1", "file": "f.rmgr", "ts": "t"}
        rows = [
            dict(base, type="label", id="full-out/aaaaaaaaaaaa/f.rmgr", session="aaaaaaaaaaaa", match=1, label="good", checker_verdict="desync", checker_reasons=["length_mismatch"], desync_frame=None, note=""),
            dict(base, type="label", id="full-out/bbbbbbbbbbbb/f.rmgr", session="bbbbbbbbbbbb", match=2, label="desync", checker_verdict="ok", checker_reasons=[], desync_frame=900, note="SDs | x"),
            dict(base, type="label", id="full-out/cccccccccccc/f.rmgr", session="cccccccccccc", match=3, label="good", checker_verdict="ok", checker_reasons=[], desync_frame=None, note=""),
            dict(base, type="retract", id="full-out/cccccccccccc/f.rmgr", session="cccccccccccc", match=3),
        ]
        open(lab, "w").write("\n".join(json.dumps(r) for r in rows) + "\n")
        act = rep.active_labels(lab)
        self.assertEqual([r["session"] for r in act], ["aaaaaaaaaaaa", "bbbbbbbbbbbb"])
        self.assertEqual(rep.md_row(act[1]), "| bbbbbbbbbbbb | 2 | desync | from about f900, SDs / x |")
        fx = rep.fixture(act)
        self.assertEqual([x["expect"] for x in fx], ["ok", "not_ok"])
        c = rep.confusion(act)
        self.assertIn("Too strict (checker flagged, you said good): 1 of 1", c)
        self.assertIn("Too loose  (checker said ok, you said desync): 1 of 1", c)
        # retracted/labelled entries are excluded from the next batch
        done = bq.labelled(d, lab)
        self.assertEqual(done, {("aaaaaaaaaaaa", 1), ("bbbbbbbbbbbb", 2)})

    def test_build_skips_incomplete_and_cpu(self):
        bq = load("build_queue")
        d = tempfile.mkdtemp()
        def mk(root, sess, manifest, files=()):
            p = os.path.join(d, root, sess); os.makedirs(p)
            open(os.path.join(p, "manifest.json"), "w").write(manifest)
            for f in files: open(os.path.join(p, f), "w").write("x")
        m = lambda s, **k: json.dumps({"session": s, "matches": [dict({"match": 1, "file": "a.rmgr", "verdict": "ok", "reasons": [], "skipped": None, "frames": 5, "expected_frames": 5, "length_diff": 0}, **k)]})
        mk("full-out", "aaaaaaaaaaaa", m("aaaaaaaaaaaa"), ["a.rmgr"])
        mk("full-out", "bbbbbbbbbbbb", '{"session": "bbb', ["a.rmgr"])  # half-written
        mk("full-out", "cccccccccccc", m("cccccccccccc", skipped="cpu"), ["a.rmgr"])
        mk("round4-out", "aaaaaaaaaaaa", m("aaaaaaaaaaaa"), ["a.rmgr"])
        e = bq.load_entries(d)
        self.assertEqual(list(e), [("aaaaaaaaaaaa", 1)])
        self.assertEqual(e[("aaaaaaaaaaaa", 1)]["root"], "round4-out")


    def test_border_ignores_zero_tolerance(self):
        bq = load("build_queue")
        self.assertIsNone(bq.border({"length_diff": 5, "expected_frames": 100, "tolerance": 0}))


if __name__ == "__main__":
    unittest.main()
