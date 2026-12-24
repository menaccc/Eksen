"""ARI-024 · geometric descendants of an active or suppressed native feature."""
from copy import deepcopy
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App
import cad
import dependencies9
import parts
import treeops


def circle(z, length, radius, x=0, off=True, **kwargs):
    return dict(kind="extrude", mode="cut" if length > 0 else "add", z=z,
                length=length, profile=dict(type="circle", x=x, y=0, r=radius),
                node={"off": off}, **kwargs)


def hole(ident, x, after, off=True):
    return dict(type="hole", id=ident, x=x, y=0, d=4, through=True,
                after9=after, node={"off": off})


def plate(ops=(), cuts=(), edge=()):
    return dict(stock=dict(type="rect", w=60, h=40, t=10, r=0),
                operations=list(ops), features=list(cuts), finishing=list(edge))


class Dependencies9(unittest.TestCase):
    def setUp(self):
        self.open_doc = App.newDocument("UnrelatedProject")
        self.addCleanup(App.closeDocument, self.open_doc.Name)
        self.existing = set(App.listDocuments())

    def tearDown(self):
        self.assertEqual(set(App.listDocuments()), self.existing)

    def check(self, model, key, ids, skipped=()):
        source = deepcopy(model)
        result = dependencies9.run({"model": model, "id": key})
        self.assertEqual(result, {"ids": ids, "skipped": list(skipped)})
        self.assertEqual(model, source)
        self.assertEqual(set(App.listDocuments()), self.existing)
        # Confirm the suggested activation is actually buildable.
        clean = parts.validate(model)
        for group, i, row in treeops.ordered(clean):
            ident = row.get("id") or ("@s" if group == "operations" else "@f")+str(i)
            if ident in ids:
                row.pop("node", None)
        doc, tip = parts.build(clean)
        try:
            self.assertTrue(tip.Shape.isValid())
            self.assertEqual(len(tip.Shape.Solids), 1)
        finally:
            App.closeDocument(doc.Name)

    def test_two_bosses_and_blind_cut(self):
        for off in (True, False):
            with self.subTest(off=off):
                ops = [circle(0, -5, 8, off=off), circle(5, -4, 4, off=off),
                       circle(9, 2, 2, off=off), circle(0, 8, 2, x=18)]
                model = plate(ops, [hole("independent", -18, 3)])
                self.check(model, "@s0", ["@s0", "@s1", "@s2"])

    def test_both_branches_can_cut_but_depth_changes(self):
        ops = [circle(0, -5, 8), circle(5, 9, 3), circle(0, 2, 1, x=5)]
        self.check(plate(ops), "@s0", ["@s0", "@s1"])
        self.check(plate(ops[:1], [hole("middle", 0, 1), hole("edge", 20, 1)]),
                   "@s0", ["@s0", "middle"])

    def test_stock_cut_parent_and_larger_counterbore(self):
        model = plate([circle(0, 3, 5)], [hole("h", 0, 0), hole("k", 15, 0)])
        self.check(model, "h", ["h", "@s0"])

    def test_independent_disabled_rows_do_not_become_supports(self):
        # Removing the unrelated disabled boss must not block the real child.
        ops = [circle(0, -5, 8), circle(0, -5, 4, x=18),
               circle(5, -2, 2, x=18), circle(5, -3, 3)]
        self.check(plate(ops), "@s0", ["@s0", "@s3"], ["@s2"])

    def test_invalid_future_rows_skip_and_restore_trial_documents(self):
        ops = [circle(0, -5, 8), circle(0, -3, 3, x=60), circle(5, -3, 3),
               circle(0, 10, 4, x=18, off=False), circle(8, 2, 1)]
        cuts = [hole("empty", 18, 4), hole("independent", -16, 4)]
        self.check(plate(ops, cuts), "@s0", ["@s0", "@s2", "@s4"], ["@s1", "empty"])

    def test_finishing_key_depends_on_the_boss(self):
        doc, tip = parts.build(parts.validate(plate([circle(0, -5, 8, off=False)])))
        try:
            data = parts.mesh(tip)
            edge = next(i for i, pts in enumerate(data["edges"])
                        if all(abs(p[2]-5) < 1e-5 for p in pts))
            step = dict(type="chamfer", value=1, edges=[data["edgeIds"][edge]],
                        keys=[data["edgeKeys"][edge]], node={"off": True})
        finally:
            App.closeDocument(doc.Name)
        self.check(plate([circle(0, -5, 8)], edge=[step]), "@s0", ["@s0", "@f0"])

    def test_selected_finish_changes_downstream_hole(self):
        scale = dict(type="scale", value=1.2, node={"off": True})
        self.check(plate(cuts=[hole("h", 0, 1)], edge=[scale]), "@f0", ["@f0", "h"])

    def test_equal_volume_relocated_cuts_are_different(self):
        docs = []
        try:
            changes = []
            for x in (-2, 2, -2):
                doc, base = parts.build(parts.validate(plate()))
                docs.append(doc.Name)
                row = parts.validate(plate(cuts=[hole("h", x, 0)]))["features"][0]
                change = cad.append_cut(doc, base, row, 1)
                changes.append((base, change))
            event = ("features", 0, row)
            self.assertFalse(dependencies9._same_change(*changes[0], *changes[1], event, None))
            self.assertTrue(dependencies9._same_change(*changes[0], *changes[2], event, None))
        finally:
            for name in docs:
                App.closeDocument(name)

    def test_missing_parent_or_invalid_selection(self):
        hidden = circle(0, -5, 8)
        child = circle(5, -3, 4)
        with self.assertRaisesRegex(ValueError, "Seçili unsur etkinleştirilemedi"):
            dependencies9.run(dict(model=plate([hidden, child]), id="@s1"))
        with self.assertRaisesRegex(ValueError, "Önceki unsurlar oluşturulamadı"):
            dependencies9.run(dict(model=plate([circle(0, -2, 2, x=90, off=False), child]), id="@s1"))
        for key in ("@s99", "missing", "stock", None):
            with self.subTest(key=key), self.assertRaises(ValueError):
                dependencies9.run(dict(model=plate([hidden, child]), id=key))


if __name__ == "__main__":
    unittest.main()
