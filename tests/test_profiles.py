"""Headless FreeCAD checks for profile geometry and editable exports."""
import math
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App, cad
import profiles


BOX = [[-10, -10], [10, -10], [10, 10], [-10, 10]]
BOSS = [[0, 0], [4, 0], [4, 5], [0, 5]]


def polygon(points=BOX, kind="extrude", **kwargs):
    return dict(kind=kind, profile=dict(type="polygon", points=points), **kwargs)


def circle(x=0, y=0, r=2, kind="extrude", **kwargs):
    return dict(kind=kind, profile=dict(type="circle", x=x, y=y, r=r), **kwargs)


class TestValidation(unittest.TestCase):
    def test_clean(self):
        spec = polygon(BOX+[BOX[0]], length="-2.5", z="3")
        result = profiles.validate(spec)
        self.assertEqual(result["profile"]["points"], BOX)
        self.assertEqual(len(spec["profile"]["points"]), 5)
        self.assertEqual((result["length"], result["z"], result["mode"]), (-2.5, 3, "base"))
        self.assertEqual(profiles.validate(result), result)
        profiles.validate(polygon(BOSS, kind="revolve"))
        profiles.validate(circle(x=-6, kind="revolve", r=3))
        profiles.validate(circle(y=6, kind="revolve", r=3, axis="x"))

    def test_bad_numbers_modes_and_axes(self):
        for spec in [None, {}, {"kind": "extrude"}, {"kind": "revolve", "profile": {}},
                     polygon(length=0), circle(r=0), circle(x=float("inf")), circle(y=True),
                     circle(r=float("nan")), polygon(z=2001), circle(mode="fuse"),
                     polygon(kind="loft"), polygon(kind="revolve", axis="z"),
                     polygon(BOSS, kind="revolve", angle=360.1),
                     polygon(BOSS, kind="revolve", angle=0),
                     polygon(kind="revolve"), polygon(kind="revolve", axis="x"),
                     circle(x=2, kind="revolve"), circle(x=1, kind="revolve"),
                     circle(x=5, y=1, kind="revolve", axis="x")]:
            with self.subTest(spec=spec), self.assertRaises(ValueError):
                profiles.validate(spec)

    def test_self_contacts_and_intersections(self):
        for points in [[], [[0, 0], [2, 0], [0, 0]], [None, None, None],
                       [[0, 0], [1, 0], [2, 0]],
                       [[0, 0], [10, 10], [0, 10], [8, 0]],
                       [[0, 0], [10, 0], [5, 0], [8, 2], [0, 2]],
                       [[0, 0], [10, 0], [10, 2], [3, 0], [0, 2]],
                       [[0, 0], [10, 0], [10, 0], [0, 2]],
                       [[0, 0], [0, 1], [1, 1], [0, 0], [-1, -1], [-1, 0]],
                       [[0, 0], [0.001, 0], [1, 1]], BOX*33]:
            with self.subTest(points=str(points)[:70]), self.assertRaises(ValueError):
                profiles.validate(polygon(points))


class TestNativeProfiles(unittest.TestCase):
    def setUp(self):
        self.existing = set(App.listDocuments())
        self.doc = App.newDocument("TestProfiles")

    def tearDown(self):
        for name in set(App.listDocuments()) - self.existing:
            App.closeDocument(name)

    def solid(self, obj, volume):
        self.assertEqual(len(obj.Shape.Solids), 1)
        self.assertTrue(obj.Shape.isValid())
        self.assertAlmostEqual(obj.Shape.Volume, volume, places=5)
        self.assertTrue(obj.Visibility)

    def test_signed_extrusion_and_concavity(self):
        pts = [[0, 0], [4, 0], [4, 5], [2, 5], [2, 2], [0, 2]]
        for length in (7, -7):
            obj = profiles.make(self.doc, polygon(pts[::-1], length=length, z=3))
            self.solid(obj, 14*7)
            self.assertEqual(obj.TypeId, "Part::Extrusion")
            self.assertEqual(obj.Base.TypeId, "Sketcher::SketchObject")
            self.assertTrue(obj.Base.FullyConstrained)
            self.assertFalse(obj.Base.Visibility)
            self.assertAlmostEqual(obj.Shape.BoundBox.ZMin, min(3, 3-length))
            self.assertAlmostEqual(obj.Shape.BoundBox.ZMax, max(3, 3-length))

    def test_revolve_x_and_y(self):
        # Positive rotation around global X carries +Z towards -Y.
        spec = polygon(BOSS, kind="revolve", axis="x", angle=90, z=9)
        obj = profiles.make(self.doc, spec)
        self.solid(obj, math.pi*25*4/4)
        self.assertEqual(obj.TypeId, "Part::Revolution")
        self.assertAlmostEqual(obj.Shape.BoundBox.YMin, -5)
        self.assertAlmostEqual(obj.Shape.BoundBox.YMax, 0)
        self.assertAlmostEqual(obj.Shape.BoundBox.ZMin, 9)
        self.assertAlmostEqual(obj.Shape.BoundBox.ZMax, 14)
        obj.Source.Placement = App.Placement(App.Vector(0, 0, 15), obj.Source.Placement.Rotation)
        self.doc.recompute()
        self.assertAlmostEqual(obj.Base.z, 15)
        self.assertAlmostEqual(obj.Shape.BoundBox.ZMin, 15)
        obj = profiles.make(self.doc, polygon(BOSS, kind="revolve", angle=90, z=-4))
        self.solid(obj, math.pi*16*5/4)
        self.assertAlmostEqual(obj.Shape.BoundBox.YMin, 0)
        self.assertAlmostEqual(obj.Shape.BoundBox.YMax, 4)
        self.assertAlmostEqual(obj.Shape.BoundBox.ZMin, -4)
        self.assertAlmostEqual(obj.Shape.BoundBox.ZMax, 1)

    def test_cone_and_torus_mesh(self):
        cone = profiles.make(self.doc, polygon([[0, 0], [5, 0], [0, 9]], kind="revolve"))
        self.solid(cone, math.pi*25*9/3)
        self.assertGreater(len(cad.mesh(cone)["faces"]), 2)
        ring = profiles.make(self.doc, circle(kind="revolve", x=-10, y=2, r=3, z=-4))
        self.solid(ring, 2*math.pi**2*10*9)
        self.assertAlmostEqual(ring.Shape.CenterOfMass.z, -2)
        self.assertGreater(len(cad.mesh(ring)["faces"]), 2)

    def test_native_editable_feature_history(self):
        base = profiles.make(self.doc, polygon(length=10))
        boss = profiles.make(self.doc, polygon(BOSS, kind="revolve", mode="add"), base)
        final = profiles.make(self.doc, circle(mode="cut", length=15, z=5), boss)
        self.solid(final, 4000+math.pi*(16*5-4*15))
        self.assertEqual([o.Name for o in self.doc.Objects if o.Visibility], [final.Name])
        with tempfile.TemporaryDirectory() as folder:
            filename = str(Path(folder)/"Sketch.FCStd")
            self.doc.saveAs(filename)
            App.closeDocument(self.doc.Name)
            opened = App.openDocument(filename)
            final = opened.Cut
            self.assertEqual(final.Base.TypeId, "Part::Fuse")
            self.assertEqual(final.Base.Tool.TypeId, "Part::Revolution")
            self.assertTrue(final.Tool.Base.FullyConstrained)
            final.Tool.Base.setDatum(2, App.Units.Quantity("3 mm"))
            final.Base.Base.LengthFwd = 8
            opened.recompute()
            self.solid(final, 3200+math.pi*(16*5-9*13))
            App.closeDocument(opened.Name)

    def test_stock_and_revolved_cut(self):
        doc, stock = cad.build({"stock": dict(type="disc", w=32, t=10)})
        spec = polygon(BOSS, kind="revolve", mode="cut", z=-5)
        self.solid(profiles.make(doc, spec, stock), math.pi*(256*10-16*5))

    def test_failed_booleans_leave_previous_intact(self):
        base = profiles.make(self.doc, polygon(length=5))
        original = [o.Name for o in self.doc.Objects]
        for spec in (circle(mode="add", length=4), circle(mode="cut", x=22),
                     circle(mode="add", x=22), polygon(mode="cut", length=10),
                     polygon([[-1, -12], [1, -12], [1, 12], [-1, 12]], mode="cut"),
                     circle(mode="base")):
            with self.subTest(spec=spec):
                with self.assertRaises(ValueError):
                    profiles.make(self.doc, spec, base)
                self.doc.recompute()
                self.solid(base, 2000)
                self.assertEqual([o.Name for o in self.doc.Objects], original)
        with self.assertRaises(ValueError):
            profiles.make(self.doc, circle(mode="add"))
        with self.assertRaises(ValueError):
            profiles.make(App.newDocument("Other"), circle(mode="cut"), base)


if __name__ == "__main__":
    unittest.main()
