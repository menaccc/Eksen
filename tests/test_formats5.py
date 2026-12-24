import sys,pathlib,unittest,collections,struct,json,io,zipfile,xml.etree.ElementTree as xml
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]))
import server,formats5
class ExtraFormats(unittest.TestCase):
    m=dict(stock=dict(type='rect',w=40,h=30,t=8,r=0),features=[])
    def export(self,fmt,**kw):return server.compute('export',dict(fmt=fmt,model=self.m,print=kw))
    def test_iges(self):
        for fmt in ('brep','iges'):
            r=json.loads(server.compute(fmt,self.export(fmt)))
            self.assertEqual(r['model']['exchange']['source'],fmt)
            self.assertAlmostEqual(r['mesh']['volume'],9600,places=3)
    def test_stl_print(self):
        for axis,(w,h,t) in zip(['top','bottom','front','back','left','right'],[(40,30,8)]*2+[(40,8,30)]*2+[(8,30,40)]*2):
            blob=self.export('stl',axis=axis,scale=2,center=True)
            r=json.loads(server.compute('stl',blob))
            self.assertAlmostEqual(r['mesh']['volume'],9600*8,places=3)
            for actual,expected in zip(r['mesh']['bounds'],[[-w,-h,0],[w,h,t*2]]):
                for x,y in zip(actual,expected):self.assertAlmostEqual(x,y,places=5)
    def test_3mf(self):
        b=self.export('3mf',axis='front',scale=2,center=True)
        with zipfile.ZipFile(io.BytesIO(b)) as z:
            self.assertIsNone(z.testzip())
            self.assertIn('[Content_Types].xml',z.namelist())
            doc=xml.fromstring(z.read('3D/3dmodel.model'))
            self.assertEqual(doc.get('unit'),'millimeter')
            self.assertEqual(len(doc.findall('.//{*}vertex')),8)
            edges=collections.Counter()
            for face in doc.findall('.//{*}triangle'):
                a,b,c=[int(face.attrib['v'+str(i)]) for i in [1,2,3]]
                edges.update([(a,b),(b,c),(c,a)])
            self.assertEqual(len(edges),36)
            for (a,b),count in edges.items():self.assertEqual(edges[(b,a)],count)
    def test_bad_files(self):
        for fmt in ('iges','stl','brep'):
            with self.assertRaises(ValueError):server.compute(fmt,b'something')
        for a in ('Z','Top',1):
            with self.assertRaises(ValueError):self.export('stl',axis=a)
    def test_obj(self):
        b=self.export('obj')
        self.assertEqual(b.count(b'\nf '),12)
        self.assertEqual(b.count(b'\nv '),8)
