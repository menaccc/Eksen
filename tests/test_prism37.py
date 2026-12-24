"""Geometry, depth and continuous-segment checks for 2.5D freeform drafts."""
import math
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
import FreeCAD as App
import Part
import prism37
from shapely.geometry import MultiLineString, Point, Polygon

V = App.Vector
L = [(-22,-12),(22,-12),(22,-3),(3,-3),(3,12),(-22,12)]


def block():
    return Part.makeBox(60,40,8,V(-30,-20,-8))


def extrude(points, depth):
    boundary = Part.makePolygon([V(x,y,0) for x,y in [*points, points[0]]])
    return Part.Face(boundary).extrude(V(0,0,-depth))


def cylinder(r, depth, x=0, y=0):
    return Part.makeCylinder(r,depth,V(x,y,-depth))


def plan(shape, op='pocket37', **options):
    cfg = dict(op=op,tool=4,stepdown=2,stepover=40,allowance=0,tolerance=.02,axis='x')
    cfg.update(options)
    return prism37.paths(shape,cfg)


def region(rows):
    return MultiLineString([[(x,y) for x,y,_ in r] for r in rows])


class Prism37(unittest.TestCase):
    def test_external_l_follows_recess_without_gouging(self):
        obj = extrude(L,7.5)
        self.assertEqual(prism37.eligible(obj),['contour37'])
        before = obj.exportBrepToString()
        paths = plan(obj,'contour37',allowance=.25)['lines']
        self.assertEqual(obj.exportBrepToString(),before)
        self.assertEqual(len(paths),4)
        self.assertEqual(paths[-1][0][2],-7.5)
        for loop in paths:
            self.assertEqual(loop[0],loop[-1])
            self.assertEqual(len(set(p[2] for p in loop)),1)
        trace = region(paths[:1])
        self.assertGreaterEqual(trace.distance(Polygon(L)),2.25)
        self.assertLess(trace.distance(Point(12,-3)),2.27)
        # The narrow shoulder is part of the contour, not a stock-box shortcut.
        self.assertLess(trace.distance(Point(3,7)),2.27)

    def test_l_pocket_is_clipped_on_both_scan_axes(self):
        obj = block().cut(extrude(L,4.25))
        self.assertIn('pocket37',prism37.eligible(obj))
        for axis in ('x','y'):
            lines = plan(obj,axis=axis)['lines']
            self.assertEqual([r[0][2] for r in lines],sorted([r[0][2] for r in lines],reverse=True))
            trace = region([r for r in lines if r[0][2]==-4.25])
            self.assertTrue(Polygon(L).covers(trace))
            self.assertGreaterEqual(Polygon(L).boundary.distance(trace),2)
            segments=[r for r in lines if len(r)==2]
            index=1 if axis=='x' else 0
            self.assertTrue(segments)
            self.assertTrue(all(a[index]==b[index] for a,b in segments))
            for point in [(-11,1),(10,-7),(-5,-6),(-18,8)]:
                self.assertLess(trace.distance(Point(*point)),1)

    def test_flat_floor_with_island_and_neighboring_through_cut(self):
        obj = block().cut(cylinder(15,4).cut(cylinder(4,4))).cut(cylinder(3,8,24))
        original = obj.Volume
        rows = plan(obj,stepover=80)['lines']
        shallow = region([r for r in rows if r[0][2]==-4])
        deep = region([r for r in rows if r[0][2] < -4])
        self.assertGreaterEqual(shallow.distance(Point(0,0)),6)
        self.assertLess(shallow.distance(Point(0,0)),6.02)
        self.assertLess(shallow.distance(Point(-10,0)),2)
        self.assertTrue(all(math.hypot(x-24,y)<1 for l in deep.geoms for x,y in l.coords))
        self.assertEqual(min(r[0][2] for r in rows),-8)
        self.assertAlmostEqual(obj.Volume,original)

    def test_stepped_pocket_is_recomputed_below_each_floor(self):
        obj = block().cut(cylinder(15,3)).cut(cylinder(6,5.5))
        rows = plan(obj,stepdown=9,stepover=65)
        self.assertTrue(any('sınırlandı' in w for w in rows['warnings']))
        self.assertEqual(sorted({r[0][2] for r in rows['lines']}),[-5.5,-4.25,-3,-1.5])
        for row in rows['lines']:
            limit = 4 if row[0][2] < -3 else 13
            self.assertTrue(all(math.hypot(x,y)<limit for x,y,z in row))

    def test_spline_contour_and_blind_pocket(self):
        s=Part.BSplineCurve()
        s.interpolate([V(x,y,0) for x,y in [
            (-22,0),(-20,12),(0,18),(25,11),(25,-9),(0,-16),(-20,-12)]],True)
        wire=Part.Wire([s.toShape()])
        body=Part.Face(wire).extrude(V(0,0,-4))
        check=Polygon([(p.x,p.y) for p in wire.discretize(Deflection=.0001)[:-1]])
        for solid,op in [(body,'contour37'),(block().cut(body),'pocket37')]:
            self.assertIn(op,prism37.eligible(solid))
            paths=plan(solid,op)['lines']
            path=region([line for line in paths if line[0][2]==-4])
            self.assertGreaterEqual(path.distance(check.boundary),2)
            if op=='contour37':
                self.assertTrue(path.disjoint(check))
            else:
                self.assertTrue(check.covers(path))

    def test_rounded_corner_offset_with_arc_sag(self):
        obj=block()
        edges=[edge for edge in obj.Edges if edge.BoundBox.ZLength>7.9]
        filleted=obj.makeFillet(4,edges)
        self.assertIn('contour37',prism37.eligible(filleted))
        path=region(plan(filleted,'contour37')['lines'][:1])
        for x in (-26,26):
            for y in (-16,16):
                self.assertGreaterEqual(path.distance(Point(x,y)),6)
                self.assertLess(path.distance(Point(x,y)),6.02)

    def test_unsupported_slope_undercut_and_multiple_solids(self):
        for solid in [Part.makeCone(12,8,8,V(0,0,-8)),
                      block().cut(Part.makeCylinder(5,4,V(0,0,-8))),
                      Part.makeCompound([block(),cylinder(3,6,45)])]:
            self.assertEqual(prism37.eligible(solid),[])
            for op in ['contour37','pocket37']:
                with self.assertRaises(ValueError):
                    plan(solid,op)

    def test_invalid_geometry_or_inaccessible_pocket_rejects_all_paths(self):
        # One usable opening is insufficient when a second cannot be cleared.
        obj=block().cut(cylinder(8,4,-15)).cut(cylinder(2,4,15))
        with self.assertRaises(ValueError):
            plan(obj)
        with self.assertRaises(ValueError):
            plan(block())
        with self.assertRaises(ValueError):
            plan(block().cut(cylinder(12,5)),axis='z')
        with self.assertRaises(ValueError):
            plan(block(),'contour37',stepdown=.001)

    def test_narrow_notch_is_not_bridged(self):
        obj=extrude([(-20,-15),(20,-15),(20,15),(1,15),(1,-9),(-1,-9),(-1,15),(-20,15)],4)
        with self.assertRaisesRegex(ValueError,'[Dd]ar'):
            plan(obj,'contour37')
        self.assertTrue(plan(obj,'contour37',tool=1)['lines'])


if __name__=='__main__':
    unittest.main()

