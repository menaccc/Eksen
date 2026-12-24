"""Continuous ball-tip sweeps, independent of the OpenCAMLib contact API."""
import math
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
import Part
import raster37 as raster

V = server.App.Vector


def sweep(lines):
    """Include interior points of every commanded segment, also long simplified lines."""
    for line in lines:
        for a, b in zip(line, line[1:]):
            count = max(1, math.ceil(math.dist(a, b) / .11))
            for j in range(count+1):
                yield tuple(x + (y-x)*j/count for x, y in zip(a, b))


def boss():
    return Part.makeBox(60, 40, 8, V(-30,-20,-20)).fuse(Part.makeCylinder(8,12,V(0,0,-12)))


def plan(shape, **opts):
    setup = dict(tool=6, tolerance=.05, allowance=.0, axis="x", stepover=25)
    setup.update(opts)
    before = shape.Placement.toMatrix().A
    result = raster.paths(shape, setup)
    assert shape.Placement.toMatrix().A == before
    return result


class Finishing(unittest.TestCase):
    def test_round_boss_and_vertical_walls(self):
        extra = .2
        result = plan(boss(), allowance=extra)
        lines = result['lines']
        self.assertGreater(result['splits'], 0)
        self.assertLess(sum(len(row)+4 for row in lines), raster.MAX_MOTIONS)
        self.assertTrue(any(row[0][0] < row[-1][0] for row in lines))
        self.assertTrue(any(row[0][0] > row[-1][0] for row in lines))
        self.assertLess(min(z for x,y,z in sweep(lines)), -11.6)
        for x, y, z in sweep(lines):
            self.assertGreaterEqual(z, -12 + extra)
            gap = max(0., math.hypot(x, y) - 8)
            self.assertGreaterEqual(math.hypot(gap, max(0., z+3)), 3 + extra)

    def test_spherical_surface_and_y_axis(self):
        radius = 9
        sphere = Part.makeSphere(radius, V(0, 0, -radius))
        lines = plan(sphere, axis='y', tool=4, tolerance=.08, allowance=.1)['lines']
        self.assertGreater(len(lines), 10)
        for line in lines:
            self.assertAlmostEqual(line[0][0], line[-1][0])
        for x, y, z in sweep(lines):
            self.assertLess(math.hypot(x, y), radius)
            distance = math.hypot(x, y, z+radius+2)
            self.assertGreaterEqual(distance, radius+2+.1)
            self.assertLess(distance, radius+2+.24)

    def test_ramp_uses_ball_centre_compensation(self):
        points = [V(-20,-15,-15), V(20,-15,-15), V(20,-15,0), V(-20,-15,-10)]
        slope = Part.Face(Part.makePolygon(points+[points[0]])).extrude(V(0,30,0))
        result = plan(slope, stepover=30)
        self.assertLess(sum(map(len, result['lines'])), result['samples']/2)
        for x, y, z in sweep(result['lines']):
            if abs(x) < 16:
                # Signed normal separation from z = .25*x - 5.
                sep = (z+3 + 5 - x*.25) / math.hypot(1, .25)
                self.assertGreaterEqual(sep, 3)
                self.assertLess(sep, 3.12)

    def test_through_voids_are_never_joined(self):
        hole = Part.makeCylinder(7, 25, V(-20, 0, -22))
        lines = plan(boss().cut(hole), axis='y')['lines']
        self.assertTrue(any(abs(p[0]+20) < 2 for line in lines for p in line))
        for x, y, z in sweep(lines):
            self.assertGreaterEqual(math.hypot(x+20, y), 7)

    def test_blind_conical_pocket(self):
        body = Part.makeBox(50,40,10,V(-25,-20,-10))
        bowl = body.cut(Part.makeCone(5,12,6,V(0,0,-6)))
        lines = plan(bowl, tool=4)['lines']
        heights = [z for x, y, z in sweep(lines)]
        self.assertGreater(min(heights), -6)
        self.assertLess(min(heights), -5.8)
        self.assertTrue(any(-4 < z < -2 for z in heights))
        self.assertTrue(all(any(p[2] < 0 for p in line) for line in lines))

    def test_flat_and_unsafe_inputs_are_rejected(self):
        shape = Part.makeBox(20,10,6,V(-10,-5,-6))
        with self.assertRaisesRegex(ValueError, "derinlik"):
            plan(shape)
        with self.assertRaises(ValueError):
            plan(Part.makeSphere(9))
        for fields in [dict(tool=0), dict(stepover=0), dict(allowance=-1),
                       dict(axis='z'), dict(tolerance=float("nan"))]:
            with self.assertRaises(ValueError):
                plan(shape, **fields)
        with patch.object(raster, 'MAX_SAMPLES', 10), self.assertRaises(ValueError):
            plan(boss())
        with patch.object(raster, 'MAX_MOTIONS', 10), self.assertRaises(ValueError):
            plan(boss())

    def test_no_contact_returns_floor_in_input_order(self):
        stl = raster.surface(raster.triangles(boss(), .01))
        heights = raster.drop(stl, raster.ocl.CylCutter(4, 30),
                              [(0,0), (40,40), (12,2), (50,50)], -100.)
        self.assertEqual(heights, [0., -100., -12., -100.])


if __name__ == '__main__':
    unittest.main()
