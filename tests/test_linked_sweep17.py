"""Exact native sweep, draft dependency, save/reopen and solid operations."""
import copy
import math
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from server import App, compute

K=math.tan(math.pi/8)
KEY="@dspine"

def path(points=None, arc=True, plane=None):
    profile=dict(type="polygon",points=points or [[0,0],[10,0],[20,10]])
    if arc:profile["bulges"]=[0,K,0]
    spec=dict(open=True,profile=profile)
    if plane:spec["plane"]=plane
    return dict(id=KEY,name="Bağlı yol",spec=spec)

def step(mode="base",radius=1):
    return dict(kind="sweep",mode=mode,profile=dict(type="circle",r=radius),pathDraft=KEY)

class LinkedSweep(unittest.TestCase):
    def mesh(self,m):
        return compute("mesh",{"model":m},True)

    def test_arc_and_live_source_regeneration(self):
        m=dict(base=step(),draftSketches=[path()])
        r=self.mesh(m)
        self.assertAlmostEqual(r["mesh"]["volume"],math.pi*(10+5*math.pi),places=6)
        self.assertIn(KEY,r["mesh"]["draftSketchPaths"])
        updated=copy.deepcopy(r["model"])
        # The cached old path remains in the feature; only its source changes.
        updated["draftSketches"][0]=path([[0,0],[20,0],[30,10]])
        rebuilt=self.mesh(updated)
        self.assertAlmostEqual(rebuilt["mesh"]["volume"],math.pi*(20+5*math.pi),places=6)
        self.assertEqual(rebuilt["model"]["base"]["pathDraft"]["spec"],rebuilt["model"]["draftSketches"][0]["spec"])
        self.assertEqual(self.mesh(rebuilt["model"])["model"],rebuilt["model"])

    def test_native_export_uses_one_shared_spine(self):
        m=dict(base=step(),draftSketches=[path()])
        data=compute("export",{"model":m,"fmt":"fcstd"})
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"Sweep.FCStd";p.write_bytes(data)
            doc=App.openDocument(str(p))
            try:
                spine=[o for o in doc.Objects if getattr(o,"EksenSketchId",None)==KEY]
                self.assertEqual(len(spine),1)
                obj=next(o for o in doc.Objects if o.TypeId=="Part::Sweep")
                self.assertEqual(obj.Spine[0].Name,spine[0].Name)
                self.assertAlmostEqual(obj.Shape.Volume,math.pi*(10+5*math.pi),places=6)
            finally:App.closeDocument(doc.Name)

    def test_fuse_cut_along_vertical_fixed_plane(self):
        plane=dict(id=0,origin=[0,0,0],normal=[0,1,0],u=[0,0,1],v=[1,0,0])
        for mode, z, volume in [("add",10,9600+10*math.pi),("cut",-10,9600-4*math.pi)]:
            m=dict(stock=dict(type="rect",w=60,h=40,t=4,r=0),
                   operations=[step(mode)],draftSketches=[path([[0,0],[z,0]],False,plane)])
            with self.subTest(mode=mode):
                self.assertAlmostEqual(self.mesh(m)["mesh"]["volume"],volume,places=6)

    def test_missing_or_closed_source_is_rejected(self):
        m=dict(base=step(),draftSketches=[path()])
        r=self.mesh(m)["model"]
        r.pop("draftSketches")
        with self.assertRaisesRegex(ValueError,"bağlı olduğu açık eskiz"):
            self.mesh(r)
        m["draftSketches"][0]["spec"]=dict(profile=dict(type="circle",r=4,x=0,y=0))
        with self.assertRaisesRegex(ValueError,"bağlı olduğu açık eskiz"):
            self.mesh(m)
