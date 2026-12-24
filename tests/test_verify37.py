"""Swept tool regressions with analytic contacts, independent of toolpath generation."""
import json
import math
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
import Part
import verify37

V = server.App.Vector


def sweep(shape, a, b, op='surface37', allowance=0):
    setup = dict(op=op, tool=2., tolerance=.02, allowance=allowance, safe=5.)
    moves = [[*a, 'plunge'], [*b, 'cut']]
    out = verify37.check(shape, setup, moves)
    json.dumps(out, allow_nan=False)
    return out


class SweptTool(unittest.TestCase):
    def setUp(self):
        self.box = Part.makeBox(2, 2, 4, V(-1,-1,-4))
        # Wedge from z = -4 to 0 with upper plane z = x/2 - 2.
        ring = [V(-4,-3,-5), V(4,-3,-5), V(4,-3,0), V(-4,-3,-4), V(-4,-3,-5)]
        self.ramp = Part.Face(Part.makePolygon(ring)).extrude(V(0,6,0))

    def test_endpoints_clear_but_span_crosses_a_thin_rib(self):
        rib = Part.makeBox(.04, 4, 3, V(.11,-2,-3))
        for op in ('pocket37', 'contour37', 'rough37', 'surface37'):
            with self.subTest(op=op):
                sweep(rib, (-4,0,3), (-4,0,-.2), op)
                sweep(rib, (6,0,3), (6,0,-.2), op)
                with self.assertRaisesRegex(ValueError, '1. hareket'):
                    sweep(rib, (-4,0,-.2), (6,0,-.2), op)

    def test_shank_hits_an_overhang_even_when_ball_clears(self):
        bridge = Part.makeBox(10, 2, 1, V(-5,-1,-1))
        sweep(bridge, (0,2,-4), (1,2,-4))
        with self.assertRaises(ValueError):
            sweep(bridge, (0,1.99,-4), (1,1.99,-4))

    def test_horizontal_circle_tangent_only_at_corner_midspan(self):
        # The closest point is interior to the span, at a corner of the solid.
        q = 1 + 1/math.sqrt(2)
        for op in ('surface37', 'contour37'):
            sweep(self.box, (q-1,q+1,-3), (q+1,q-1,-3), op)
            with self.assertRaises(ValueError):
                sweep(self.box, (q-1.01,q+.99,-3), (q+.99,q-1.01,-3), op)

    def test_ball_tracks_slope_with_normal_allowance(self):
        for allowance in (0., .35):
            h = (1+allowance) * math.hypot(1,.5) - 1
            sweep(self.ramp, (-2,0,-3+h), (2,0,-1+h), allowance=allowance)
            with self.assertRaises(ValueError):
                sweep(self.ramp, (-2,0,-3.01+h), (2,0,-1.01+h), allowance=allowance)

    def test_ball_crosses_right_angle_edge_without_touching_vertical_wall(self):
        # The flat tip would interfere, but only the lower hemisphere is near the corner.
        sweep(self.box, (1.8,-3,-.4), (1.8,3,-.4))
        with self.assertRaises(ValueError):
            sweep(self.box, (1.8,-3,-.42), (1.8,3,-.42))

    def test_roughing_clips_slopes_and_reserves_axial_and_radial_stock(self):
        for allowance in (0., .2):
            z = -1.5 + allowance*1.5
            sweep(self.ramp, (0,-2,z), (0,2,z), 'rough37', allowance)
            with self.assertRaises(ValueError):
                sweep(self.ramp, (0,-2,z-.01), (0,2,z-.01), 'rough37', allowance)
        sweep(self.box, (-.5,0,0), (.5,0,0), 'pocket37', .25)
        with self.assertRaises(ValueError):
            sweep(self.box, (-.5,0,0), (.5,0,0), 'rough37', .25)

    def test_plunge_fits_bore_until_lateral_wall_intrusion(self):
        bored = Part.makeBox(12,12,5,V(-6,-6,-5)).cut(Part.makeCylinder(2,6,V(0,0,-5)))
        before = [*bored.Placement.Base], bored.Volume
        for op in ('surface37','pocket37'):
            result = sweep(bored, (0,0,5), (0,0,-5), op)
            self.assertEqual(result['segments'], 1)
            self.assertGreater(result['triangles'], 12)
            with self.assertRaises(ValueError):
                sweep(bored, (1.1,0,5), (1.1,0,-5), op)
        self.assertEqual(before, ([*bored.Placement.Base], bored.Volume))

    def test_nested_roughing_reduces_only_identical_xy_sweeps(self):
        moves = [[0,0,5,'rapid']]
        for i in range(1, 101):
            a, b = (-3, 3) if i % 2 else (3, -3)
            z = -i / 30
            moves.extend([[a,3,5,'rapid'], [a,3,z,'plunge'],
                          [b,3,z,'cut'], [b,3,5,'rapid']])
        result = verify37.check(self.box, dict(op='rough37', tool=2.), moves)
        self.assertEqual(result['segments'], 400)
        self.assertEqual(result['sweeps'], 1)
        # A deep cut must still fail even if a shallower one clears the part.
        deep = [[-3,0,.1,'rapid'], [3,0,.1,'cut'], [3,0,-.1,'plunge'], [-3,0,-.1,'cut']]
        with self.assertRaisesRegex(ValueError, '3. hareket'):
            verify37.check(self.box, dict(op='rough37', tool=2.), deep)

    def test_equal_bounding_boxes_do_not_merge_opposite_diagonals(self):
        obstacle = Part.makeBox(.2,.2,2,V(1.9,-2.1,-2))
        moves = [[-4,-4,-1,'plunge'], [4,4,-1,'cut'], [4,-4,-1,'cut'],
                 [-4,4,-1,'cut']]
        with self.assertRaisesRegex(ValueError, '3. hareket'):
            verify37.check(obstacle, dict(op='rough37', tool=2.), moves)

    def test_bad_shape_or_move_rejected(self):
        multi = Part.makeCompound([self.box, Part.makeBox(2,2,2,V(4,0,-2))])
        for obj, end, op in ((multi, (0,0,5), 'surface37'), (self.box, (0,0,5), 'other'),
                             (self.box, (0,0,float('nan')), 'surface37'),
                             (self.box, (1,0,4), 'contour37')):
            with self.assertRaises(ValueError):
                sweep(obj, (0,0,5), end, op)


if __name__ == '__main__':
    unittest.main()
