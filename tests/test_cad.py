"""Run under FreeCAD's Python, e.g. /usr/bin/python3 -m unittest discover -s tests."""
import math
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App, cad
import Part


def model(*features, stock=None):
    return dict(stock=stock or dict(type="rect", w=120, h=80, t=14, r=8),
                features=list(features))


def hole(x=0, y=0, ident="H1", d=8, **kwargs):
    return dict(id=ident, type="hole", x=x, y=y, d=d, **kwargs)


def pocket(x=-28, y=0, w=32, h=16, r=4, depth=5):
    return dict(id="P1", type="pocket", x=x, y=y, w=w, h=h, r=r, depth=depth)


class TestValidation(unittest.TestCase):
    def test_normalize(self):
        original = model(hole(depth=99), stock=dict(type="disc", w=72, t=10, h=30))
        clean = cad.validate(original)
        self.assertEqual(clean["stock"], dict(type="disc", w=72, t=10, h=72, r=36))
        self.assertEqual(clean["features"][0]["depth"], 10)
        self.assertEqual(original["features"][0]["depth"], 99)
        self.assertEqual(cad.validate(clean), clean)

    def test_invalid(self):
        for item in (None, {}, model(None), model(hole(), hole(12)),
                     model(hole(through=1)), model(hole(d=math.inf)),
                     model(hole(x=True)), model(hole(y=math.nan)),
                     model(hole(d=-5)), model(pocket(depth=14)), model(pocket(r=9)),
                     model(pocket(depth=13.96)), model(hole(d=0.001)),
                     model(*[hole(ident=str(i)) for i in range(65)])):
            with self.subTest(item=str(item)[:85]), self.assertRaises(ValueError):
                cad.validate(item)

    def test_true_corner_and_wall_clearance(self):
        # Both holes fit the stock bounding box; the first clips its round corner.
        with self.assertRaises(ValueError):
            cad.validate(model(hole(57, 37, d=4)))
        cad.validate(model(hole(56, 36, d=4)))
        cad.validate(model(hole(55.95)))
        with self.assertRaises(ValueError):
            cad.validate(model(hole(55.96)))
        with self.assertRaises(ValueError):
            cad.validate(model(hole(15, 15), stock=dict(type="disc", w=50, t=2)))
        cad.validate(model(hole(15, 14), stock=dict(type="disc", w=50, t=2)))

    def test_feature_overlap(self):
        with self.assertRaises(ValueError):
            cad.validate(model(hole(), pocket(x=0)))
        with self.assertRaises(ValueError):
            cad.validate(model(hole(), hole(8.04, ident="H2")))
        cad.validate(model(hole(), hole(8.05, ident="H2")))
        # Rounded corners clear even though bounding boxes overlap.
        cad.validate(model(pocket(x=0, w=40, h=20, r=10), hole(19, 9, d=4)))
        with self.assertRaises(ValueError):
            cad.validate(model(pocket(x=0, w=40, h=20, r=10), hole(18, 8, d=4)))


class TestNativeCAD(unittest.TestCase):
    def setUp(self):
        self.existing = set(App.listDocuments())

    def tearDown(self):
        for name in set(App.listDocuments()) - self.existing:
            App.closeDocument(name)

    def test_solid_profiles(self):
        for w, h, r in ((60, 40, 0), (60, 40, 8), (60, 40, 20),
                        (40, 60, 20), (40, 40, 20)):
            with self.subTest(w=w, h=h, r=r):
                doc, obj = cad.build(model(stock=dict(type="rect", w=w, h=h, r=r, t=6)))
                area = w*h - (4-math.pi)*r*r
                perimeter = 2*(w+h) - (8-2*math.pi)*r
                self.assertAlmostEqual(obj.Shape.Volume, 6*area, 5)
                self.assertAlmostEqual(obj.Shape.Area, 2*area + 6*perimeter, 5)
                self.assertAlmostEqual(obj.Shape.BoundBox.ZMax, 0)
                self.assertAlmostEqual(obj.Shape.BoundBox.ZMin, -6)
                App.closeDocument(doc.Name)

    def test_mesh_and_cuts(self):
        doc, obj = cad.build(model(hole(), pocket(), hole(31, 0, "H2", through=False, depth=2)))
        mesh = cad.mesh(obj)
        v = 14*(120*80-(4-math.pi)*64) - 5*(32*16-(4-math.pi)*16) - 16*math.pi*16
        self.assertAlmostEqual(mesh["volume"], v, 5)
        self.assertGreater(len(mesh["edges"]), 10)
        self.assertTrue(all(len(edge)>=2 for edge in mesh["edges"]))
        self.assertTrue(all(len(f)==3 and min(f)>=0 and max(f)<len(mesh["vertices"])
                            for f in mesh["faces"]))
        self.assertEqual(len(obj.Shape.Solids), 1)
        self.assertFalse(obj.Shape.isInside(App.Vector(0,0,-13), 1e-6, False))
        self.assertTrue(obj.Shape.isInside(App.Vector(31,0,-13), 1e-6, False))
        self.assertFalse(obj.Shape.isInside(App.Vector(31,0,-1), 1e-6, False))

    def test_reopen_edit_export(self):
        with tempfile.TemporaryDirectory() as folder:
            doc, obj = cad.build(model(hole(), pocket(r=8)))
            v = obj.Shape.Volume
            for fmt in ("step", "stl", "dxf", "fcstd"):
                path = Path(folder) / ("parca." + ("FCStd" if fmt == "fcstd" else fmt))
                cad.export(doc, obj, fmt, path)
                self.assertGreater(path.stat().st_size, 300)
                if fmt == "step":
                    imported = Part.read(str(path))
                    self.assertTrue(imported.isValid())
                    self.assertAlmostEqual(imported.Volume, v, 4)
                elif fmt == "dxf":
                    tags = path.read_text("ascii").splitlines()
                    self.assertIn("$INSUNITS", tags)
                    self.assertEqual(tags.count("CIRCLE"), 1)
                    self.assertGreaterEqual(tags.count("ARC"), 6)
                    self.assertIn("CUT", tags)
                    self.assertIn("OUTLINE", tags)
            App.closeDocument(doc.Name)
            doc = App.openDocument(str(path))
            doc.recompute()
            self.assertAlmostEqual(doc.Result.Shape.Volume, v, 5)
            self.assertEqual([o.Name for o in doc.Objects if hasattr(o, "Shape") and o.Visibility],
                             ["Result"])
            doc.Dimensions.StockWidth = 130
            doc.Dimensions.StockRadius = 5
            doc.Dimensions.Feat001Diameter = 10
            doc.Dimensions.Feat002Depth = 6
            doc.Dimensions.Feat002Width = 36
            doc.recompute()
            v = 14*(130*80-(4-math.pi)*25 - math.pi*25) - 6*(36*16-(4-math.pi)*64)
            self.assertTrue(doc.Result.Shape.isValid())
            self.assertAlmostEqual(doc.Result.Shape.Volume, v, 4)
            App.closeDocument(doc.Name)


if __name__ == "__main__":
    unittest.main()
