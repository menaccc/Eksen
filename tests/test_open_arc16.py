"""Open circular curves remain exact in native sketch, DXF and thin solids."""
import io
import math
from pathlib import Path
import sys
import tempfile
import unittest
import zipfile

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from server import App, compute

K=math.tan(math.pi/8)
def arc(points=None, bulges=None):
    return dict(open=True,profile=dict(type="polygon",points=points or [[10,0],[0,10]],
                                      bulges=bulges or [K,0]))

def draft(spec=None):
    return dict(sketchOnly=True,draftSketches=[dict(id="@darctest",name="Açık yay",spec=spec or arc())])

class OpenArc(unittest.TestCase):
    def test_exact_native_and_dxf_bulge(self):
        m=draft()
        data=compute("mesh",{"model":m},True)
        path=data["mesh"]["draftSketchPaths"]["@darctest"]
        self.assertEqual(len(path),1)
        self.assertTrue(all(abs(math.hypot(x,y)-10)<1.e-6 and z==0.0 for x,y,z in path[0]))
        raw=compute("export",{"model":m,"fmt":"fcstd"})
        self.assertTrue(zipfile.is_zipfile(io.BytesIO(raw)))
        with tempfile.TemporaryDirectory() as d:
            f=Path(d)/"Arc.FCStd";f.write_bytes(raw)
            doc=App.openDocument(str(f))
            try:
                shape=doc.Objects[0].Shape
                self.assertEqual(len(shape.Edges),1)
                self.assertAlmostEqual(shape.Edges[0].Length,5*math.pi)
                self.assertFalse(shape.Wires[0].isClosed())
            finally:
                App.closeDocument(doc.Name)
        dx=compute("export",{"model":m,"fmt":"draft-dxf","sketch":"@darctest"}).decode().splitlines()
        pairs=list(zip(dx[::2],dx[1::2]))
        wire=pairs[pairs.index(("0","LWPOLYLINE")):]
        self.assertIn(("70","0"),wire)
        self.assertAlmostEqual(float(next(v for k,v in wire if k=="42")),K,places=10)

    def test_thin_extrusion_exact_length_and_caps(self):
        for s,length in [(arc(),5*math.pi),
                         (arc([[0,0],[10,0],[20,10]],[0,K,0]),10+5*math.pi)]:
            d=compute("mesh",{"model":{"base":dict(s,kind="extrude",mode="base",length=-5,thin=2)}},True)
            self.assertAlmostEqual(d["mesh"]["volume"],(2*length+math.pi)*5,places=5)

    def test_reject_curve_crossing_not_visible_in_chords(self):
        for points, bulges in [
            ([[0,0],[10,0],[10,-4],[0,-4]],[1,0,0,0]),
            ([[0,0],[10,0],[0,-4]],[1,0,0]),
            ([[0,0],[10,0]],[1,1]),
        ]:
            with self.subTest(points=points),self.assertRaises(ValueError):
                compute("mesh",{"model":draft(arc(points,bulges))},True)
