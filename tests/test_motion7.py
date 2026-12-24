"""FreeCAD and analytic checks for the assembly motion window."""
import json
import math
from pathlib import Path
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server
import motion7


def block(key, **kw):
    shape = dict(stock=dict(type="rect",w=12,h=8,t=5,r=0), features=[])
    return dict(id=key,name=key,model=shape, **kw)


def solve(rows=None, groups=None, **options):
    q = dict(driver="a",axis="X",mode="key",keys=[dict(t=0),dict(t=1,x=20)])
    q.update(options)
    m = dict(components=rows or [block("a")])
    if groups:
        m["groups"] = groups
    return json.loads(server.compute("motion",dict(model=m,study=q)))["frames"]


class Motion(unittest.TestCase):
    def setUp(self):
        before = set(server.App.listDocuments())
        self.addCleanup(lambda: self.assertEqual(set(server.App.listDocuments()),before))

    def test_profile_keys_world_and_camera(self):
        rows=[block("a",position=[7,0,0]),block("b",mate=dict(target="a",mode="top"))]
        frames=solve(rows,keys=[dict(t=0,ease="linear",yaw=30),dict(t=1,x=10,yaw=60,hide="a"),
                                dict(t=1.155,x=12,zoom=2),dict(t=2,x=0)])
        self.assertEqual(len(frames),62)
        self.assertEqual(frames[15]["origin"],[12,0,0])
        self.assertEqual(frames[15]["matrices"][1][3],5)
        self.assertEqual(frames[15]["yaw"],45)
        self.assertEqual(frames[29]["hide"],"")
        self.assertEqual(frames[30]["hide"],"a")
        self.assertEqual(frames[35]["zoom"],2)
        self.assertEqual(frames[35]["t"],1.155)
        self.assertEqual(frames[-1]["origin"],[7,0,0])

    def test_velocity_accel_and_effort(self):
        frames=solve(mass=2,stiffness=200,damping=10,friction=.15,load=.2)
        mid=frames[15]
        self.assertAlmostEqual(mid["x"],10)
        self.assertAlmostEqual(mid["v"],37.5)
        self.assertAlmostEqual(mid["a"],0)
        self.assertAlmostEqual(mid["effort"],2+.375+.15-.2)
        self.assertAlmostEqual(frames[0]["v"],0)
        self.assertAlmostEqual(frames[-1]["a"],0)
        self.assertAlmostEqual(frames[5]["a"],20*60*(1/6)*(5/6)*(2/3))

    def test_pair_clearance_and_overlaps(self):
        rows=[block("a"),block("b",position=[24,0,0])]
        frames=solve(rows,other="b",mode="motor",speed=48)
        self.assertAlmostEqual(frames[0]["gap"],12)
        self.assertAlmostEqual(frames[15]["gap"],0)
        self.assertAlmostEqual(frames[15]["overlap"],12*8*5)
        self.assertAlmostEqual(frames[-1]["gap"],12)
        self.assertEqual(sum("gap" in r for r in frames),17)

    def test_pair_event_threshold_and_continuation(self):
        rows=[block("a"),block("b",position=[24,0,0])]
        frames=solve(rows,other="b",mode="motor",speed=48,event="gap",limit=8)
        ev=[d for d in frames if d.get("event")]
        self.assertEqual(len(ev),1)
        self.assertLessEqual(ev[0]["gap"],8)
        self.assertGreater(ev[0]["gap"],0)
        frames=solve(rows,other="b",mode="motor",speed=48,event="overlap")
        ev=[d for d in frames if d.get("event")]
        self.assertEqual(len(ev),1)
        self.assertGreater(ev[0]["overlap"],0)
        with self.assertRaises(ValueError):
            solve(rows,event="overlap")

    def test_geared_motor_unwrapped_rotation(self):
        mate=dict(target="a",mode="gear",driverTeeth=16,teeth=32,reference=0,
                  position=[30,0,0],rotation=[0,0,0])
        rows=[block("a"),block("b",mate=mate)]
        frames=solve(rows,mode="motor",axis="RZ",speed=540,stiffness=1,damping=2)
        self.assertAlmostEqual(frames[-1]["x"],540)
        self.assertAlmostEqual(frames[-1]["effort"],9*math.pi)
        self.assertAlmostEqual(frames[-1]["matrices"][0][0],-1)
        self.assertAlmostEqual(frames[-1]["matrices"][1][4],-1)

    def test_spring_and_torsion(self):
        f=solve(mode="free",stiffness=4*math.pi**2,keys=[dict(t=0,x=10),dict(t=1)])[-1]
        self.assertAlmostEqual(f["x"],10)
        self.assertAlmostEqual(f["effort"],0)
        f=solve(mode="free",axis="RZ",stiffness=4,mass=1,damping=4,load=4)[-1]
        self.assertAlmostEqual(f["x"],math.degrees(1-3*math.exp(-2)))
        self.assertAlmostEqual(f["v"],math.degrees(4*math.exp(-2)))
        f=solve(mode="free",mass=1,stiffness=2,damping=3,load=2)[-1]
        self.assertAlmostEqual(f["x"],1000*(1-math.exp(-1))**2)

    def test_falling_coordinate_and_viscous_drag(self):
        f=solve(mode="free",axis="Z",gravity=-9.81)[-1]
        self.assertAlmostEqual(f["x"],-4905)
        self.assertAlmostEqual(f["v"],-9810)
        f=solve(mode="free",axis="Z",gravity=-9.81,damping=1)[-1]
        self.assertAlmostEqual(f["x"],-9810/math.e)
        self.assertAlmostEqual(f["v"],-9810*(1-1/math.e))

    def test_dry_friction_stick_slide_and_return(self):
        f=solve(mode="free",load=.3,friction=.5)[-1]
        self.assertEqual(f["x"],0)
        self.assertAlmostEqual(f["reaction"],-.3)
        f=solve(mode="free",speed=100,friction=.5)[-1]
        self.assertAlmostEqual(f["x"],10)
        self.assertEqual(f["v"],0)
        f=solve(mode="free",speed=125,friction=.5,load=-1)[-1]
        t=1-.125/1.5
        self.assertAlmostEqual(f["x"],1000*(.125**2/3-.25*t*t))

    def test_view_fixed_and_rigid_members(self):
        rows=[block("a",fixed=True)]
        self.assertEqual(solve(rows,axis="view")[-1]["x"],0)
        with self.assertRaises(ValueError):
            solve(rows)
        rows=[block("a"),block("b",mate=dict(mode="top",target="a"))]
        groups=[dict(id="g",name="G",members=["a","b"],rigid=True,anchor="a")]
        with self.assertRaises(ValueError):
            solve(rows,groups,driver="b",axis="offset")
        self.assertEqual(solve(rows,groups)[-1]["matrices"][1][3],20)

    def test_bad_parameters(self):
        for opts in [dict(mode="free",mass=0),dict(mode="free",stiffness=10000),
                     dict(keys=[dict(t=0)]),dict(keys=[dict(t=0),dict(t=.01)]),
                     dict(keys=[dict(t=0),dict(t=1,x=math.nan)]),dict(driver="b"),
                     dict(axis="RZ",gravity=1),dict(other="a"),dict(axis="offset"),
                     dict(mode="motor",speed=100000,keys=[dict(t=0),dict(t=2)])]:
            with self.subTest(opts=opts), self.assertRaises(ValueError):
                solve(**opts)
