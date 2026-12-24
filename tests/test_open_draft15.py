"""Unthickened open profiles, thin-wall promotion and exact DXF wire export."""
import json
import math
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from server import App, compute

XY=dict(id=0,origin=[100,200,4],normal=[0,0,1],u=[1,0,0],v=[0,1,0])

def blank(points, plane=None):
    spec=dict(profile=dict(type="polygon",points=points),open=True)
    if plane:
        spec["plane"]=plane
    return dict(sketchOnly=True,draftSketches=[dict(id="@dopen",name="Açık yol",spec=spec)])

class OpenDraftTest(unittest.TestCase):
    def mesh(self,m):
        return compute("mesh",{"model":m},True)

    def test_real_wire_preserves_endpoints_and_no_thickness(self):
        for points in ([[0,0],[12,0]],[[0,0],[12,0],[12,7]]):
            r=self.mesh(blank(points,XY))
            self.assertEqual(r["mesh"]["volume"],0)
            self.assertEqual(len(r["mesh"]["draftSketchPaths"]["@dopen"]),len(points)-1)
            spec=r["model"]["draftSketches"][0]["spec"]
            self.assertNotIn("thin",spec)
            expected=[[p[0]+100,p[1]+200,4] for p in points]
            self.assertEqual([p[0] for p in r["mesh"]["draftSketchPaths"]["@dopen"]]+[r["mesh"]["draftSketchPaths"]["@dopen"][-1][-1]],expected)
            self.assertEqual(self.mesh(json.loads(json.dumps(r["model"]))),r)

    def test_thin_wall_from_one_or_two_segments(self):
        for points,length in (([[0,0],[12,0]],12),([[0,0],[12,0],[12,7]],19)):
            s=blank(points)["draftSketches"][0]["spec"]
            r=self.mesh({"base":dict(s,kind="extrude",mode="base",length=-5,thin=2)})
            self.assertAlmostEqual(r["mesh"]["volume"],(length*2+math.pi)*5,places=5)

    def test_native_open_and_local_dxf(self):
        m=blank([[0,0],[12,0],[12,7]],XY)
        a=compute("export",{"model":m,"fmt":"fcstd"})
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"O.FCStd";p.write_bytes(a)
            doc=App.openDocument(str(p))
            try:
                s=doc.Objects[0]
                self.assertEqual(s.TypeId,"Sketcher::SketchObject")
                self.assertEqual(s.GeometryCount,2)
                self.assertFalse(s.Shape.Wires[0].isClosed())
            finally:
                App.closeDocument(doc.Name)
        dxf=compute("export",{"model":m,"fmt":"draft-dxf","sketch":"@dopen"}).decode("ascii")
        parsed=dxf.splitlines()
        pairs=list(zip(parsed[::2],parsed[1::2]))
        poly=pairs[pairs.index(("0","LWPOLYLINE")):]
        self.assertIn(("90","3"),poly)
        self.assertIn(("70","0"),poly)
        self.assertEqual([x for k,x in poly if k=="10"],["0","12","12"])
        self.assertEqual([y for k,y in poly if k=="20"],["0","0","7"])

    def test_open_profile_cannot_close_or_self_intersect(self):
        for points in ([[0,0],[12,0],[0,0]],[[0,0],[12,12],[12,0],[0,12]]):
            with self.assertRaises(ValueError):
                self.mesh(blank(points))
