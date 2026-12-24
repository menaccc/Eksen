"""Array regeneration and exact motion sampling in FreeCAD."""
from pathlib import Path
import math
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App, parts
import assembly


def row(key, pos=None, rot=None, **fields):
    return dict(id=key, name=key, position=pos or [0, 0, 0], rotation=rot or [0, 0, 0],
                model=dict(stock=dict(type="rect", w=4, h=4, t=4, r=0)), **fields)


def pattern(spec, n=3):
    source = row("seed", [20, 0, 10], [0, 0, 90])
    copies = [row(str(i), mate=dict(mode="rigid", target="seed", position=[0]*3,
                                    rotation=[0]*3)) for i in range(n-1)]
    ids = [c["id"] for c in copies]
    return dict(components=[source, *copies],
                groups=[dict(id="g", name="Dizi 1", anchor="seed", rigid=True, members=["seed", *ids],
                             attached=ids, pattern=spec)])


def positions(data):
    clean = assembly.validate(data, parts.validate)
    doc, shape, mesh = assembly.build(clean, parts.build)
    try:
        return [x["position"] for x in mesh["components"]]
    finally:
        App.closeDocument(doc.Name)


class TestAssembly10(unittest.TestCase):
    def test_sample(self):
        import json
        path = Path(__file__).resolve().parents[1]/"samples"/"Flans_Pim_Dizisi.eksen"
        raw = json.loads(path.read_text(encoding="utf-8"))["model"]
        raw["collisionGuard"] = True
        self.assertLess(math.dist(positions(raw)[3], [0, 42, 6]), 1e-6)

    def test_regenerate(self):
        raw = pattern(dict(kind="linear", step=15, axis=[0, -2, 0]))
        copied = assembly.validate(raw, parts.validate)
        self.assertAlmostEqual(positions(copied)[2][0], 50)
        copied["groups"][0]["pattern"]["step"] = 26
        copied["components"][0]["rotation"] = [0, 0, 0]
        self.assertLess(math.dist(positions(copied)[2], [20, -52, 10]), 1e-6)

    def test_circle(self):
        raw = pattern(dict(kind="circle", step=90, axis=[0, 0, 1], center=[0, 20, 0], spin=True))
        self.assertLess(math.dist(positions(raw)[1], [0, 20, 10]), 1e-6)
        raw["groups"][0]["pattern"]["step"] = 180
        with self.assertRaisesRegex(ValueError, "üst üste"):
            assembly.validate(raw, parts.validate)

    def test_path(self):
        raw = pattern(dict(kind="path", points=[[0, -30, 0], [0, -30, 30]]), 4)
        self.assertLess(math.dist(positions(raw)[2], [50, 0, 20]), 1e-6)
        raw["groups"][0]["pattern"]["points"][0] = [0, 0, 0]
        with self.assertRaises(ValueError):
            assembly.validate(raw, parts.validate)

    def test_steps(self):
        raw = pattern(dict(kind="linear", step=15, axis=[0,-1,0]))
        steps = [dict(kind="rotate", axis="X", reference="seed", members=["0","1"], angle=90)]
        raw["explosion10"] = steps
        self.assertEqual(assembly.validate(raw, parts.validate)["explosion10"][0]["angle"], 90)
        steps[0]["reference"] = "nonexistent"
        with self.assertRaises(ValueError):
            assembly.validate(raw, parts.validate)

    def test_arc_collision(self):
        raw = dict(components=[row("a", [0, 20, 0], fixed=True), row("b", [-20, 0, 0], [0, 0, 180])],
                   motionStart={"b": dict(position=[20, 0, 0], rotation=[0]*3,
                                          turn=dict(axis=[0, 0, 1], pivot=[0]*3, angle=180))},
                   collisionGuard=True)
        with self.assertRaisesRegex(ValueError, "çakışma"):
            positions(raw)
        raw["components"][0]["position"] = [0, 0, 0]
        self.assertEqual(positions(raw)[1][0], -20)
