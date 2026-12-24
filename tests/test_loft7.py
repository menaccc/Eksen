"""Multisection solids, guide correspondence and oriented 3D sweeps."""
import json
import math
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App
import parts
import profiles


def rect(w=8, h=4, **kw):
    return dict(type="rect", w=w, h=h, **kw)


def circle(r=2, **kw):
    return dict(type="circle", r=r, **kw)


def loft(first, last, **kw):
    return dict(dict(kind="loft", profile=first, top=last, length=-40), **kw)


def sweep(profile, **kw):
    return dict(dict(kind="sweep", profile=profile, path=[[0,0,0],[0,0,40]]), **kw)


class Loft7(unittest.TestCase):
    def setUp(self):
        self.existing = set(App.listDocuments())

    def tearDown(self):
        for name in set(App.listDocuments())-self.existing:
            App.closeDocument(name)

    def build(self, spec, stock=None):
        raw = dict(stock=stock, operations=[spec]) if stock else dict(base=spec)
        model = parts.validate(raw)
        self.assertEqual(parts.validate(json.loads(json.dumps(model))), model)
        doc, obj = parts.build(model)
        self.assertTrue(obj.Shape.isValid())
        self.assertEqual(len(obj.Shape.Solids),1)
        self.assertEqual([o.Name for o in doc.Objects if hasattr(o,"Shape") and o.Visibility],[obj.Name])
        self.assertIsNone(parts.cam_model(model))
        self.assertTrue(len(parts.mesh(obj)["faces"])>0)
        return doc, obj

    def test_frusta_and_smooth(self):
        # Two truncated cones with diameters 4 to 10 and 10 to 6.
        case = loft(circle(),circle(3),middle=[dict(at=25,profile=circle(5))])
        _, obj = self.build(case)
        self.assertEqual(len(obj.Sections),3)
        self.assertAlmostEqual(obj.Shape.Volume, math.pi*(10*(4+10+25) + 30*(25+15+9))/3,3)
        _, smooth = self.build(dict(case,blend="smooth"))
        self.assertFalse(smooth.Ruled)
        self.assertNotAlmostEqual(smooth.Shape.Volume,obj.Shape.Volume,1)
        _, extended = self.build(loft(rect(x=-2),rect(x=6),middle=[
            dict(at=i*10,profile=rect(x=i-2,y=i*.2)) for i in range(1,9)]))
        self.assertEqual(len(extended.Sections),10)
        self.assertAlmostEqual(extended.Shape.Volume,1280,4)

    def test_matching_controls_orientation(self):
        for direction in (1,-1):
            # Connecting one corner forward gives a linearly interpolated
            # quarter turn. Its section area = A * ((1-t)^2+t^2).
            _, obj = self.build(loft(rect(),rect(corner=1),blend="corners",length=direction*30))
            self.assertAlmostEqual(obj.Shape.Volume,640,5)
        _, obj = self.build(loft(rect(angle=30,x=18,y=3),rect(angle=30,x=18,y=3),blend="corners"))
        center = obj.Shape.CenterOfMass
        self.assertLess((center-App.Vector(18,3,20)).Length,1e-6)
        self.assertAlmostEqual(obj.Shape.Volume,1280,5)
        for mode in ("corners","rail"):
            with self.assertRaisesRegex(ValueError,"Köşe"):
                self.build(loft(rect(),rect(corner=2),blend=mode))

    def test_guide_and_tangent(self):
        _, obj = self.build(loft(rect(),rect(w=16,h=8),blend="rail",tangent="both"))
        # Cubic smoothstep in both dimensions: width factor 1 + 3t² - 2t³.
        self.assertAlmostEqual(obj.Shape.Volume,8*4*40*(2+13/35),4)
        _, staggered = self.build(loft(rect(),rect(x=1),blend="rail",tangent="start",
            middle=[dict(at=25,profile=rect(x=5)),dict(at=60,profile=rect(x=-4))]))
        self.assertAlmostEqual(staggered.Shape.Volume,1280,4)

    def test_centerline_and_native_reopen(self):
        doc, obj = self.build(loft(circle(),circle(),blend="center",
                                  middle=[dict(at=50,profile=circle(x=4))]))
        self.assertEqual(obj.TypeId,"Part::Sweep")
        self.assertEqual(len(obj.Sections),3)
        length = obj.Spine[0].Shape.Length
        self.assertGreater(length,40)
        self.assertAlmostEqual(obj.Shape.Volume,4*math.pi*length,1)
        with tempfile.TemporaryDirectory() as folder:
            path = str(Path(folder)/"sweep.FCStd")
            vol, name = obj.Shape.Volume, obj.Name
            doc.saveAs(path)
            App.closeDocument(doc.Name)
            doc = App.openDocument(path)
            doc.recompute()
            self.assertAlmostEqual(doc.getObject(name).Shape.Volume,vol,4)
            App.closeDocument(doc.Name)

    def test_ellipse_and_slot(self):
        for profile, area in [(dict(type="ellipse",w=8,h=4),8*math.pi),
                              (dict(type="slot",w=8,h=4),16+4*math.pi)]:
            _, obj = self.build(sweep(profile,orientation="frenet"))
            self.assertTrue(obj.Frenet)
            self.assertAlmostEqual(obj.Shape.Volume,40*area,4)
            _, obj = self.build(loft(profile,profile))
            self.assertAlmostEqual(obj.Shape.Volume,40*area,4)

    def test_angular_station_and_guide(self):
        _,obj = self.build(sweep(rect(),twist=90))
        mid = obj.Shape.slice(App.Vector(0,0,1),20)[0].optimalBoundingBox(False,False)
        self.assertAlmostEqual(mid.XLength,6*math.sqrt(2),3)
        self.assertAlmostEqual(mid.YLength,6*math.sqrt(2),3)
        self.assertAlmostEqual(obj.Shape.Volume,1280,1)
        _,obj = self.build(sweep(rect(),guide=[[10,0,0],[0,10,20],[10,0,40]]))
        mid = obj.Shape.slice(App.Vector(0,0,1),20)[0].optimalBoundingBox(False,False)
        self.assertAlmostEqual(mid.XLength,4,3)
        self.assertAlmostEqual(mid.YLength,8,3)

    def test_curves_and_transition(self):
        points = [[0,20,0],[-20,0,0],[0,-20,0]]
        for kind, length in [("arc",20*math.pi),("circle",40*math.pi)]:
            _, obj = self.build(sweep(circle(),curve=kind,path=points))
            self.assertAlmostEqual(obj.Shape.Volume,length*4*math.pi,3)
            self.assertAlmostEqual(obj.Spine[0].Shape.Length,length,4)
        _, obj = self.build(sweep(circle(),curve="spline",path=[[0,0,0],[20,4,5],[40,15,-3]]))
        self.assertGreater(obj.Spine[0].Shape.Length,40)
        _, obj = self.build(sweep(rect(),path=[[0,0,0],[0,0,40],[40,0,40]],transition="round"))
        self.assertEqual(obj.Transition,"Round corner")

    def test_side_face_cut_and_add(self):
        stock = dict(type="rect",w=80,h=60,t=20,r=0)
        plane = dict(id=1,origin=[40,0,-10],u=[0,1,0],v=[0,0,1],normal=[1,0,0])
        for sign, mode in [(1,"add"),(-1,"cut")]:
            case = loft(rect(),rect(corner=1),blend="corners",mode=mode,plane=plane,length=-sign*9)
            _, obj = self.build(case,stock)
            self.assertAlmostEqual(obj.Shape.Volume,80*60*20+sign*192,3)
            case = sweep(circle(),curve="arc",mode=mode,plane=plane,
                         path=[[-10,0,0],[0,0,sign*10],[10,0,0]])
            _, obj = self.build(case,stock)
            self.assertAlmostEqual(obj.Shape.Volume,80*60*20+sign*40*math.pi**2,3)

    def test_ball_tool(self):
        stock = dict(type="rect",w=60,h=35,t=15,r=0)
        case = sweep(circle(),path=[[-9,0,0],[9,0,0]],mode="cut",ball=True)
        _, obj = self.build(case,stock)
        self.assertEqual(obj.Tool.TypeId,"Part::MultiFuse")
        removed = 60*35*15-obj.Shape.Volume
        self.assertAlmostEqual(removed,(18*4*math.pi+4/3*8*math.pi)/2,4)
        _, bent = self.build(dict(case,path=case["path"]+[[9,10,0]]),stock)
        self.assertLess(bent.Shape.Volume,obj.Shape.Volume)
        for invalid in [dict(case,mode="base"),dict(case,profile=rect()),
                        dict(case,curve="spline"),dict(case,path=[[i,0,0] for i in range(9)])]:
            with self.assertRaises(ValueError):
                profiles.validate(invalid)

    def test_failures(self):
        for raw in [loft(circle(),rect(),blend="corners"), loft(rect(),rect(),blend="bad"),
                    loft(rect(),rect(),middle=[{}]*9),
                    loft(rect(),rect(),middle=[dict(at=100,profile=rect())]),
                    loft(rect(),rect(),middle=[dict(at=i,profile=rect()) for i in (60,20)]),
                    loft(rect(),rect(corner=-1)),loft(rect(),rect(corner=3)),
                    sweep(circle(),curve="circle"),sweep(rect(),curve="arc",path=[[0,0,i] for i in range(3)]),
                    sweep(rect(),curve="arc",path=[[0,0,0],[0,1,2],[0,2,0]],twist=30),
                    sweep(rect(),guide=[[1,0,0],[1,0,10]]),sweep(rect(),guide=[[0,0,0],[1,0,40]]),
                    sweep(rect(),guide=[[1,0,i] for i in (0,30,20,40)]),
                    sweep(rect(),twist=361),sweep(circle(),twist=1),
                    sweep(dict(type="slot",w=4,h=8)),sweep(rect(angle=float("inf")))]:
            with self.subTest(raw=raw),self.assertRaises(ValueError):
                profiles.validate(raw)
