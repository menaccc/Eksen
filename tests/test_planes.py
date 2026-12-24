"""Native pickable planar faces, local sketches and ordered edge operations."""
import json
import math
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App
import Part
import exchange
import parts
import planes
import profiles
import stepio


V = App.Vector
BOX = dict(stock=dict(type="rect", w=50, h=60, t=20, r=0))
XY = dict(id=0, origin=[0, 0, 0], normal=[0, 0, 1], u=[1, 0, 0], v=[0, 1, 0])


def hole(plane, length=3, mode="cut", **kwargs):
    return dict(kind="extrude", mode=mode, plane=plane, length=length,
                profile=dict(type="circle", x=1, y=2, r=2), **kwargs)


def face(mesh, normal):
    return next(p for p in mesh["planes"] if (V(*p["normal"])-normal).Length < 1e-6)


class TestPlanes(unittest.TestCase):
    def setUp(self):
        self.existing = set(App.listDocuments())

    def tearDown(self):
        for name in set(App.listDocuments())-self.existing:
            App.closeDocument(name)

    def build(self, raw):
        model = parts.validate(raw)
        self.assertEqual(parts.validate(json.loads(json.dumps(model))), model)
        return parts.build(model)

    def verify(self, obj):
        mesh = parts.mesh(obj)
        self.assertEqual(len(mesh["edgeIds"]), len(mesh["edges"]))
        self.assertEqual(len(mesh["edgeKeys"]), len(mesh["edges"]))
        self.assertEqual(len(mesh["facePlanes"]), len(mesh["faces"]))
        self.assertGreater(len(mesh["faces"]), 0)
        info = {p["id"]: p for p in mesh["planes"]}
        self.assertEqual(set(mesh["facePlanes"])-{0}, set(info))
        for i, p in info.items():
            planes.validate(p)
            self.assertAlmostEqual(p["area"], obj.Shape.Faces[i-1].Area)
            self.assertTrue(p["loops"])
            for loop in p["loops"]:
                self.assertGreaterEqual(len(loop), 4)
                self.assertEqual(loop[0], loop[-1])
        for row, i in zip(mesh["faces"], mesh["facePlanes"]):
            if i:
                p = info[i]
                n, center = V(*p["normal"]), V(*p["origin"])
                for j in row:
                    distance = (V(*mesh["vertices"][j])-center).dot(n)
                    self.assertLess(abs(distance), 1e-5)
        return mesh

    def test_six_sides_signed_tools(self):
        _, body = self.build(BOX)
        surface = self.verify(body)
        self.assertEqual(len(surface["planes"]), 6)
        self.assertNotIn(0, surface["facePlanes"])
        for plane in surface["planes"]:
            n = V(*plane["normal"])
            span = next(dim for k, dim in enumerate((50, 60, 20)) if abs(n[k]) > .9)
            center = V(0, 0, -10)+n*(span/2)
            self.assertLess((V(*plane["origin"])-center).Length, 1e-7)
            for operation, depth in ((hole(plane, end="through"), span),
                                     (hole(plane, z=1), 2),
                                     (hole(plane, -3, "add"), -3)):
                with self.subTest(normal=list(n), depth=depth):
                    model = dict(BOX, operations=[operation])
                    doc, obj = self.build(model)
                    self.assertIsNone(parts.cam_model(parts.validate(model)))
                    self.assertAlmostEqual(obj.Shape.Volume, 60000-4*math.pi*depth, 5)
                    self.assertTrue(obj.Shape.isValid())
                    mesh = self.verify(obj)
                    self.assertIn(0, mesh["facePlanes"])
                    self.assertEqual(len(face(mesh, n)["loops"]), 2)
                    App.closeDocument(doc.Name)

    def test_sloped_step_face_reopen(self):
        rotation = App.Rotation(V(1, 2, 3), 38)
        block = Part.makeBox(30, 40, 10)
        offset = V(22, -31, 14)
        block.Placement = App.Placement(offset, rotation)
        with tempfile.TemporaryDirectory() as folder:
            step = Path(folder)/"Sloped.step"
            block.exportStep(str(step))
            model = exchange.as_model(stepio.load(step))
            _, stock = self.build(model)
            mesh = self.verify(stock)
            self.assertEqual(len(mesh["planes"]), 6)
            n = rotation.multVec(V(0, 0, 1))
            top = face(mesh, n)
            self.assertLess((V(*top["origin"])-offset-rotation.multVec(V(15, 20, 10))).Length, 1e-6)
            doc, obj = self.build(dict(model, operations=[hole(top, end="through")]))
            self.assertAlmostEqual(obj.Shape.Volume, 12000-40*math.pi, 4)
            self.verify(obj)
            project = str(Path(folder)/"Sloped.FCStd")
            doc.saveAs(project)
            App.closeDocument(doc.Name)
            saved = App.openDocument(project)
            saved.recompute()
            self.assertAlmostEqual(saved.Cut.Shape.Volume, 12000-40*math.pi, 4)
            self.assertLess((saved.Cut.Tool.Dir+n).Length, 1e-7)
            saved.Cut.Tool.Base.setDatum(2, App.Units.Quantity("1 mm"))
            saved.recompute()
            self.assertAlmostEqual(saved.Cut.Shape.Volume, 12000-10*math.pi, 4)
            App.closeDocument(saved.Name)

    def test_finished_body_then_new_sketch_and_another_finish(self):
        _, raw = self.build(BOX)
        flat = self.verify(raw)
        for kind in ("fillet", "chamfer"):
            with self.subTest(kind=kind):
                feature = dict(type=kind, value=1, edges=[flat["edgeIds"][0]],
                               keys=[flat["edgeKeys"][0]])
                model = dict(BOX, finishing=[feature])
                _, finished = self.build(model)
                source = self.verify(finished)
                plane = face(source, V(0, 0, 1))
                model["operations"] = [hole(plane)]
                model = parts.validate(model)
                self.assertEqual(model["operations"][0]["finishCount"], 1)
                _, drilled = self.build(model)
                self.assertAlmostEqual(drilled.Shape.Volume, finished.Shape.Volume-12*math.pi, 5)
                result = self.verify(drilled)
                # The new round edge did not exist when the first finish ran.
                index = next(i for i, e in enumerate(result["edges"])
                             if len(e) > 10 and abs(e[0][2]) < 1e-6 and abs(e[0][0]) < 10)
                model["finishing"].append(dict(type="chamfer", value=.3,
                    edges=[result["edgeIds"][index]], keys=[result["edgeKeys"][index]]))
                _, last = self.build(model)
                self.assertLess(last.Shape.Volume, drilled.Shape.Volume)
                self.assertEqual(last.Base.TypeId, "Part::Cut")
                self.verify(last)

    def test_reference_planes_mid_and_revolution(self):
        plane = dict(XY, origin=[8, 7, 6], u=[0, 1, 0], v=[0, 0, 1], normal=[1, 0, 0])
        _, sym = self.build(dict(base=hole(plane, length=12, mode="base", z=3, end="mid")))
        self.assertAlmostEqual(sym.Shape.BoundBox.XMin, 5)
        self.assertAlmostEqual(sym.Shape.BoundBox.XMax, 17)
        self.assertTrue(sym.Symmetric)
        base = dict(kind="revolve", mode="base", angle=180, axis="y", plane=plane, z=3,
                    profile=dict(type="polygon", points=[[0, 0], [4, 0], [4, 5], [0, 5]]))
        _, obj = self.build(dict(base=base))
        self.assertAlmostEqual(obj.Shape.Volume, 40*math.pi, 5)
        self.assertLess((obj.Axis-V(0, 0, 1)).Length, 1e-7)
        self.assertLess((obj.Base-V(11, 7, 6)).Length, 1e-7)
        self.verify(obj)

    def test_invalid_directions_end_and_history(self):
        for plane in [dict(XY, id=-1), dict(XY, v=[0, -1, 0]), dict(XY, u=[1, 1, 0]),
                      dict(XY, origin=[math.nan, 0, 0]), dict(XY, normal=[0, 0, 0])]:
            with self.assertRaises(ValueError):
                profiles.validate(hole(plane))
        for item in (hole(XY, end=""), hole(XY, end=None), hole(XY, end="bad"),
                     hole(XY, mode="add", end="through"), hole(XY, mode="base", end="through"),
                     hole(XY, finishCount=1)):
            with self.assertRaises(ValueError):
                parts.validate(dict(BOX, operations=[item]))
        for item in (hole(XY), hole(XY, end="mid"), hole(XY, end="through")):
            self.assertIsNone(parts.cam_model(parts.validate(dict(BOX, operations=[item]))))

    def test_rotated_ellipse_and_slot(self):
        for p, area in [(dict(type="ellipse", rx=10, ry=5), 50*math.pi),
                        (dict(type="ellipse", rx=3, ry=5), 15*math.pi),
                        (dict(type="ellipse", rx=5, ry=5), 25*math.pi),
                        (dict(type="slot", w=20, h=8), 12*8+16*math.pi)]:
            with self.subTest(profile=p):
                base = dict(kind="extrude", profile=dict(p, angle=37), length=8)
                model = dict(base=base)
                _, obj = self.build(model)
                self.assertIsNone(parts.cam_model(parts.validate(model)))
                self.assertTrue(obj.Base.FullyConstrained)
                self.assertAlmostEqual(obj.Shape.Volume, area*8, 5)
                self.verify(obj)
        with self.assertRaises(ValueError):
            profiles.validate(dict(kind="extrude", profile=dict(type="slot", w=6, h=7)))
        with self.assertRaises(ValueError):
            profiles.validate(dict(kind="revolve", profile=dict(type="ellipse", x=4, rx=2, ry=9, angle=90)))


if __name__ == "__main__":
    unittest.main()
