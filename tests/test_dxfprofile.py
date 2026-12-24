"""DXF import through local FreeCAD validation and temporary native documents."""
import math
import sys
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App
import dxfprofile
import parts


def dxf(*entities, unit=4):
    seq = [0, 'SECTION', 2, 'HEADER', 9, '$INSUNITS', 70, unit, 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES']
    for row in entities:
        seq.extend([0,*row])
    return '\r\n'.join(map(str, [*seq,0,'ENDSEC',0,'EOF'])) + '\r\n'


def circle(x,y,r):
    return ['CIRCLE',10,x,20,y,40,r]


def line(a,b):
    return ['LINE',10,a[0],20,a[1],11,b[0],21,b[1]]


rect = ['LWPOLYLINE',90,4,70,1,10,0,20,0,10,60,20,0,10,60,20,40,10,0,20,40]
a,b,c,d = (0,0),(60,0),(60,40),(0,40)


class TestDXF(unittest.TestCase):
    def setUp(self):
        before = list(App.listDocuments())
        self.addCleanup(lambda: self.assertEqual(list(App.listDocuments()), before))

    def test_native_holes(self):
        for outer in ([rect], [line(a,b),line(d,c),line(c,b),line(a,d)]):
            data = dxfprofile.read(dict(source=dxf(circle(20,20,5), *outer, circle(40,20,3))))
            doc,obj = parts.build(data['model'])
            try:
                self.assertAlmostEqual(obj.Shape.Volume, 10 * (2400-34*math.pi), 4)
                self.assertAlmostEqual(obj.Shape.BoundBox.XMin,-30)
                self.assertEqual(doc.Sketch.GeometryCount,6)
            finally:
                App.closeDocument(doc.Name)

    def test_origin_and_units(self):
        data = dxfprofile.read(dict(source=dxf(circle(1,2,3),unit=1),center=False))
        self.assertAlmostEqual(data['model']['base']['profile']['r'],76.2)
        self.assertAlmostEqual(data['model']['base']['profile']['y'],50.8)
        self.assertTrue(dxfprofile.read(dict(source=dxf(rect,unit=0)))['assumed'])

    def test_reject_bad_contours(self):
        for entities in [[rect,circle(31,21,8),circle(31,21,2)], [rect,circle(60,0,4)],
                         [circle(0,0,2),circle(5,0,2)],[rect,circle(5,5,5)],
                         [line(a,b),line(b,c)], [line(a,b)]*2,
                         [rect+[42,.2]], [rect+[38,2]], [rect+[230,-1]],
                         [['ARC',10,0,20,0,40,1]], [circle(float('nan'),0,1)]]:
            with self.subTest(entities=entities), self.assertRaises(ValueError):
                dxfprofile.read(dict(source=dxf(*entities)))

    def test_reject_broken_file(self):
        for text in ['x'*(1+1024**2),'AutoCAD Binary DXF','0\nEOF','0\nSECTION\n']:
            with self.assertRaises(ValueError):
                dxfprofile.read(dict(source=text))


if __name__ == '__main__':
    unittest.main()
