import unittest,sys,json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server,cam,jobs
part=server.parts.validate(dict(stock=dict(type='rect',w=80,h=60,t=10),features=[dict(id='h1',type='hole',x=15,y=-10,d=12,depth=6,through=False)]))
def row(op,**kwargs):
    return dict(dict(op=op,target='all',stepover=50,stepdown=1,feed=500,safe=6,allowance=0,skin=2,tool=6,rpm=5500,plunge=100),**kwargs)
class TestMill6(unittest.TestCase):
    def test_facing(self):
        r=cam.generate(part,row('face',skin=2.5,tool=10))
        self.assertEqual(r['passes'],3)
        self.assertEqual({m[2] for m in r['moves'] if m[3]=='cut'},{1.5,.5,0})
        self.assertTrue(all(abs(m[0])>45 for m in r['moves'] if m[3]=='plunge'))
        self.assertIn('START STOCK TOP Z+2.5',r['gcode'])
        self.assertEqual(min(m[2] for m in r['moves']),0)
        for kw in [dict(safe=2),dict(skin=0),dict(tool=.01,stepover=1),dict(allowance=1),dict(target='h1')]:
            with self.assertRaises(ValueError):cam.generate(part,row('face',**kw))
    def test_spot(self):
        p=cam.generate(part,row('spot',tool=3,skin=.4))
        self.assertIn([15,-10,-.4,'plunge'],p['moves'])
        self.assertEqual(len([m for m in p['moves'] if m[-1]=='plunge']),1)
        for kw in [dict(skin=7),dict(tool=14)]:
            with self.assertRaises(ValueError):cam.generate(part,row('spot',**kw))
    def test_millbore(self):
        p=cam.generate(part,row('millbore'))
        pts=[(x,y,z) for x,y,z,k in p['moves'] if k=='cut']
        self.assertAlmostEqual(max(x for x,y,z in pts),18)
        self.assertEqual(min(z for x,y,z in pts),-6)
        self.assertTrue(all((x-15)**2+(y+10)**2<=9.00001 for x,y,z in pts))
        with self.assertRaises(ValueError):cam.generate(part,row('millbore',tool=12))
    def test_native_path_and_queue(self):
        rows=[row(op) for op in ('face','spot','millbore','profile')]
        j=dict(geometry=part,rows=rows)
        self.assertEqual(len(jobs.run(part,dict(action='check',jobs=j))['rows']),4)
        self.assertEqual(jobs.run(part,dict(action='zip',jobs=j))[:2],b'PK')
        for r in rows:self.assertEqual(server.compute('export',dict(fmt='path',model=part,cam=r))[:2],b'PK')
        rows.reverse()
        with self.assertRaises(ValueError):jobs.run(part,dict(action='check',jobs=j))
if __name__=='__main__':unittest.main()
