"""End-to-end native slicing including curved bores, islands and output framing."""
import unittest
from unittest.mock import patch
import sys
import io
from pathlib import Path
import struct
import zipfile
import re

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from test_slicer46 import box
import slicer46 as s


@unittest.skipUnless(s.status()['available'], 'Requires NumPy and Shapely 2')
class Native(unittest.TestCase):
    def test_no_external_process(self):
        model = box(x=118,y=118,width=20,depth=20,height=1.2)
        with patch('subprocess.Popen', side_effect=AssertionError('Unexpected executable')):
            r = s.slice_stl(model, dict(printer='cc', material='PLA', layer=.24,
                                        walls=2, infill=100, nozzle=.6))
        self.assertEqual(r['stats']['layers'],5)
        self.assertTrue(.55 < r['stats']['grams'] < .71)
        g = r['gcode']
        self.assertEqual(g.count(b';LAYER_CHANGE'),5)
        self.assertEqual(g.count(b'M729'),1)
        self.assertNotIn(b'M82',g)
        self.assertIn(b'M104 S0',g)
        self.assertIn(b'M140 S0',g)
        self.assertIn(b'M73 P100',g)
        self.assertEqual(g.count(b';TYPE:Outer wall'),5)
        self.assertNotIn(b';TYPE:Support',g)
        with zipfile.ZipFile(io.BytesIO(r['project'])) as z:
            self.assertIsNone(z.testzip())
            self.assertEqual(z.read('Metadata/plate_1.gcode'),g)

    def test_two_islands_and_no_material_across_gap(self):
        left = box(x=50,y=100,z=0,width=15,depth=12,height=.8)
        right = box(x=120,y=100,z=0,width=18,depth=12,height=.8)
        stl = bytes(80)+struct.pack('<I',24)+left[84:]+right[84:]
        code=s.slice_stl(stl,{})['gcode'].split(b';LAYER_CHANGE',1)[-1]
        x=None
        for line in code.splitlines():
            match=re.match(rb'G1 X([\d.]+) Y([\d.]+)( E)?',line)
            if not match:
                continue
            nxt=float(match[1])
            if match[3]:
                self.assertIsNotNone(x)
                self.assertFalse(min(x,nxt)<90<max(x,nxt))
            x=nxt

    def test_open_vertical_wall_and_tiny_layer_rejected(self):
        mesh=box()
        with self.assertRaises(ValueError):
            s.slice_stl(bytes(80)+struct.pack('<I',11)+mesh[84:-50],{})
        with self.assertRaises(ValueError):
            s.slice_stl(box(height=.05),{})

    def test_annular_sections_and_overhang_contact(self):
        import shapely as sh
        from toolpaths47 import skin
        from fill47 import supports
        post = sh.box(60,70,64,100)
        cap = sh.box(60,70,85,100).difference(sh.Point(76,85).buffer(3))
        layers = [post]*15+[cap]*6
        result = supports(layers,.3,.65,'normal')
        self.assertTrue(result[14][0].union(result[14][1]).is_empty)
        self.assertGreater(result[13][1].area,400)
        self.assertFalse(result[13][1].covers(sh.Point(76,85)))
        core = cap.buffer(-1.5)
        self.assertGreater(skin(core,layers,15,3,.59).area,300)

    def test_default_flange(self):
        try:
            import FreeCAD as App
            import formats5, parts, json
        except ImportError:
            self.skipTest('FreeCAD is required for the native CAD example')
        sample = Path(__file__).resolve().parents[1] / 'samples' / 'Flans.eksen'
        spec = json.loads(sample.read_text('utf8'))['model']
        doc,obj=parts.build(parts.validate(spec))
        try:
            shape = formats5.for_print(obj.Shape,dict(axis='top',center=True,scale=1))
            shape.translate(App.Vector(128,128,0))
            raw = formats5.to_mesh(shape,'stl',None)
        finally:
            App.closeDocument(doc.Name)
        from section47 import sections
        section=sections(raw,.3,256,lambda:None)
        self.assertGreaterEqual(len(section[0].interiors),5)
        r=s.slice_stl(raw,dict(nozzle=.6))
        self.assertEqual(r['stats']['layers'],40)
        self.assertIn(b';TYPE:Sparse infill',r['gcode'])


if __name__ == '__main__':
    unittest.main()
