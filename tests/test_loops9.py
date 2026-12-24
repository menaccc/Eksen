"""ARI-037 · selectable OCCT wires use the editor's current edge numbering."""
from collections import Counter
from copy import deepcopy
import math
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App
import Part
import cad
import finishes
import loops9
import parts


def plate(*cuts, radius=0):
    return dict(stock=dict(type="rect", w=80, h=50, t=12, r=radius), features=list(cuts))


def bore(ident="h", x=0, d=10, **kwargs):
    return dict(type="hole", id=ident, x=x, y=0, d=d, through=True, **kwargs)


def flat(shape, loops, z):
    face = next(i for i, f in enumerate(shape.Faces, 1)
                if isinstance(f.Surface, Part.Plane) and abs(f.BoundBox.ZMin-z) < 1e-6
                and abs(f.BoundBox.ZMax-z) < 1e-6)
    return [loop for loop in loops if loop["face"] == face]


class Loops9(unittest.TestCase):
    def setUp(self):
        self.existing = set(App.listDocuments())

    def tearDown(self):
        self.assertEqual(set(App.listDocuments()), self.existing)

    def read(self, model):
        source = deepcopy(model)
        response = loops9.run({"model": model})
        self.assertEqual(set(response), {"loops"})
        self.assertEqual(set(App.listDocuments()), self.existing)
        self.assertEqual(model, source)
        loops = response["loops"]
        doc, tip = parts.build(parts.validate(model))
        try:
            shape = tip.Shape
            ids = finishes.edge_ids(tip, cad.mesh(tip))
            edges = shape.Edges
            visible = {i for i in ids if len(shape.ancestorsOfType(edges[i-1], Part.Face)) == 2}
            self.assertEqual(Counter(i for item in loops for i in item["edges"]),
                             Counter({i: 2 for i in visible}))
            order = []
            for item in loops:
                self.assertEqual(set(item), {"face", "outer", "edges", "length"})
                self.assertIs(type(item["outer"]), bool)
                self.assertGreaterEqual(item["face"], 1)
                order.append((item["face"], not item["outer"]))
                face = shape.Faces[item["face"]-1]
                path = [edges[i-1] for i in item["edges"]]
                self.assertTrue(path)
                self.assertAlmostEqual(item["length"], sum(e.Length for e in path), 7)
                self.assertEqual(len(set(item["edges"])), len(path))
                for e in path:
                    self.assertTrue(any(e.isSame(other) for other in face.Edges))
                if len(path) == 1:
                    self.assertTrue(path[0].isClosed())
                else:
                    for a, b in zip(path, path[1:]+path[:1]):
                        self.assertTrue(any(v.isSame(w) for v in a.Vertexes for w in b.Vertexes))
            self.assertEqual(order, sorted(order))
            return shape, loops
        finally:
            App.closeDocument(doc.Name)

    def test_plate_outer_and_one_edge_bore(self):
        shape, loops = self.read(plate(bore()))
        top, bottom = flat(shape, loops, 0), flat(shape, loops, -12)
        for outer, inner in (top, bottom):
            self.assertTrue(outer["outer"])
            self.assertEqual(len(outer["edges"]), 4)
            self.assertAlmostEqual(outer["length"], 260)
            self.assertFalse(inner["outer"])
            self.assertEqual(len(inner["edges"]), 1)
            self.assertAlmostEqual(inner["length"], 10*math.pi)
        wall = [row["edges"] for row in loops
                if isinstance(shape.Faces[row["face"]-1].Surface, Part.Cylinder)]
        self.assertCountEqual(wall, [top[1]["edges"], bottom[1]["edges"]])

    def test_pocket_floor_and_rounded_corners(self):
        pocket = dict(type="pocket", id="p", x=0, y=0, w=26, h=16, r=3,
                      through=False, depth=4)
        shape, loops = self.read(plate(pocket, radius=5))
        outer, inner = flat(shape, loops, 0)
        self.assertEqual(len(outer["edges"]), 8)
        self.assertAlmostEqual(outer["length"], 260-8*5+10*math.pi)
        self.assertFalse(inner["outer"])
        self.assertEqual(len(inner["edges"]), 8)
        self.assertAlmostEqual(inner["length"], 2*(26+16)-8*3+6*math.pi)
        floor, = flat(shape, loops, -4)
        self.assertTrue(floor["outer"])
        self.assertAlmostEqual(floor["length"], inner["length"])
        self.assertTrue(set(floor["edges"]).isdisjoint(inner["edges"]))
        self.assertEqual(len(flat(shape, loops, -12)), 1)

    def test_reorder_resize_and_suppress(self):
        a, b = bore("a", -20, 6), bore("b", 20, 8)
        for rows, expected in [([a, b], {-20: 6, 20: 8}),
                               ([b, dict(a, d=12)], {-20: 12, 20: 8}),
                               ([dict(a, node={"off": True}), b], {20: 8})]:
            with self.subTest(expected=expected):
                shape, loops = self.read(plate(*rows))
                top = flat(shape, loops, 0)
                circles = {round(shape.Edges[item["edges"][0]-1].Curve.Center.x):
                           round(item["length"]/math.pi, 6) for item in top[1:]}
                self.assertEqual(circles, expected)

    def test_order_of_bore_and_boss_changes_top_loop(self):
        for after in (0, 1):
            model = plate(bore(d=4, after9=after))
            model["operations"] = [dict(kind="extrude", mode="add", length=-5,
                                        profile=dict(type="circle", x=0, y=0, r=8))]
            shape, loops = self.read(model)
            cap = flat(shape, loops, 5)
            self.assertEqual(len(cap), 1+after)
            self.assertAlmostEqual(cap[0]["length"], 16*math.pi)
            if after:
                self.assertAlmostEqual(cap[1]["length"], 4*math.pi)

    def test_horizontal_seam_and_singular_faces(self):
        cylinder = Part.makeCylinder(4, 20, App.Vector(), App.Vector(1, 0, 0))
        loops = loops9._loops(cylinder)
        self.assertEqual(len(loops), 4)
        for item in loops:
            self.assertEqual(len(item["edges"]), 1)
            self.assertAlmostEqual(item["length"], 8*math.pi)
        self.assertEqual(loops9._loops(Part.makeSphere(5)), [])
        self.assertEqual(loops9._loops(Part.makeTorus(12, 3)), [])

    def test_validation_and_document_cleanup(self):
        with self.assertRaises(ValueError):
            loops9.run({"model": {"components": []}})
        with patch.object(loops9, "_loops", side_effect=RuntimeError("test")):
            with self.assertRaisesRegex(RuntimeError, "test"):
                loops9.run({"model": plate()})


if __name__ == "__main__":
    unittest.main()
