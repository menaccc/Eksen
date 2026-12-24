"""Round-trip the viewport translation basis through FreeCAD's mate solver."""
import copy
import json
import math
from pathlib import Path
import shutil
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from server import App, compute


ANALYZE = r"""
const fs=require('node:fs'),vm=require('node:vm')
const {model,mesh}=JSON.parse(fs.readFileSync(0,'utf8'))
const ctx={window:{}}
vm.runInNewContext(fs.readFileSync('ui/freedom26.js','utf8'),ctx)
const {analyze}=ctx.window.Freedom26
console.log(JSON.stringify(analyze(model,mesh,'moving')))
"""


def component(key, stock, position, rotation, links=None):
    mate = dict(mode="set", target="ref", constraints=links) if links else None
    return dict(id=key, name=key, model=dict(stock=stock), fixed=not links,
                position=position, rotation=rotation, mate=mate)


@unittest.skipUnless(shutil.which("node"), "Node required for the viewport translation basis")
class DragFreedom(unittest.TestCase):
    def check_slide(self, links, axis, planar=False):
        # Tilt the reference so a local XYZ direction cannot pass as a world one.
        rotation = [17, -26, 41]
        stock = (dict(type="disc", w=12, t=8) if links[0]["mode"] == "cylinder"
                 else dict(type="rect", w=20, h=10, t=4))
        moving = component("moving", stock, [18, 3, 40], [2, 3, 10], links)
        ref = component("ref", stock, [5, -9, 2], rotation)
        before = compute("mesh", dict(model=dict(components=[moving, ref])), True)
        raw = subprocess.check_output(
            ["node", "-e", ANALYZE], input=json.dumps(before).encode(),
            cwd=ROOT, timeout=20)
        freedom = json.loads(raw)
        basis = freedom["basis"]
        self.assertEqual(len(basis), 2 if planar else 1, freedom)
        # Include both a blocked and an allowed component in the attempted drag.
        drag = App.Vector(7, 3, 9)
        direction = App.Rotation(*reversed(rotation)).multVec(App.Vector(*axis))
        along = direction * drag.dot(direction)
        expected = drag - along if planar else along
        delta = App.Vector()
        for row in basis:
            vector = App.Vector(*row)
            delta += vector * drag.dot(vector)
        self.assertGreater(delta.Length, 1e-3)
        self.assertLess((delta - expected).Length, 1e-7)

        # Use the solved pose, not the original seed, just like a viewport drag.
        model = copy.deepcopy(before["model"])
        old, fixed = before["mesh"]["components"]
        self.assertGreater(math.dist(old["position"], moving["position"]), 1e-3)
        target = list(App.Vector(*old["position"]) + delta)
        model["components"][0].update(position=target, rotation=old["rotation"])
        after = compute("mesh", dict(model=model), True)
        solved, reference = after["mesh"]["components"]
        self.assertLess(math.dist(solved["position"], target), 1e-6)
        self.assertLess(math.dist(solved["rotation"], old["rotation"]), 1e-6)
        self.assertEqual(reference["position"], fixed["position"])
        self.assertEqual(reference["rotation"], fixed["rotation"])
        self.assertEqual(after["model"]["components"][0]["mate"],
                         before["model"]["components"][0]["mate"])

    def test_tilted_plane(self):
        self.check_slide([dict(mode="coincident", face=5, targetFace=6, target="ref")],
                         (0, 0, 1), planar=True)

    def test_concentric_slide(self):
        self.check_slide([dict(mode="cylinder", face=1, targetFace=1, target="ref")],
                         (0, 0, 1))

    def test_intersection_of_two_planes(self):
        self.check_slide([dict(mode="coincident", face=5, targetFace=6, target="ref"),
                          dict(mode="distance", face=1, targetFace=2, target="ref", offset=2)],
                         (0, 1, 0))


if __name__ == "__main__":
    unittest.main()
