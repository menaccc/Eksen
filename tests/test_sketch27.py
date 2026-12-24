"""End-to-end geometry for resizing and adding circles in one independent sketch."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import compute

import copy
import json
import math
import unittest


def build(model):
    return json.loads(compute("mesh", json.loads(json.dumps(dict(model=model)))))


def circle(x, r):
    return dict(type="circle", r=r, x=x, y=0)


def draft(profile, **params):
    return dict(id="@ddata", name="Eskiz 1", spec=dict(profile=profile, **params))


def feature(row, mode="base", **params):
    return dict(copy.deepcopy(row["spec"]), kind="extrude", mode=mode, sourceDraft=row["id"],
                linkedDraft=True, **params)


def centered(w, h):
    a, b = w/2, h/2
    return dict(type="polygon", points=[[-a,-b],[a,-b],[a,b],[-a,b]], rectAnchor="center")


class SketchFlow27(unittest.TestCase):
    def test_center_saved_with_two_holes_and_linked_body(self):
        row = draft(centered(40,30), innerProfiles=[circle(-10, 4), circle(10, 5)])
        model = build(dict(sketchOnly=True, draftSketches=[row]))["model"]
        self.assertEqual(model["draftSketches"][0]["spec"]["profile"], row["spec"]["profile"])
        del model["sketchOnly"]
        model["base"] = feature(row, length=6)
        start = build(model)
        self.assertAlmostEqual(start["mesh"]["volume"], (40*30-41*math.pi)*6)
        model = start["model"]
        self.assertEqual(build(model)["model"], model)
        model["draftSketches"][0]["spec"]["profile"] = centered(60,30)
        grown = build(model)
        self.assertAlmostEqual(grown["mesh"]["volume"], (60*30-41*math.pi)*6)
        self.assertEqual(grown["model"]["base"]["profile"], centered(60,30))
        self.assertEqual(grown["model"]["base"]["innerProfiles"], row["spec"]["innerProfiles"])

    def test_marker_ignored_on_trapezoid_and_preserved_on_inner_rectangle(self):
        shape = centered(50,30)
        shape["points"][0][0] += 3
        row = draft(shape, innerProfiles=[centered(8,4)])
        spec = build(dict(sketchOnly=True, draftSketches=[row]))["model"]["draftSketches"][0]["spec"]
        self.assertNotIn("rectAnchor", spec["profile"])
        self.assertEqual(spec["innerProfiles"][0], centered(8,4))

    def plate(self, x):
        stock = dict(type="rect", w=60, h=40, t=10, r=0)
        plane = next(f for f in build(dict(stock=stock))["mesh"]["planes"] if f["normal"][2] > .9999)
        face = {k:plane[k] for k in ("id","normal","origin","u","v")}
        row = draft(circle(-9,3), innerProfiles=[circle(x,3)], plane=face)
        return dict(stock=stock, draftSketches=[row])

    def test_two_separate_circles_on_one_face_in_one_through_cut(self):
        scene = build(self.plate(9))
        self.assertAlmostEqual(scene["mesh"]["volume"], 24000)
        model = scene["model"]
        row = model["draftSketches"][0]
        model["operations"] = [feature(row, "cut", length=1, end="through")]
        cut = build(model)
        self.assertAlmostEqual(cut["mesh"]["volume"], 24000-180*math.pi)
        self.assertEqual(build(cut["model"])["model"],cut["model"])
        cut["model"]["draftSketches"][0]["spec"]["innerProfiles"][0]["r"] = 2
        smaller = build(cut["model"])
        self.assertAlmostEqual(smaller["mesh"]["volume"], 24000-130*math.pi)
        self.assertEqual(len(smaller["model"]["operations"]),1)

    def test_two_touching_or_intersecting_face_circles_are_rejected(self):
        for x in [-3,-5,-9]:
            with self.subTest(x=x), self.assertRaises(ValueError):
                build(self.plate(x))
