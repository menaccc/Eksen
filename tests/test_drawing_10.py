"""FreeCAD integration for the 0.10 drawing data used by the SVG front end."""
import math
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
import Part
import drawing


class Drawing10(unittest.TestCase):
    def test_radius_and_length(self):
        quarter = Part.makeCylinder(7, 5, server.App.Vector(), server.App.Vector(0, 0, 1), 90)
        top = drawing.project(quarter)['top']
        self.assertTrue(top['radii'])
        for radius, arc in zip(top['radii'], top['arcs']):
            self.assertEqual(radius[:2], arc[:2])
            self.assertAlmostEqual(radius[2], 14, places=4)
            self.assertAlmostEqual(math.hypot(*radius[:2]), 7, places=4)

    def test_explode_axes_and_validation(self):
        shape = Part.Compound([Part.makeBox(5, 6, 4), Part.makeBox(2, 2, 3, server.App.Vector(11, 3, 0))])
        before = shape.BoundBox.XMax
        normal = drawing.project(shape, dict(kind='explode', spacing=0))['explode']
        moved = drawing.project(shape, dict(kind='explode', offsets=[[0, 0, 0], [4, 6, 10]]))['explode']
        self.assertEqual(normal['parts'][0], moved['parts'][0])
        self.assertAlmostEqual(moved['parts'][1][0] - normal['parts'][1][0], 10/math.sqrt(2), places=5)
        self.assertAlmostEqual(shape.BoundBox.XMax, before)
        for offsets in ([], [[0, 0, 0]], [[0, 0, 0], [0, 0, 1e9]], [[0, 0, 0], [True, 0, 0]]):
            with self.assertRaises(ValueError):
                drawing.project(shape, dict(kind='explode', offsets=offsets))
