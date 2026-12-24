import unittest,sys,json,math,zipfile,io
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server,cam,engraving,cad
plate=cad.validate(dict(stock=dict(type='rect',t=10,w=120,h=60,r=3)))
setup=dict(op='engrave',target='all',mx=0,my=0,mark='Eksen 08',cap=6,gap=2,turn=0,tool=.6,stepdown=.2,skin=.3,safe=4,feed=400,plunge=80,rpm=6000,allowance=0)
class Engraving(unittest.TestCase):
    def test_full_font(self):
        self.assertEqual(engraving.text('iışğüçö'), 'İIŞĞÜÇÖ')
        for c in engraving.GLYPHS:
            result=cam.generate(plate,dict(setup,mark=c))
            self.assertTrue(all(move[2]==4 for move in result['moves'] if move[3]=='rapid'))
            self.assertGreaterEqual(result['passes'],2)
            self.assertEqual(min(move[2] for move in result['moves']),-.3)
            self.assertEqual(result['moves'][-1][2],4)
    def test_bounds_rotation(self):
        p=cam.generate(plate,dict(setup,mark='-',mx=4,my=6,turn=90))
        self.assertEqual(p['moves'][1:4],[[4,4,4,'rapid'],[4,4,-.2,'plunge'],[4,8,-.2,'cut']])
        for bad in [dict(mx=43),dict(mark='A\nG0'),dict(mark='ABC$'),dict(tool=1.1),dict(skin=10),dict(gap=0),dict(mark=' '),dict(allowance=1)]:
            with self.assertRaises(ValueError):cam.generate(plate,dict(setup,**bad))
    def test_middle_intersections(self):
        for f in [dict(type='hole',d=1),dict(type='pocket',w=1,h=1,r=.5),dict(type='pocket',w=1,h=1,r=0)]:
            model=dict(plate,features=[dict(f,x=0,y=0)])
            with self.assertRaisesRegex(ValueError,'kesişiyor'):cam.generate(model,dict(setup,mark='-'))
            cam.generate(model,dict(setup,mark='-',my=1))
    def test_path_and_zip(self):
        z=server.compute('export',dict(model=plate,cam=setup,fmt='path'))
        self.assertEqual(z[:2],b'PK')
        pack=server.compute('jobs',dict(model=plate,jobs=dict(geometry=plate,rows=[dict(setup,mark='İŞ-07')]),action='zip'))
        with zipfile.ZipFile(io.BytesIO(pack)) as z:
            self.assertIn('İŞ-07',z.read('KURULUM.csv').decode('utf8'))
            self.assertIn('ENGRAVING',z.read('01_KAZIMA_TASLAK.nc').decode('ascii'))
        self.assertFalse(server.App.listDocuments())
