"""Regressions against the real FreeCAD kernel and its native project format."""
import math
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App, cad
import finishes
import Part


def operation(edges, kind="fillet", value=1, **extra):
    return dict(type=kind, value=value, edges=edges, **extra)


def selection(obj, predicate):
    mesh = cad.mesh(obj)
    ids = finishes.edge_ids(obj, mesh)
    return [(i, k) for i, k in zip(ids, mesh["edgeKeys"]) if predicate(obj.Shape.Edges[i - 1])]


class TestFinishes(unittest.TestCase):
    def build(self, **kwargs):
        stock = dict(type="rect", w=80, h=45, t=10, r=0)
        stock.update(kwargs)
        doc, base = cad.build(dict(stock=stock))
        name = doc.Name
        self.addCleanup(lambda: name in App.listDocuments() and App.closeDocument(name))
        return doc, base

    def test_validate(self):
        raw = [operation([1, 2], value="2.25", keys=["a" * 24, "b" * 24])]
        normalized = finishes.validate(raw)
        self.assertEqual(normalized[0]["value"], 2.25)
        self.assertEqual(finishes.validate(normalized), normalized)
        self.assertEqual(raw[0]["value"], "2.25")
        invalid = [None, {}, [None], [operation([1])] * 65,
                   [operation([1], kind="unknown")],
                   [operation([1], keys=[])], [operation([1], keys=["bad"])]]
        invalid += [[operation(edges)] for edges in
                    (None, 3, [], [0], [-1], [2.5], [True], [1, 1], list(range(1, 258)))]
        invalid += [[operation([1], value=v)] for v in
                    (None, {}, "", True, 0, -4, 0.001, 2001, 10**500, math.inf, math.nan)]
        for item in invalid:
            with self.subTest(item=str(item)[:50]), self.assertRaises(ValueError):
                finishes.validate(item)

    def test_multiselect_and_volume(self):
        for kind, loss in (("fillet", 1 - math.pi / 4), ("chamfer", 0.5)):
            doc, base = self.build()
            self.assertIs(finishes.make(doc, base, []), base)
            corners = selection(base, lambda e: e.BoundBox.ZLength > 9.9)
            self.assertEqual(len(corners), 4)
            ids, keys = zip(*corners)
            step = operation(list(ids), kind, 2, keys=list(keys))
            obj = finishes.make(doc, base, [step])
            self.assertEqual(obj.TypeId, "Part::" + kind.title())
            self.assertEqual(obj.Base.Name, base.Name)
            self.assertEqual(len(obj.Edges), 4)
            self.assertAlmostEqual(obj.Shape.Volume, 80 * 45 * 10 - loss * 2**2 * 4 * 10)
            self.assertFalse(base.Visibility)
            self.assertTrue(obj.Visibility)

    def test_circle_mapping_and_seam(self):
        doc, base = self.build(type="disc")
        mesh = cad.mesh(base)
        ids = finishes.edge_ids(base, mesh)
        self.assertEqual(len(ids), 2)
        self.assertEqual(len(set(mesh["edgeKeys"])), 2)
        self.assertEqual(len(base.Shape.Edges), 3)
        for path, i in zip(mesh["edges"], ids):
            edge = base.Shape.Edges[i - 1]
            self.assertIsInstance(edge.Curve, Part.Circle)
            self.assertAlmostEqual(path[0][2], edge.CenterOfMass.z)
        seam, = set(range(1, 4)).difference(ids)
        with self.assertRaisesRegex(ValueError, "iki yüz"):
            finishes.make(doc, base, [operation([seam])])
        obj = finishes.make(doc, base, [operation(ids, "chamfer", 1)])
        self.assertTrue(obj.Shape.isValid())
        self.assertLess(obj.Shape.Volume, base.Shape.Volume)

    def test_arc_and_tangent(self):
        doc, base = self.build(r=5)
        tangent, _ = selection(base, lambda e: e.BoundBox.ZLength > 9.9)[0]
        with self.assertRaisesRegex(ValueError, "teğet"):
            finishes.make(doc, base, [operation([tangent])])
        arc, key = selection(base, lambda e: isinstance(e.Curve, Part.Circle))[0]
        obj = finishes.make(doc, base, [operation([arc], keys=[key])])
        self.assertLess(obj.Shape.Volume, base.Shape.Volume)
        self.assertTrue(obj.Shape.isValid())
        self.assertTrue(selection(obj, lambda e: True))

    def test_selection_keys(self):
        doc, base = self.build()
        edges = selection(base, lambda e: True)
        index, key = edges[0]
        step = operation([edges[-1][0]], keys=[key])
        # Geometry match takes precedence over a stale position in Edges.
        obj = finishes.make(doc, base, [step])
        self.assertEqual(obj.Edges[0][0], index)
        other_doc, shifted = self.build(w=90)
        with self.assertRaisesRegex(ValueError, "yeniden seçin"):
            finishes.make(other_doc, shifted, [step])
        with self.assertRaisesRegex(ValueError, "yeniden seçin"):
            finishes.make(other_doc, shifted, [operation([999])])

    def test_failure_rolls_back_native_features(self):
        doc, base = self.build()
        start = [o.Name for o in doc.Objects]
        top, _ = selection(base, lambda e: e.BoundBox.ZMin > -1e-6)[0]
        for kind in ("fillet", "chamfer"):
            with self.assertRaisesRegex(ValueError, "uygulanamadı"):
                finishes.make(doc, base, [operation([top], kind, 11)])
            with self.assertRaisesRegex(ValueError, "2. adım"):
                finishes.make(doc, base, [operation([top], kind), operation([999])])
            self.assertEqual(start, [o.Name for o in doc.Objects])
            self.assertTrue(base.Visibility)
            self.assertTrue(base.Shape.isValid())

    def test_native_round_trip(self):
        doc, base = self.build()
        top, key = selection(base, lambda e: e.BoundBox.ZMin > -1e-6)[0]
        first = operation([top], keys=[key])
        fillet = finishes.make(doc, base, [first])
        bottom, key = selection(fillet, lambda e: e.BoundBox.ZMax < -9.999)[0]
        second = operation([bottom], "chamfer", 0.5, keys=[key])
        # Simulate rebuilding the entire history on a fresh model.
        new_doc, stock = self.build()
        obj = finishes.make(new_doc, stock, [first, second])
        name, volume = obj.Name, obj.Shape.Volume
        with tempfile.TemporaryDirectory() as tmp:
            path = str(Path(tmp) / "edge.FCStd")
            cad.export(new_doc, obj, "fcstd", path)
            App.closeDocument(new_doc.Name)
            reopened = App.openDocument(path)
            try:
                saved = reopened.getObject(name)
                saved.Base.touch()
                reopened.recompute()
                self.assertEqual(saved.TypeId, "Part::Chamfer")
                self.assertEqual(saved.Base.TypeId, "Part::Fillet")
                self.assertEqual(saved.Base.Base.TypeId, "Part::Box")
                self.assertEqual(len(saved.Shape.Solids), 1)
                self.assertTrue(saved.Shape.isValid())
                self.assertAlmostEqual(saved.Shape.Volume, volume)
            finally:
                App.closeDocument(reopened.Name)


if __name__ == "__main__":
    unittest.main()
