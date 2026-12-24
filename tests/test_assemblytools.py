"""Parametric component constraints and interference protection."""
import math
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App, parts
import assembly


def row(key, x=0, **kwargs):
    model = kwargs.pop("model", {"stock": dict(type="rect", w=10, h=10, t=10, r=0)})
    return dict(name=key, id=key, model=model, position=[x, 0, 0], **kwargs)


def compute(*rows, **kwargs):
    model = assembly.validate(dict(components=list(rows), **kwargs), parts.validate)
    doc, shape, mesh = assembly.build(model, parts.build)
    try:
        return mesh
    finally:
        App.closeDocument(doc.Name)


class TestAssemblyTools(unittest.TestCase):
    def test_guard(self):
        a, b = row("a", 0, fixed=True), row("b", 10)
        self.assertFalse(compute(a, b, collisionGuard=True)["clashes"])
        with self.assertRaisesRegex(ValueError, "çakışma"):
            compute(a, row("b", 9), collisionGuard=True)
        start = {"b": dict(position=[-30, 0, 0], rotation=[0, 0, 0])}
        with self.assertRaisesRegex(ValueError, "çakışma"):
            compute(a, row("b", 30), collisionGuard=True, motionStart=start)
        ok = compute(a, row("b", -15), collisionGuard=True, motionStart=start)
        self.assertEqual(ok["components"][1]["position"], [-15, 0, 0])

    def test_rigid_group(self):
        a = row("a", 10, rotation=[0, 0, 90])
        b = row("b", mate=dict(target="a", mode="rigid", position=[15, 0, 0], rotation=[12, 4, 3]))
        actual = compute(a, b)["components"][1]
        for x, y in zip(actual["position"]+actual["rotation"], [10, 15, 0, 12, 4, 93]):
            self.assertAlmostEqual(x, y)

    def test_suppression(self):
        a, b = row("a"), row("b", 10, mate=dict(mode="top", target="a", suppressed=True))
        self.assertEqual(compute(a, b)["components"][1]["position"], [10, 0, 0])
        b["mate"].pop("suppressed")
        self.assertEqual(compute(a, b)["components"][1]["position"], [0, 0, 10])

    def test_cylinder_pick_in_a_moved_plate(self):
        a = row("A", 12, fixed=True, rotation=[90, 0, 0],
                model=dict(stock=dict(type="rect", w=90, h=60, t=12),
                           features=[dict(type="hole", id="hole", x=21, y=12, d=10, through=True)]))
        b = row("B", 100, model=dict(stock=dict(type="disc", w=8, t=30)))
        mesh = compute(a, b)
        self.assertEqual(len(mesh["faces"]), len(mesh["faceSources"]))
        hole, pin = mesh["cylinders"]
        b["mate"] = dict(target="A", mode="cylinder", face=pin["face"], targetFace=hole["face"],
                         radius=4, targetRadius=5, offset=3, flip=True)
        data = compute(b, a)
        self.assertFalse(data["clashes"])
        pin, hole = data["cylinders"]
        for index in range(3):
            self.assertAlmostEqual(pin["axis"][index], -hole["axis"][index])
            self.assertAlmostEqual(pin["center"][index], hole["center"][index]+hole["axis"][index]*3)
        b["mate"]["radius"] = 20
        with self.assertRaisesRegex(ValueError, "Silindir"):
            compute(a, b)

    def test_screw_and_limits(self):
        disc = dict(stock=dict(type="disc", w=12, t=10))
        a = row("A", fixed=True, model=disc)
        b = row("B", model=disc, mate=dict(mode="screw", target="A", face=1, targetFace=1, spin=540,
               pitch=2, offset=30, angleLimit=[0, 720], distanceLimit=[30, 33]))
        data = compute(a, b)
        self.assertAlmostEqual(data["components"][1]["position"][2], 33)
        for spin in (560, -1):
            b["mate"]["spin"] = spin
            with self.assertRaises(ValueError):
                compute(a, b)
        b["mate"]["pitch"] = 0
        with self.assertRaises(ValueError):
            compute(a, b)

    def test_mechanical_chain(self):
        drive = row("drive", rotation=[0, 0, 750])
        gear = row("gear", mate=dict(mode="gear", target="drive", position=[80, 0, 0],
                    rotation=[0, 0, 10], reverse=True, reference=30, teeth=40, driverTeeth=20))
        rack = row("rack", mate=dict(mode="rack", target="gear", position=[0, 24, 0],
                    rotation=[0, 0, 0], diameter=25, axis="X", reference=10))
        linear = row("slide", mate=dict(mode="linear", target="rack", position=[12, 20, 60],
                     rotation=[0, 0, 15], ratio=2, inputAxis="X", axis="Z", reference=0))
        mesh = compute(linear, rack, drive, gear)
        d, c, a, b = mesh["components"]
        self.assertAlmostEqual(b["drive"], -350)
        self.assertAlmostEqual(c["position"][0], -25*math.pi)
        self.assertAlmostEqual(d["position"][2], 60-50*math.pi)
        gear["mate"]["teeth"] = 0
        with self.assertRaises(ValueError):
            compute(gear, drive)

    def test_linked_animation_preserves_full_turns(self):
        drive = row("drive")
        follower = row("gear", mate=dict(mode="gear", target="drive", position=[40, 0, 0],
                       rotation=[0, 0, 0], reverse=True, reference=0, teeth=40, driverTeeth=20))
        data = assembly.validate(dict(components=[drive, follower]), parts.validate)
        def frame(name, angle):
            rows = [{k: v for k, v in r.items() if k not in ("name", "model")} for r in data["components"]]
            rows[0]["rotation"] = [0, 0, angle]
            return dict(name=name, rows=rows)
        book = [frame("Başlangıç", 0), frame("Bitiş", 360)]
        mesh = compute(drive, follower, poseBook=book, motionPreview=[0, 1])
        frames = mesh["motionFrames"]
        self.assertEqual(len(frames), 61)
        self.assertAlmostEqual(frames[30][0][0], -1)
        self.assertAlmostEqual(frames[30][1][4], -1)
        self.assertAlmostEqual(frames[60][1][0], -1)
        self.assertAlmostEqual(frames[60][1][3], 80)
        self.assertNotIn("motionFrames", compute(drive, follower, poseBook=book))
        with self.assertRaises(ValueError):
            compute(drive, follower, row("new"), poseBook=book, motionPreview=[0, 1])
        with self.assertRaises(ValueError):
            compute(drive, follower, poseBook=book, motionPreview=[-1, 1])
