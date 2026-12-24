"""Real headless STEP round trips and ES03 wire format checks."""
import json
import math
from pathlib import Path
import re
import struct
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App
import Part
import stepio


class TestSTEP(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name)/"Montaj.step"
        self.docs = set(App.listDocuments())

    def tearDown(self):
        for name in set(App.listDocuments())-self.docs:
            App.closeDocument(name)

    def unpack(self, scene):
        packed = stepio.pack(scene)
        self.assertIsInstance(packed, bytes)
        self.assertEqual(packed[:4], b"ES03")
        n = struct.unpack_from("<I", packed, 4)[0]
        self.assertEqual(n % 4, 0)
        self.assertIn(packed[7+n], (32, 125))
        meta = json.loads(packed[8:8+n])
        coords = list(struct.iter_unpack("<fff", packed[8+n:]))
        self.assertEqual(len(coords), meta["triangles"] * 3)
        start = 0
        for i, row in enumerate(meta["parts"]):
            self.assertEqual(row["id"], i)
            self.assertEqual(row["start"], start)
            self.assertGreater(row["count"], 0)
            self.assertEqual(row["count"] % 3, 0)
            lo, hi = row["bounds"]
            vertices = coords[start:start+row["count"]]
            for k in range(3):
                axis = [v[k] for v in vertices]
                self.assertTrue(all(math.isfinite(v) for v in axis))
                self.assertGreaterEqual(min(axis), lo[k]-1e-4)
                self.assertLessEqual(max(axis), hi[k]+1e-4)
            start += row["count"]
        self.assertEqual(start, len(coords))
        self.assertEqual(len(meta["parts"]), len(scene.parts))
        return meta

    def test_solid_detached_from_file(self):
        path = self.path.with_suffix(".stp")
        Part.makeBox(10, 8, 6, App.Vector(12, -3, 1)).exportStep(str(path))
        scene = stepio.load(str(path))
        path.unlink()
        self.assertEqual(set(App.listDocuments()), self.docs)
        self.assertEqual(len(scene.parts), 1)
        self.assertAlmostEqual(scene.shape.Volume, 480)
        self.assertEqual(scene.parts[0].shape.ShapeType, "Solid")
        meta = self.unpack(scene)
        self.assertEqual(meta["triangles"], 12)
        self.assertEqual(meta["bounds"], [[12, -3, 1], [22, 5, 7]])
        self.assertAlmostEqual(meta["parts"][0]["volume"], 480)
        self.assertEqual(meta["parts"][0]["name"], "Montaj")

    def test_nested_transforms_names_and_groups(self):
        import Import
        doc = App.newDocument("Nested")
        root = doc.addObject("App::Part", "Root")
        root.Label = "Yatak grubu"
        sub = doc.addObject("App::Part", "Sub")
        root.addObject(sub)
        sub.Label = "Kapak"
        sub.Placement = App.Placement(App.Vector(20, 15, -3), App.Rotation(App.Vector(1, 0, 0), 90))
        expected = {}
        for i, (owner, title) in enumerate(((sub, "Somun"), (sub, "Pul; M8"), (root, "Mil"))):
            obj = doc.addObject("Part::Feature", "Piece")
            owner.addObject(obj)
            obj.Label = title
            obj.Shape = Part.makeBox(1+i, 2, 4)
            obj.Placement = App.Placement(App.Vector(i*10, 2, 3),
                                          App.Rotation(App.Vector(0, 0, 1), i*45))
            expected[title] = obj.getGlobalPlacement().multVec(App.Vector((1+i)/2, 1, 2))
        doc.recompute()
        Import.export([root], str(self.path))
        App.closeDocument(doc.Name)
        scene = stepio.load(self.path)
        self.assertEqual(set(App.listDocuments()), self.docs)
        self.assertEqual(len(scene.shape.Solids), 3)
        self.assertEqual({item.name for item in scene.parts}, set(expected))
        for item in scene.parts:
            self.assertIn("Yatak grubu", item.group)
            if item.name != "Mil":
                self.assertIn("Kapak", item.group)
            self.assertLess((item.shape.CenterOfMass-expected[item.name]).Length, 1e-6)
        self.unpack(scene)

    def test_free_surface_and_solids(self):
        model = Part.Compound([Part.makePlane(8, 5, App.Vector(0, 0, -5)),
                               Part.makeBox(11, 3, 3, App.Vector(3, 4, 5)),
                               Part.makeSphere(2, App.Vector(-20, 0, 0))])
        model.exportStep(str(self.path))
        scene = stepio.load(self.path)
        self.assertEqual(len(scene.parts), 3)
        meta = self.unpack(scene)
        self.assertEqual(meta["bounds"], [[-22, -2, -5], [14, 7, 8]])
        volumes = sorted(row["volume"] for row in meta["parts"])
        self.assertEqual(volumes[0], 0)
        self.assertAlmostEqual(volumes[1], 32*math.pi/3)
        self.assertAlmostEqual(volumes[2], 99)

    def test_body_label_and_native_style(self):
        Part.makeBox(1, 2, 3).exportStep(str(self.path))
        data = self.path.read_bytes()
        data = data.replace(b"MANIFOLD_SOLID_BREP('',", b"MANIFOLD_SOLID_BREP('Ba\\X2\\011F\\X0\\',")
        body = re.search(rb"#(\d+)\s*=\s*MANIFOLD_SOLID_BREP", data)[1]
        style = b"""
#4001=COLOUR_RGB('',1.,0.25,0.);
#4002=FILL_AREA_STYLE_COLOUR('',#4001);
#4003=FILL_AREA_STYLE('',(#4002));
#4004=SURFACE_STYLE_FILL_AREA(#4003);
#4005=SURFACE_SIDE_STYLE('',(#4004));
#4006=SURFACE_STYLE_USAGE(.BOTH.,#4005);
#4007=PRESENTATION_STYLE_ASSIGNMENT((#4006));
#4008=STYLED_ITEM('',(#4007),#%s);
""" % body
        end = data.rfind(b"ENDSEC;")
        self.path.write_bytes(data[:end]+style+data[end:])
        scene = stepio.load(self.path)
        self.assertEqual(scene.parts[0].name, "Bağ")
        self.assertEqual(scene.parts[0].color, [255, 64, 0])
        self.assertEqual(self.unpack(scene)["parts"][0]["color"], [255, 64, 0])

    def test_invalid_headers_and_external_references(self):
        Part.makeBox(1, 1, 1).exportStep(str(self.path))
        valid = self.path.read_bytes()
        invalid = [b"", b"not a STEP file", valid[:500]]
        for tag in (b"#754=DOCUMENT_FILE('x','other.step','',$,$);",
                    b"#765=external_source('file');",
                    b"REFERENCE;#22=<other.stp#part>;ENDSEC;"):
            invalid.append(valid.replace(b"DATA;", tag+b"\nDATA;"))
        with patch.object(Part, "read") as reader:
            for content in invalid:
                self.path.write_bytes(content)
                with self.assertRaises(ValueError):
                    stepio.load(self.path)
            reader.assert_not_called()

    def test_limit_and_optional_mesher(self):
        Part.makeBox(1, 1, 1).exportStep(str(self.path))
        scene = stepio.load(self.path)
        with patch.object(stepio, "MAX_TRIANGLES", 10), self.assertRaises(ValueError):
            stepio.pack(scene)
        with patch.dict(sys.modules, {"MeshPart": None}):
            self.assertEqual(self.unpack(scene)["triangles"], 12)


if __name__ == "__main__":
    unittest.main()
