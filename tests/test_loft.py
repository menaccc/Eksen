"""Real FreeCAD lofts and sweeps with editable native sections and spines."""
import json
import math
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App
import parts
import profiles


def circle(radius, x=0, y=0):
    return dict(type="circle", r=radius, x=x, y=y)


def rect(w, h, x=0, y=0):
    return dict(type="rect", w=w, h=h, x=x, y=y)


def loft(profile, top, length=20, **kwargs):
    return dict(kind="loft", profile=profile, top=top, length=length, **kwargs)


def sweep(profile, path, **kwargs):
    return dict(kind="sweep", profile=profile, path=path, **kwargs)


class TestLoft(unittest.TestCase):
    def setUp(self):
        self.existing = set(App.listDocuments())

    def tearDown(self):
        for name in set(App.listDocuments())-self.existing:
            App.closeDocument(name)

    def build(self, spec=None, model=None):
        normalized = parts.validate(model or {"base": spec})
        self.assertEqual(parts.validate(json.loads(json.dumps(normalized))), normalized)
        self.assertIsNone(parts.cam_model(normalized))
        doc, obj = parts.build(normalized)
        self.assertTrue(obj.Shape.isValid())
        self.assertEqual(len(obj.Shape.Solids), 1)
        self.assertGreater(len(parts.mesh(obj)["faces"]), 5)
        self.assertEqual([o.Name for o in doc.Objects if hasattr(o, "Shape") and o.Visibility], [obj.Name])
        return doc, obj

    def test_loft_offsets_and_mixed_profiles(self):
        _, obj = self.build(loft(circle(9), circle(3, 1, 4), length=-24, z=5))
        self.assertEqual(obj.TypeId, "Part::Loft")
        self.assertAlmostEqual(obj.Shape.Volume, math.pi*(9*9+9*3+3*3)*24/3, 4)
        self.assertAlmostEqual(obj.Shape.BoundBox.ZMax, 29)
        self.assertTrue(all(s.FullyConstrained for s in obj.Sections))
        _, obj = self.build(loft(rect(12, 18), rect(12, 18, 15, 1)))
        self.assertAlmostEqual(obj.Shape.Volume, 12*18*20, 4)
        self.assertAlmostEqual(obj.Shape.BoundBox.ZMin, -20)
        self.build(loft(rect(40, 30), circle(8, 5, 4)))
        self.build(loft(circle(8), rect(25, 20)))

    def test_sweep_xyz_and_diagonal_start(self):
        path = [[0, 0, 0], [0, 0, 25], [20, 0, 25], [20, 15, 25]]
        for profile, area in ((circle(2), 4*math.pi), (rect(6, 5), 30)):
            _, obj = self.build(sweep(profile, path))
            self.assertEqual(obj.TypeId, "Part::Sweep")
            self.assertEqual(obj.Spine[0].TypeId, "Part::Polygon")
            self.assertAlmostEqual(obj.Shape.Volume, area*60, 4)
        _, obj = self.build(sweep(circle(3), [[2, 5, 3], [2, 17, 8]]))
        self.assertAlmostEqual(obj.Shape.Volume, 9*math.pi*13, 4)
        self.assertLess((obj.Shape.CenterOfMass-App.Vector(2, 11, 5.5)).Length, 1e-5)

    def test_boolean_on_side_face(self):
        box = dict(stock=dict(type="rect", w=40, h=36, t=20, r=0))
        doc, body = parts.build(parts.validate(box))
        side = next(p for p in parts.mesh(body)["planes"] if p["normal"][0] > .9999)
        volume = body.Shape.Volume
        App.closeDocument(doc.Name)
        for mode, sign in (("add", 1), ("cut", -1)):
            for spec in (loft(circle(3), circle(3), -sign*8, mode=mode, plane=side),
                         sweep(circle(3), [[0, 0, 0], [0, 0, sign*8]], mode=mode, plane=side)):
                with self.subTest(kind=spec["kind"], mode=mode):
                    _, obj = self.build(model=dict(box, operations=[spec]))
                    self.assertAlmostEqual(obj.Shape.Volume, volume+sign*9*math.pi*8, 4)

    def test_native_reopen_edits(self):
        for spec in (loft(circle(4), circle(4)), sweep(circle(4), [[0, 0, 0], [0, 0, 20]])):
            with self.subTest(kind=spec["kind"]), tempfile.TemporaryDirectory() as folder:
                doc, obj = self.build(spec)
                path = str(Path(folder)/"part.FCStd")
                name = obj.Name
                doc.saveAs(path)
                App.closeDocument(doc.Name)
                doc = App.openDocument(path)
                obj = doc.getObject(name)
                if spec["kind"] == "loft":
                    obj.Sections[1].setDatum(2, App.Units.Quantity("2 mm"))
                    expected = math.pi*(16+8+4)*20/3
                else:
                    obj.Spine[0].Nodes = [App.Vector(), App.Vector(0, 0, 30)]
                    expected = 16*math.pi*30
                doc.recompute()
                self.assertTrue(obj.Shape.isValid())
                self.assertAlmostEqual(obj.Shape.Volume, expected, 5)
                App.closeDocument(doc.Name)

    def test_invalid_sections_paths_and_patterns(self):
        for raw in (loft(circle(-1), circle(1)), loft(rect(3, 1), circle(2), 0),
                    loft(rect(5, 5), {}), loft(circle(1), circle(3), pattern={}),
                    sweep(circle(1), [[0, 0, 0]]),
                    sweep(circle(1), [[0, 0, 0], [5, 0, 0], [1, 0, 0]]),
                    sweep(rect(2, 2), [[0, 0, 0], [3, 0, float("inf")]]),
                    sweep(circle(1), [[0, 0, 0]]*40),
                    sweep(circle(1), [[0, 0, 0], [1, 2, 3]], pattern=dict(type="mirror"))):
            with self.subTest(raw=raw), self.assertRaises(ValueError):
                profiles.validate(raw)


if __name__ == "__main__":
    unittest.main()
