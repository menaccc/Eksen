"""Native FreeCAD assembly tests, run with /usr/bin/python3 -B -m unittest."""
import math
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App, cad
import assembly
import Part


def component(key, **kwargs):
    model = kwargs.pop("model", dict(stock=dict(type="rect", w=20, h=10, t=4)))
    return dict(id=key, name="Parça " + key, model=model, **kwargs)


def mate(target, mode="coaxial", offset=0):
    return dict(target=target, mode=mode, offset=offset)


def validate(*rows):
    return assembly.validate(dict(components=list(rows)), cad.validate)


class TestAssembly(unittest.TestCase):
    def setUp(self):
        self.docs = set(App.listDocuments())
        self.addCleanup(lambda: self.assertEqual(set(App.listDocuments()), self.docs))

    def build(self, *rows):
        existing = set(App.listDocuments())
        doc, obj, mesh = assembly.build(validate(*rows), cad.build)
        self.addCleanup(App.closeDocument, doc.Name)
        self.assertEqual(set(App.listDocuments()), existing | {doc.Name})
        return doc, obj, mesh

    def assertVector(self, a, b):
        self.assertEqual(len(a), len(b))
        for p, q in zip(a, b):
            self.assertAlmostEqual(p, q)

    def test_validation(self):
        original = component("c1", fixed=True)
        clean = validate(original)
        self.assertNotIn("rotation", original)
        self.assertTrue(clean["components"][0]["fixed"])
        self.assertEqual(clean, assembly.validate(clean, cad.validate))
        twenty = [component(str(i)) for i in range(20)]
        self.assertEqual(len(validate(*twenty)["components"]), 20)
        self.assertEqual(len(validate(*twenty, component("20"))["components"]), 21)
        for rows in ([], [None], [component("")],
                     [original, original], [component("a", fixed=1)],
                     [component("a", model=clean)], [component("a", model={})],
                     [component("a", position=[1, 2])],
                     [component("a", rotation=[0, 0, math.inf])],
                     [component("a", mate=mate("a"))],
                     [component("a", mate=mate("b"))],
                     [original, component("a", mate=mate("c1", "other"))],
                     [original, component("a", mate=mate("c1", offset=math.nan))],
                     [component("a", mate=mate("b")), component("b", mate=mate("c")),
                      component("c", mate=mate("a"))]):
            with self.subTest(rows=str(rows)[:150]), self.assertRaises(ValueError):
                validate(*rows)

    def test_reversed_chain_and_world_transforms(self):
        base = component("base", fixed=True, position=[15, 20, 5], rotation=[90, 0, 0])
        above = component("above", mate=mate("base", "top", 1))
        below = component("below", mate=mate("base", "bottom", 2))
        pin = component("pin", mate=mate("above", offset=8), rotation=[15, 5, 30])
        _, obj, mesh = self.build(pin, below, above, base)
        self.assertEqual(mesh["clashes"], [])
        poses = mesh["components"]
        self.assertEqual([c["id"] for c in poses], ["pin", "below", "above", "base"])
        for c, y in zip(poses, [7, 26, 15, 20]):
            self.assertVector(c["position"], [15, y, 5])
        pin_rotation = App.Rotation(*reversed(poses[0]["rotation"]))
        expected = App.Rotation(0, 0, 90).multiply(App.Rotation(30, 0, 0))
        self.assertTrue(expected.isSame(pin_rotation, 1.e-7))
        for item, y in zip(obj.Links, [9, 28, 17, 22]):
            self.assertVector(list(item.Shape.CenterOfMass), [15, y, 5])

    def test_mesh_indices_and_metrics(self):
        _, obj, mesh = self.build(component("a"), component("b", position=[30, 0, 0]))
        self.assertEqual(obj.Shape.ShapeType, "Compound")
        self.assertEqual(len(obj.Shape.Solids), 2)
        self.assertAlmostEqual(mesh["volume"], 1600)
        self.assertAlmostEqual(mesh["area"], 1280)
        f = e = 0
        for c, low, high in zip(mesh["components"], [-10, 20], [10, 40]):
            self.assertEqual((c["faceStart"], c["edgeStart"]), (f, e))
            faces = mesh["faces"][f:f+c["faceCount"]]
            edges = mesh["edges"][e:e+c["edgeCount"]]
            self.assertTrue(faces and edges)
            self.assertTrue(all(low <= mesh["vertices"][v][0] <= high
                                for face in faces for v in face))
            self.assertTrue(all(low <= v[0] <= high for line in edges for v in line))
            f += c["faceCount"]
            e += c["edgeCount"]
        self.assertEqual((f, e), (len(mesh["faces"]), len(mesh["edges"])))

    def test_clashes_ignore_holes_and_face_contact(self):
        base = component("b")
        base["model"]["features"] = [dict(id="h", type="hole", x=0, y=0, d=6)]
        shaft = component("p", model=dict(stock=dict(type="disc", w=5, t=4)),
                          mate=mate("b"))
        top = component("t", mate=mate("b", "top"))
        _, _, mesh = self.build(base, shaft, top)
        self.assertEqual(mesh["clashes"], [])
        shaft["model"]["stock"]["w"] = 8
        _, _, mesh = self.build(base, shaft, top)
        self.assertEqual(len(mesh["clashes"]), 1)
        self.assertEqual(mesh["clashes"][0][:2], ["b", "p"])
        self.assertAlmostEqual(mesh["clashes"][0][2], 4 * math.pi * (4**2 - 3**2))

    def test_native_and_exchange_files(self):
        model = validate(component("a"), component("b", position=[40, 0, 0]))
        with tempfile.TemporaryDirectory() as tmp:
            native = Path(tmp) / "assembly.FCStd"
            step = Path(tmp) / "assembly.step"
            stl = Path(tmp) / "assembly.stl"
            doc, obj, _ = assembly.build(model, cad.build)
            try:
                for fmt, path in (("fcstd", native), ("step", step), ("stl", stl)):
                    cad.export(doc, obj, fmt, path)
                    self.assertGreater(path.stat().st_size, 100)
            finally:
                App.closeDocument(doc.Name)
            self.assertEqual(len(Part.read(str(step)).Solids), 2)
            doc = App.openDocument(str(native))
            try:
                a, b = doc.Assembly.Links
                self.assertTrue(a.Visibility and b.Visibility)
                self.assertFalse(doc.Assembly.Visibility)
                self.assertEqual((a.ComponentId, b.ComponentId), ("a", "b"))
                self.assertEqual(b.Label, "Parça b")
                self.assertAlmostEqual(b.Shape.BoundBox.XMin, 30)
                b.Placement = App.Placement(App.Vector(5, 0, 0), App.Rotation()).multiply(b.Placement)
                doc.recompute()
                self.assertAlmostEqual(doc.Assembly.Shape.BoundBox.XMax, 55)
                self.assertAlmostEqual(a.Shape.BoundBox.XMax, 10)
            finally:
                App.closeDocument(doc.Name)

    def test_no_document_leaks_on_failure(self):
        def empty_part(_):
            doc = App.newDocument("EmptyPart")
            return doc, doc.addObject("Part::Feature", "Missing")

        model = validate(component("a"))
        with self.assertRaises(ValueError):
            assembly.build(model, empty_part)
        with patch.object(cad, "mesh", side_effect=ValueError("test")), self.assertRaises(ValueError):
            assembly.build(model, cad.build)


if __name__ == "__main__":
    unittest.main()
