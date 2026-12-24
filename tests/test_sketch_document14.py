"""Empty and sketch-only projects do not create hidden phantom solids."""
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
import zipfile

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from server import App, compute

ROOT=Path(__file__).resolve().parents[1]


class SketchDocumentTest(unittest.TestCase):
    def get(self, data):
        return compute("mesh",{"model":data},True)

    def model(self):
        return json.loads((ROOT/"samples/Bos_Eskiz_Belgesi.eksen").read_text())["model"]

    def test_empty_and_existing_paths(self):
        r=self.get({"sketchOnly":True})
        m=r["mesh"]
        self.assertEqual((m["volume"],m["faces"],m["vertices"],m["camModel"]),(0,[],[],None))
        self.assertEqual(m["draftSketchPaths"],{})
        r=self.get(self.model())
        self.assertEqual(len(r["mesh"]["draftSketchPaths"]),2)
        self.assertEqual(self.get(json.loads(json.dumps(r["model"]))),r)

    def test_native_export_has_only_sketches(self):
        b=compute("export",{"model":self.model(),"fmt":"fcstd"})
        with zipfile.ZipFile(io.BytesIO(b)) as z:
            self.assertIn("Document.xml",z.namelist())
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"Draft.FCStd"
            p.write_bytes(b)
            doc=App.openDocument(str(p))
            try:
                self.assertEqual([o.TypeId for o in doc.Objects],["Sketcher::SketchObject"]*2)
                self.assertTrue(all(len(o.Shape.Solids)==0 for o in doc.Objects))
            finally:
                App.closeDocument(doc.Name)

    def test_solid_paths_and_mixed_model_reject(self):
        m=self.model()
        for fn,kwargs in (("export",{"fmt":"step"}),("inspect",{}),("cam",{})):
            with self.subTest(fn=fn),self.assertRaisesRegex(ValueError,"önce eskizden bir katı"):
                compute(fn,{"model":m,**kwargs})
        with self.assertRaisesRegex(ValueError,"gövde içeremez"):
            self.get(dict(m,stock={"type":"rect","w":60,"h":40,"t":3}))
        with self.assertRaisesRegex(ValueError,"tek bir parça"):
            self.get({"components":[{"id":"a","model":m}]})

    def test_promote_preserves_other_sketch_and_has_exact_volume(self):
        m=self.model()
        m["base"]=dict(m["draftSketches"].pop(0)["spec"],kind="extrude",length=-4,mode="base")
        del m["sketchOnly"]
        r=self.get(m)
        self.assertAlmostEqual(r["mesh"]["volume"],9600)
        self.assertEqual(set(r["mesh"]["draftSketchPaths"]),{"@ddelik"})
