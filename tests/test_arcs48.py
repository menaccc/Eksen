"""Continuous approximation, direction, length and index invariants."""
import math
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from arcs48 import fit


def circle(r, angle, n, rounded=True):
    pts = [(128 + r*math.cos(k*angle/n), 120 + r*math.sin(k*angle/n)) for k in range(n+1)]
    return [(round(x, 4), round(y, 4)) for x, y in pts] if rounded else pts


class Fitting(unittest.TestCase):
    def check_runs(self, pts, tol):
        start = 0
        runs = fit(pts, tol)
        for stop, i, j, sweep, length in runs:
            self.assertTrue(start < stop <= min(start+64, len(pts)-1))
            if sweep == 0:
                self.assertEqual((stop, i, j), (start+1, 0, 0))
                self.assertEqual(length, math.dist(pts[start], pts[stop]))
            else:
                self.assertGreaterEqual(stop-start, 2)
                self.assertEqual((i, j), (round(i, 5), round(j, 5)))
                self.assertLessEqual(abs(sweep), math.radians(165))
                r = math.hypot(i, j)
                self.assertTrue(.45 <= r <= 500)
                self.assertAlmostEqual(length, r*abs(sweep))
                x, y = pts[start]
                center = (x+i, y+j)
                self.assertLessEqual(abs(math.dist(center,pts[stop])-r), .000015)
                initial = math.atan2(-j, -i)
                last = 0
                for k in range(start, stop):
                    a, b = pts[k:k+2]
                    for step in range(1, 13):
                        f = step/12
                        px = a[0]*(1-f) + b[0]*f - center[0]
                        py = a[1]*(1-f) + b[1]*f - center[1]
                        self.assertLessEqual(abs(math.hypot(px, py) - r), min(tol,.025))
                        angle = math.remainder(math.atan2(py, px) - initial, math.tau)
                        self.assertGreater((angle-last)*sweep, 0.)
                        last = angle
                self.assertAlmostEqual(last, sweep, places=9)
            start = stop
        self.assertEqual(start, len(pts)-1)
        return runs

    def test_clockwise_and_counterclockwise_full_bores(self):
        for angle in (math.tau, -math.tau):
            runs = self.check_runs(circle(3.13, angle, 48), .015)
            self.assertTrue(3 <= len(runs) <= 5)
            self.assertTrue(all(run[3]*angle > 0 for run in runs))

    def test_look_at_chords_not_only_perfect_vertices(self):
        # All vertices lie on one circle but chord midpoints deviate 0.021 mm.
        pts = circle(10, math.pi/2, 12, rounded=False)
        self.assertEqual(len(self.check_runs(pts, .01)), 12)
        self.assertLess(len(self.check_runs(pts, .025)), 12)
        # A loose caller tolerance still cannot round a sharp corner.
        self.assertEqual(len(self.check_runs([(0,0),(2,0),(2,2)], 1)), 2)

    def test_radius_range_and_disabled_mode(self):
        self.assertEqual(fit([], .01), [])
        self.assertEqual(fit([(1,2)], .01), [])
        for r, angle in ((.4, .2), (510., .01)):
            self.assertEqual(len(self.check_runs(circle(r,angle,4,False), .02)), 4)
        self.assertEqual(len(self.check_runs(circle(4,.5,7), 0)), 7)
        for tol in (-1, float("inf"), float("nan")):
            with self.assertRaises(ValueError):
                fit([], tol)

    def test_inflections_and_straights(self):
        wave = [(k*.1, math.sin(k*.1)) for k in range(180)]
        runs = self.check_runs(wave, .012)
        self.assertLess(len(runs), 90)
        start = 0
        for stop, _, _, sweep, _ in runs:
            for k in range(start+1, stop):
                a, b, c = wave[k-1:k+2]
                turn = (b[0]-a[0])*(c[1]-b[1]) - (b[1]-a[1])*(c[0]-b[0])
                self.assertGreaterEqual(turn*sweep, 0.)
            start = stop
        pts = [(n*.5, 1) for n in range(301)]
        self.assertEqual(len(self.check_runs(pts, .01)), 300)


if __name__ == "__main__":
    unittest.main()
