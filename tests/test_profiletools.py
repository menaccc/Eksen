"""FreeCAD validation, exact loop geometry and advanced end conditions."""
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


PI = math.pi
RECT = dict(type="polygon", points=[[-20, -15], [20, -15], [20, 15], [-20, 15]])
CIRCLE = dict(type="circle", x=0, y=0, r=3)
STOCK = dict(type="rect", w=60, h=40, t=20, r=0)


def plane(z, angle=0):
    s = math.sin(math.radians(angle))
    c = math.cos(math.radians(angle))
    return dict(id=0, origin=[0, 0, z], normal=[s, 0, c], u=[c, 0, -s], v=[0, 1, 0])


def spec(profile=CIRCLE, kind="extrude", **options):
    return {"kind": kind, "profile": profile, "length": 10, **options}


class TestProfileTools(unittest.TestCase):
    def setUp(self):
        self.docs = set(App.listDocuments())

    def tearDown(self):
        for name in set(App.listDocuments())-self.docs:
            App.closeDocument(name)

    def build(self, raw, cut=False):
        model = (dict(stock=STOCK, operations=[dict(raw, mode="cut")]) if cut
                 else dict(base=raw))
        clean = parts.validate(model)
        self.assertEqual(parts.validate(json.loads(json.dumps(clean))), clean)
        self.assertIsNone(parts.cam_model(clean))
        doc, obj = parts.build(clean)
        self.assertTrue(obj.Shape.isValid())
        self.assertEqual(len(obj.Shape.Solids), 1)
        self.assertGreater(len(parts.mesh(obj)["faces"]), 0)
        self.assertEqual([o.Name for o in doc.Objects if hasattr(o, "Shape") and o.Visibility], [obj.Name])
        return doc, obj

    def test_multiple_exact_contours_and_reopen(self):
        inner = [dict(CIRCLE, x=-12), dict(type="ellipse", x=8, y=6, rx=7, ry=3, angle=21),
                 dict(type="slot", x=5, y=-8, w=12, h=4, angle=-10)]
        doc, obj = self.build(spec(RECT, innerProfiles=inner))
        area = 1200-9*PI-21*PI-(32+4*PI)
        self.assertEqual(len(obj.Base.Shape.Wires), 4)
        self.assertTrue(obj.Base.FullyConstrained)
        self.assertAlmostEqual(obj.Shape.Volume, area*10, 4)
        with tempfile.TemporaryDirectory() as folder:
            path = str(Path(folder)/"Contours.FCStd")
            doc.saveAs(path)
            App.closeDocument(doc.Name)
            opened = App.openDocument(path)
            opened.Extrude.LengthFwd = 15
            opened.recompute()
            self.assertAlmostEqual(opened.Extrude.Shape.Volume, area*15, 4)
            App.closeDocument(opened.Name)

    def test_bad_loops(self):
        for loops in [[dict(CIRCLE, x=17)], [dict(CIRCLE, x=18)], [dict(CIRCLE, x=45)],
                      [CIRCLE, dict(CIRCLE, x=5)], [CIRCLE, dict(CIRCLE, r=1)],
                      [CIRCLE]*25]:
            with self.subTest(loops=loops), self.assertRaises(ValueError):
                self.build(spec(RECT, innerProfiles=loops))

    def test_revolve_hollow(self):
        circle = dict(CIRCLE, x=16, r=7)
        inner = dict(CIRCLE, x=16, r=3)
        _, obj = self.build(spec(circle, "revolve", innerProfiles=[inner]))
        self.assertAlmostEqual(obj.Shape.Volume, 2*PI*16*PI*(49-9), 4)
        _, wall = self.build(spec(circle, "revolve", thin=2))
        self.assertAlmostEqual(wall.Shape.Volume, 2*PI*16*PI*(49-25), 4)

    def test_rounded_corners(self):
        for p, expected in [(dict(RECT, r=3), 4), (dict(RECT, radii=[3, 0, 0, 0]), 1),
                            (dict(RECT, points=RECT["points"][::-1], r=3), 4)]:
            _, obj = self.build(spec(p))
            self.assertAlmostEqual(obj.Shape.Volume, (1200-expected*9*(1-PI/4))*10, 5)
        for p in [dict(RECT, r=21), dict(RECT, radii=[1, 2])]:
            with self.assertRaises(ValueError):
                self.build(spec(p))

    def test_open_thin_and_closed_wall(self):
        for points, length in [([[2, 3], [8, 11]], 10), ([[0, 0], [12, 0], [12, 7]], 19)]:
            _, obj = self.build(spec(dict(type="polygon", points=points), thin=2, open=True))
            self.assertAlmostEqual(obj.Shape.Volume, (length*2+PI)*10, 4)
        _, obj = self.build(spec(RECT, thin=2))
        self.assertAlmostEqual(obj.Shape.Volume, (1200-36*26)*10, 4)
        _, obj = self.build(spec(CIRCLE, thin=-2))
        self.assertAlmostEqual(obj.Shape.Volume, (25-9)*PI*10, 4)

    def test_taper_two_distances(self):
        _, obj = self.build(spec(taper=5))
        radius = 3+10*math.tan(math.radians(5))
        self.assertAlmostEqual(obj.Shape.Volume, PI*10*(9+3*radius+radius*radius)/3, 4)
        _, obj = self.build(spec(end="two", reverseLength=7))
        self.assertAlmostEqual(obj.Shape.BoundBox.ZMax, 7)
        self.assertAlmostEqual(obj.Shape.BoundBox.ZMin, -10)

    def test_face_and_offset(self):
        for args, distance in [(dict(end="face", endPlane=plane(-6)), 6),
                               (dict(end="face", endPlane=plane(-8, 30)), 8),
                               (dict(end="offset", endPlane=plane(-12), endOffset=3), 9),
                               (dict(start=plane(-3), z=1, end="face", endPlane=plane(-6)), 4),
                               (dict(end="both", z=-11), 20),
                               (dict(end="next"), 20)]:
            with self.subTest(args=args):
                _, obj = self.build(spec(**args), True)
                self.assertAlmostEqual(obj.Shape.Volume, 48000-PI*9*distance, 4)
                if args.get("endPlane") and args["endPlane"]["normal"][0]:
                    self.assertEqual(obj.Tool.TypeId, "Part::Cut")
                    self.assertGreater(obj.Tool.Shape.BoundBox.ZLength, distance)

    def test_asymmetric_and_symmetric_revolve(self):
        p = dict(type="polygon", points=[[0, 0], [3, 0], [3, 5], [0, 5]])
        for mode, angle, ymax in (("two", 135, 3), ("mid", 90, 3/math.sqrt(2))):
            _, obj = self.build(spec(p, "revolve", angle=90, angleMode=mode, reverseAngle=45))
            self.assertAlmostEqual(obj.Shape.Volume, PI*9*5*angle/360, 4)
            self.assertAlmostEqual(obj.Shape.BoundBox.YMin, -3/math.sqrt(2), 5)
            self.assertAlmostEqual(obj.Shape.BoundBox.YMax, ymax, 5)

    def test_invalid_options(self):
        for raw in (spec(end="next"), spec(end="both"), spec(end="face"),
                    spec(start=plane(-6, 45)), spec(end="two", reverseLength=0),
                    spec(RECT, open=True), spec(RECT, thin=1, innerProfiles=[CIRCLE]),
                    spec(RECT, open=True, thin=1, taper=3),
                    spec(RECT, end="offset", endPlane=plane(-7)),
                    spec(dict(CIRCLE, x=8), kind="revolve", angle=300, angleMode="two", reverseAngle=120)):
            with self.subTest(raw=raw), self.assertRaises(ValueError):
                profiles.validate(raw)


if __name__ == "__main__":
    unittest.main()
