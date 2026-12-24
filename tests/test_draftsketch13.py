"""Roundtrip, exact solid invariance, validation and native FCStd sketches."""
import copy
import json
import math
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App, compute


def model(side=None):
    spec={"profile":{"type":"circle","x":12,"y":9,"r":3}}
    if side:
        spec["plane"]={"id":6,"origin":[0,0,-3],"normal":[0,0,-1],"u":[1,0,0],
                       "v":[0,-1,0],"stockFace":{"side":"bottom","at":[12,9]}}
        spec["profile"]["y"]=-9
    return {"stock":{"type":"rect","w":60,"h":40,"t":3,"r":0},"features":[],
            "draftSketches":[{"id":"@ddemo","name":"Bağımsız ölçü","spec":spec}]}


def mesh(m):
    return compute("mesh",{"model":m},True)


class DraftSketchTest(unittest.TestCase):
    def test_roundtrip_geometry_and_paths(self):
        m=model()
        result=mesh(m)
        self.assertEqual(result["mesh"]["volume"],7200)
        self.assertEqual(result["mesh"]["sketchPaths"],[])
        points=result["mesh"]["draftSketchPaths"]["@ddemo"][0]
        self.assertGreater(len(points),10)
        self.assertTrue(all(abs(math.hypot(x-12,y-9)-3)<1e-6 and z==0 for x,y,z in points))
        decoded=json.loads(json.dumps(result["model"]))
        self.assertEqual(mesh(decoded),result)

    def test_bottom_anchor_tracks_thickness(self):
        m=model("bottom")
        for t in (3,4):
            m["stock"]["t"]=t
            r=mesh(m)
            self.assertEqual(r["mesh"]["volume"],60*40*t)
            self.assertTrue(all(p[2]==-t for path in r["mesh"]["draftSketchPaths"]["@ddemo"] for p in path))

    def test_invalid_nested_profiles_and_duplicate_ids(self):
        m=model()
        row=m["draftSketches"][0]
        row["spec"]["innerProfiles"]=[{"type":"circle","x":100,"y":100,"r":1}]
        with self.assertRaisesRegex(ValueError,"tamamen içinde"):
            mesh(m)
        row["spec"].pop("innerProfiles")
        m["draftSketches"].append(copy.deepcopy(row))
        with self.assertRaisesRegex(ValueError,"kimliği"):
            mesh(m)

    def test_fcstd_preserves_native_sketch_and_solid(self):
        data=compute("export",{"model":model(),"fmt":"fcstd"},True)
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"Test.FCStd"
            p.write_bytes(data)
            doc=App.openDocument(str(p))
            try:
                items=[o for o in doc.Objects if o.TypeId=="Sketcher::SketchObject"]
                self.assertEqual(len(items),1)
                self.assertEqual(items[0].EksenSketchId,"@ddemo")
                self.assertEqual(items[0].GeometryCount,1)
                self.assertEqual(items[0].Label,"Bağımsız ölçü")
                self.assertEqual(len(items[0].Shape.Solids),0)
            finally:
                App.closeDocument(doc.Name)
