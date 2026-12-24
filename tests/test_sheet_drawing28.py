"""Round sheet punches must share coordinates with the real top projection."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
import sheet
import Part
import json
import unittest


def stock(kind, **kwargs):
    s = dict(type=kind, w=50, length=30, t=2, h=20, r=2, k=.4,
             holes=[dict(panel="web", kind="circle", x=x, y=15, d=8) for x in (15, 35)])
    s.update(kwargs)
    return s


class SheetTopHoles(unittest.TestCase):
    def check_top(self, s, expected):
        # Use the normal model serialization, with top-view y pointing down.
        data = json.loads(server.compute("mesh", {"model": {"sheet": s}}))
        self.assertIsNone(data["mesh"]["camModel"])
        actual = data["mesh"]["sheetTopHoles"]
        self.assertEqual(actual, expected)
        top = json.loads(server.compute("drawing", {"model": data["model"]}))["top"]
        for x, y, dia in actual:
            self.assertIn([x, -y, dia], top["centers"])
            self.assertIn([x, -y], top["anchors"])

    def test_flat_and_folded_local_punches(self):
        self.check_top(stock("P"), [[-10, 0, 8], [10, 0, 8]])
        # The left tangent advances by the 4 mm outside setback.
        self.check_top(stock("L"), [[-6, 0, 8], [14, 0, 8]])

    def test_rotated_and_translated_reference_plane(self):
        pose = dict(id=0, origin=[17, 23, 2], u=[0, 1, 0], v=[-1, 0, 0], normal=[0, 0, 1])
        self.check_top(stock("L", sketchFrame=pose), [[17, 17, 8], [17, 37, 8]])

    def test_ignore_slots_vertical_wings_and_outer_rims(self):
        wing = dict(panel="left", kind="circle", x=8, y=15, d=4)
        slot = dict(panel="web", kind="slotX", x=14, y=12, d=4, l=12)
        self.check_top(stock("L", holes=[wing, slot]), [])
        self.check_top(stock("L", holes=[wing, slot], open=True), [[-33.39823, 0, 4]])
        outer = dict(type="circle", x=20, y=30, r=15)
        inside = dict(type="circle", x=18, y=29, r=2)
        self.check_top(dict(type="P", t=2, outline=dict(profile=outer, innerProfiles=[inside])),
                       [[18, 29, 4]])

    def test_modified_stock_filters_filled_holes_and_bosses(self):
        s = stock("P")
        shape = sheet._solid({"sheet": s})
        self.assertEqual(sheet.top_holes(s, shape), [[-10, 0, 8], [10, 0, 8]])
        boss = Part.makeCylinder(4, 4, server.App.Vector(-10, 0, -2))
        self.assertEqual(sheet.top_holes(s, shape.fuse(boss)), [[10, 0, 8]])

    def test_standard_part_mesh_stays_separate(self):
        data = server.compute("mesh", server.samples()[0], True)
        self.assertNotIn("sheetTopHoles", data["mesh"])


if __name__ == "__main__":
    unittest.main()
