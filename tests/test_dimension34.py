"""One-click solid measurements with the real FreeCAD kernel."""
from pathlib import Path
import json
import math
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App, compute
import Part
import dimension34
import exchange
import parts
import stepio


class TestDimension34(unittest.TestCase):
    def measure(self, model):
        doc, obj = parts.build(parts.validate(model))
        self.addCleanup(App.closeDocument, doc.Name)
        mesh = parts.mesh(obj)
        data = mesh["measure34"]
        json.dumps(data, allow_nan=False)
        self.assertEqual(len(data["edges"]), len(mesh["edges"]))
        self.assertEqual(len(set(mesh["edgeIds"])), len(mesh["edges"]))
        self.assertTrue(set(data["faces"]) <= set(mesh["faceSources"]))
        for i, number in enumerate(mesh["edgeIds"]):
            edge = obj.Shape.Edges[number-1]
            row = data["edges"][i]
            if row is None:
                self.assertTrue(any(edge.isSeam(face) for face in obj.Shape.Faces))
            else:
                self.assertAlmostEqual(row["length"], edge.Length)
        return data

    def test_disc_in_mesh_response(self):
        model = dict(stock=dict(type="disc", w=42, t=16))
        mesh = json.loads(compute("mesh", {"model": model}))["mesh"]
        data = mesh["measure34"]
        self.assertEqual(set(map(int, data["faces"])), set(mesh["faceSources"]))
        self.assertEqual([row["kind"] for row in data["edges"]], ["circle", "circle"])
        for row in data["edges"]:
            self.assertAlmostEqual(row["length"], 42 * math.pi)
            self.assertEqual(row["radius"], 21)
        side, = [row for row in data["faces"].values() if row["kind"] == "cylinder"]
        self.assertFalse(side["partial"])
        self.assertEqual(side["center"], [0, 0, -8])
        self.assertEqual(side["radius"], 21)

    def test_extruded_annulus_uses_outer_diameter(self):
        base = dict(kind="extrude", length=15, profile=dict(type="circle", x=9, y=4, r=11),
                    innerProfiles=[dict(type="circle", x=9, y=4, r=3)])
        data = self.measure(dict(base=base))
        rows = list(data["faces"].values())
        self.assertEqual([f["radius"] for f in rows if f["kind"] == "disk"], [11, 11])
        self.assertEqual(sorted(f["radius"] for f in rows if f["kind"] == "cylinder"), [3, 11])
        for face in rows:
            self.assertEqual(face["center"][:2], [9, 4])

    def test_blind_hole_and_rectangular_stock(self):
        model = dict(stock=dict(type="rect", w=76, h=32, t=50, r=0),
                     features=[dict(type="hole", id="h1", x=2, y=-1, d=16.12, depth=10, through=False)])
        data = self.measure(model)
        lines = [row["length"] for row in data["edges"] if row["kind"] == "line"]
        self.assertEqual(sorted(lines), [32]*4 + [50]*4 + [76]*4)
        bottom, = [row for row in data["faces"].values() if row["kind"] == "disk"]
        self.assertAlmostEqual(bottom["radius"], 8.06)
        self.assertEqual(bottom["center"], [2, -1, -10])

    def test_fillet_has_exact_quarter_arc(self):
        data = self.measure(dict(stock=dict(type="rect", w=40, h=50, t=12, r=0),
                                 finishing=[dict(type="fillet", edges=[1], value=3)]))
        arcs = [row for row in data["edges"] if row["kind"] == "arc"]
        self.assertEqual(len(arcs), 2)
        for arc in arcs:
            self.assertAlmostEqual(arc["length"], 1.5 * math.pi)
            self.assertAlmostEqual(arc["radius"], 3)
        fillet, = data["faces"].values()
        self.assertTrue(fillet["partial"])

    def test_horizontal_step_cylinder_skips_seam(self):
        with tempfile.TemporaryDirectory() as folder:
            path = str(Path(folder) / "round.step")
            Part.makeCylinder(7, 26, App.Vector(1, 2, 3), App.Vector(1, 0, 0)).exportStep(path)
            model = exchange.as_model(stepio.load(path))
        data = self.measure(model)
        self.assertEqual([e["kind"] for e in data["edges"] if e], ["circle", "circle"])
        side, = [f for f in data["faces"].values() if f["kind"] == "cylinder"]
        self.assertAlmostEqual(abs(side["axis"][0]), 1)
        self.assertAlmostEqual(side["radius"], 7)
        self.assertAlmostEqual(side["center"][0], 14)

    def test_split_rim_and_elliptical_curve(self):
        v = App.Vector
        arcs = [Part.makeCircle(7, v(1, 2, 3), v(0, 0, 1), angle, angle + 180)
                for angle in (0, 180)]
        for edges, circular in ((arcs, True), ([Part.Ellipse(v(2, 3, 4), 8, 6).toShape()], False)):
            shape = Part.Face(Part.Wire(edges)).extrude(v(0, 0, 25))
            data = self.measure(dict(exchange=dict(brep=shape.exportBrepToString())))
            if circular:
                self.assertEqual([f["radius"] for f in data["faces"].values()
                                  if f["kind"] == "disk"], [7, 7])
            else:
                self.assertEqual(data["faces"], {})
                self.assertEqual([e["kind"] for e in data["edges"]], ["curve", "curve"])

    def test_bad_measurement_keeps_other_picks_and_rendering(self):
        doc, obj = parts.build(parts.validate(dict(stock=dict(type="disc", w=52, t=8))))
        self.addCleanup(App.closeDocument, doc.Name)
        normal = parts.mesh(obj)
        edges = normal["measure34"]["edges"]
        with patch.object(dimension34, "_edge", side_effect=[RuntimeError(), edges[1]]):
            self.assertEqual(parts.mesh(obj)["measure34"]["edges"], [None, edges[1]])
        with patch.object(dimension34, "measure", side_effect=RuntimeError()):
            mesh = parts.mesh(obj)
            self.assertEqual(mesh["measure34"], {"edges": [None, None], "faces": {}})
            self.assertEqual(mesh["edgeIds"], normal["edgeIds"])
            self.assertEqual(mesh["faces"], normal["faces"])
