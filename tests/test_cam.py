"""Run from Eksen with python -m unittest discover -s tests -p test_cam.py."""
import copy
import json
import math
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
import cam

RECT = {"type": "rect", "w": 120, "h": 80, "r": 8, "t": 14}
DISC = {"type": "disc", "w": 100, "t": 8}
POCKET = {"id": "f1", "type": "pocket", "w": 44, "h": 28, "r": 8,
          "through": False, "depth": 5, "x": -2, "y": 3}
HOLE = {"id": "f2", "type": "hole", "x": -38, "y": 23, "d": 6, "through": True}
MODEL = {"stock": RECT, "features": [POCKET, HOLE]}


def sdf(x, y, w, h, r):
    """Signed distance to a rounded rectangle."""
    dx, dy = abs(x) - w / 2 + r, abs(y) - h / 2 + r
    return math.hypot(max(dx, 0), max(dy, 0)) + min(max(dx, dy), 0) - r


def edge_distance(x, y, p, q):
    ux, uy = q[0] - p[0], q[1] - p[1]
    vx, vy = x - p[0], y - p[1]
    u2 = ux * ux + uy * uy
    a = min(1.0, max(0.0, (vx * ux + vy * uy) / u2)) if u2 else 0.0
    return math.hypot(vx - a * ux, vy - a * uy)


def parse_moves(text):
    """Expand absolute G0/G1 motions to verify equivalence to the preview."""
    pos = {}
    for line in text.splitlines():
        words = line.split()
        if words[0] not in ("G0", "G1"):
            continue
        fields = {t[0]: float(t[1:]) for t in words[1:]}
        for key in "XYZ":
            if key in fields:
                pos[key] = fields[key]
        if len(pos) == 3:
            mode = "rapid" if words[0] == "G0" else ("plunge" if "Z" in fields else "cut")
            yield [pos["X"], pos["Y"], pos["Z"], mode]


class CamTests(unittest.TestCase):
    def test_determinism_export_and_motion(self):
        for op in ("pocket", "profile", "drill"):
            with self.subTest(op=op):
                before = copy.deepcopy(MODEL)
                cfg = {"op": op, "safe": 7.2, "feed": 721.5,
                       "plunge": 122, "stepdown": 1.6, "tool": 6}
                result = cam.generate(MODEL, cfg)
                self.assertEqual(result, cam.generate(MODEL, cfg))
                self.assertEqual(MODEL, before)
                self.assertGreater(result["seconds"], 0)
                self.assertGreater(result["length"], 0)
                self.assertIn("G21\nG17\nG90\nG94", result["gcode"])
                self.assertIn("G0 Z7.2\nG0 X0 Y0", result["gcode"])
                self.assertTrue(result["gcode"].endswith("G0 Z7.2\nM5\nM30\n%\n"))
                steps = result["moves"]
                self.assertEqual(steps, list(parse_moves(result["gcode"])))
                self.assertEqual(steps[0], [0.0, 0.0, 7.2, "rapid"])
                self.assertEqual(steps[-1][2:], [7.2, "rapid"])
                for (x0, y0, z0, _), (x, y, z, mode) in zip(steps, steps[1:]):
                    self.assertTrue(-14 <= z <= 7.2)
                    if mode == "rapid":
                        self.assertEqual(z, 7.2)
                        self.assertTrue((x0, y0) == (x, y) or z0 == 7.2)
                    elif mode == "plunge":
                        self.assertEqual((x0, y0, z0), (x, y, 7.2))
                        self.assertLess(z, 0)
                    else:
                        self.assertEqual(mode, "cut")
                        self.assertEqual(z, z0)
                        self.assertLess(z, 0)

    def test_exterior_no_gouge_or_excess_material(self):
        for stock in [RECT, dict(RECT, r=0), DISC]:
            with self.subTest(stock=stock):
                output = cam.generate({"stock": stock}, {"op": "profile", "tool": 7,
                                      "stepdown": 28, "allowance": 0.3})
                steps = output["moves"]
                self.assertEqual(output["passes"], 1)
                self.assertEqual(steps[2][:3], steps[-2][:3])
                for p, q in zip(steps, steps[1:]):
                    if q[3] == "cut":
                        for frac in (0, 0.25, 0.5, 0.75, 1):
                            x, y = [p[i] + frac * (q[i] - p[i]) for i in (0, 1)]
                            clearance = (math.hypot(x, y) - 50 if stock is DISC else
                                         sdf(x, y, 120, 80, stock["r"]))
                            self.assertGreaterEqual(clearance, 3.8 - 1e-7)
                            self.assertLessEqual(clearance, 3.8 + cam.CHORD_TOL + 3e-6)

    def test_interior_envelope_and_coverage(self):
        for width, height, r in ((44, 28, 8), (14, 26, 7), (24, 24, 12),
                                 (24, 18, 3), (6, 18, 3), (18, 6, 3), (6, 6, 3)):
            with self.subTest(w=width, h=height, r=r):
                f = dict(POCKET, w=width, h=height, r=r)
                model = {"stock": RECT, "features": [f]}
                output = cam.generate(model, {"op": "pocket", "stepover": 80,
                                             "tool": 6, "stepdown": 8})
                pts = [(x + 2, y - 3) for x, y, z, mode in output["moves"] if z < 0]
                self.assertTrue(pts)
                for x, y in pts:
                    self.assertLessEqual(sdf(x, y, width, height, r), -3 + 1e-6)
                segments = list(zip(pts, pts[1:])) or [(pts[0], pts[0])]
                # Check for missed islands at maximum permitted stepover.
                for ix in range(-width, width + 1):
                    for iy in range(-height, height + 1):
                        x, y = ix / 2, iy / 2
                        if sdf(x, y, width, height, r) <= 0:
                            distance = min(edge_distance(x, y, a, b) for a, b in segments)
                            self.assertLessEqual(distance, 3 + cam.CHORD_TOL + 1e-6)

    def test_pocket_allowance_and_depth(self):
        output = cam.generate(MODEL, {"op": "pocket", "allowance": 1.25})
        self.assertEqual(output["passes"], 3)
        self.assertEqual([m[2] for m in output["moves"] if m[3] == "plunge"], [-2, -4, -5])
        self.assertAlmostEqual(max(sdf(x+2, y-3, 44, 28, 8) for x,y,z,_ in output["moves"]
                                   if z < 0), -4.25, places=5)

    def test_drilling_selection(self):
        model = {"stock": RECT, "features": [
            HOLE, dict(HOLE, id="f3", x=36, d=10),
            dict(HOLE, id="f4", through=False, depth=2.5, x=0)]}
        with self.assertRaisesRegex(ValueError, "matkap"):
            cam.generate(model, {"op": "drill", "tool": 6, "target": "all"})
        cfg = {"op": "drill", "tool": 6, "stepdown": 6, "target": "matched"}
        output = cam.generate(model, cfg)
        self.assertEqual(output["passes"], 4)
        self.assertEqual([p[:3] for p in output["moves"] if p[3] == "plunge"], [
            [-38,23,-6], [-38,23,-12], [-38,23,-14], [0,23,-2.5]])
        output = cam.generate(model, dict(cfg, target="f3", tool=10))
        self.assertEqual(output["passes"], 3)
        self.assertEqual(output["length"], 32)

    def test_fail_closed(self):
        invalid = [
            (None, {}), (MODEL, None), ({}, {}), (MODEL, {}), (MODEL, {"op":"bore"}),
            (MODEL, {"op": "drill", "tool": 9}), (MODEL, {"op": "drill", "allowance": 1}),
            (MODEL, {"op": "drill", "tool": 1, "target": "matched"}),
            (MODEL, {"op":"pocket", "tool": 20}), (MODEL, {"op":"pocket", "allowance": 6}),
            (MODEL, {"op":"pocket", "target":"f2"}), (MODEL, {"op":"pocket", "target":None}),
            ({"stock": RECT, "features":[dict(POCKET, x=45)]}, {"op":"pocket"}),
            ({"stock": DISC, "features":[dict(HOLE,x=34,y=34)]}, {"op":"drill"}),
            ({"stock": RECT, "features":[dict(HOLE,x=57,y=37)]}, {"op":"drill"}),
            ({"stock": RECT, "features":[dict(HOLE, through="false")]}, {"op":"drill"}),
            ({"stock": RECT, "features":[dict(POCKET,depth=15)]}, {"op":"pocket"}),
            ({"stock": RECT, "features":[POCKET,POCKET]}, {"op":"pocket","target":"f1"}),
            ({"stock": dict(RECT,r=1000)}, {"op":"profile"}),
            (MODEL, {"op":"profile", "stepdown":.001}),
            (MODEL, {"op":"pocket", "tool":.01,"stepover":1}),
        ]
        for key, bad in [("safe",0), ("stepdown",-2), ("plunge",0), ("tool",True),
                         ("tool",float("nan")), ("feed",float("inf")), ("rpm",9000.12),
                         ("rpm",0), ("stepover",81), ("allowance",-0.1), ("safe","M3")]:
            invalid.append((MODEL,{"op":"pocket",key:bad}))
        for model,cfg in invalid:
            with self.subTest(model=model,cam=cfg), self.assertRaises(ValueError):
                cam.generate(model,cfg)

    def test_freecad_path_when_available(self):
        try:
            import FreeCAD as App
            import Path as FCPath
        except ImportError:
            self.skipTest("Optional FreeCAD and its CAM module are not on PYTHONPATH.")
        with tempfile.TemporaryDirectory() as folder:
            doc = App.newDocument("EksenCAMTest")
            try:
                for i, op in enumerate(("pocket","drill","profile")):
                    plan = cam.generate(MODEL, {"op":op})
                    path = doc.addObject("Path::Feature","Toolpath"+str(i))
                    path.Path = FCPath.Path(plan["gcode"])
                    self.assertGreater(len(path.Path.Commands),0)
                    motions = list(parse_moves(path.Path.toGCode()))
                    self.assertEqual(motions,plan["moves"])
                doc.recompute()
                filename = str(Path(folder)/"test.FCStd")
                doc.saveAs(filename)
                App.closeDocument(doc.Name)
                doc = App.openDocument(filename)
                self.assertEqual(len(doc.Objects),3)
                for path in doc.Objects:
                    self.assertTrue(path.Path.Commands)
            finally:
                App.closeDocument(doc.Name)


if __name__ == "__main__":
    unittest.main()
