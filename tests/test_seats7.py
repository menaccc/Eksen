import math,unittest,json,sys,io,zipfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server,cam,parts,counterforms
def hole(x,d=6,h=12):
    plane=dict(id=2,origin=[0,0,0],u=[1,0,0],v=[0,1,0],normal=[0,0,1])
    return dict(kind='extrude',mode='cut',length=h,plane=plane,profile=dict(type='circle',x=x,y=0,r=d/2),end='through' if h>=12 else 'blind')
def sink(x):
    return dict(kind='revolve',mode='cut',axis='y',length=1,angle=360,plane=dict(id=0,origin=[x,0,0],u=[1,0,0],v=[0,0,-1],normal=[0,1,0]),profile=dict(type='polygon',points=[[0,0],[6,0],[3,3],[0,3]]))
plate=dict(stock=dict(type='rect',w=90,h=60,t=12,r=4))
model=dict(plate,operations=[hole(-20),hole(-20,10,6),hole(-20,14,3),hole(20),sink(20),hole(0)])
def compute(op,**kw):return json.loads(server.compute(op,dict(model=model,**kw)))
def setup(op,diam,**options):
    return dict(dict(op=op,tool=diam,feed=400,rpm=5000,safe=5,plunge=100,stepdown=2,target='all',stepover=40,allowance=0),**options)
sinkrow=setup('sink',14,angle=90,nose=2)
seatrow=setup('seat',6)
rows=[setup('drill',6,target='matched'),seatrow,sinkrow]
class Counterforms(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.geometry=compute('mesh')['mesh']['camModel']
    def tearDown(self):self.assertFalse(server.App.listDocuments())
    def test_coaxial_disc_boundary(self):
        p=server.samples()[6]
        geometry=json.loads(server.compute('mesh',p))['mesh']['camModel']
        self.assertEqual(geometry,p['jobs']['geometry'])
        self.assertEqual(len(json.loads(server.compute('jobs',dict(p,action='check')))['rows']),5)
        disc=dict(stock=dict(type='disc',w=68,t=12),operations=[hole(0),hole(0,10,4)])
        f=json.loads(server.compute('mesh',dict(model=disc)))['mesh']['camModel']['features'][0]
        self.assertEqual(f['steps'],[dict(d=10,depth=4)])
    def test_pilot_and_conic(self):
        h=self.geometry['features']
        self.assertEqual([x['d'] for x in h],[6]*3)
        self.assertEqual(h[-1]['sink'],dict(d=12,depth=3,angle=90))
        p=compute('cam',cam=sinkrow)
        self.assertEqual([v for v in p['moves'] if v[-1]=='plunge'],[[20,0,-2,'plunge'],[20,0,-4,'plunge'],[20,0,-5,'plunge']])
        self.assertIn('TIP DIA 2',p['gcode'])
        self.assertEqual(server.compute('export',dict(model=model,fmt='path',cam=sinkrow))[:2],b'PK')
    def test_seats(self):
        p=compute('cam',cam=seatrow)
        self.assertEqual(p['passes'],5)
        for x,y,z,kind in p['moves'][1:]:
            if z<0:self.assertLessEqual(math.hypot(x+20,y)+3, (7 if z>=-3 else 5)+1e-6)
        self.assertEqual(min(v[2] for v in p['moves']),-6)
        self.assertIn([-16,0,-3,'cut'],p['moves'])
        self.assertIn([-18,0,-6,'cut'],p['moves'])
    def test_job_order_and_stale(self):
        j=dict(geometry=self.geometry,rows=rows)
        content=server.compute('jobs',dict(model=model,jobs=j,action='zip'))
        with zipfile.ZipFile(io.BytesIO(content)) as z:
            self.assertIn('03_KONIK_TASLAK.nc',z.namelist())
            self.assertIn('02_KADEME_TASLAK.nc',z.namelist())
        for invalid in ([sinkrow],[seatrow,rows[0]],[dict(rows[0],target='@face0'),sinkrow]):
            with self.assertRaisesRegex(ValueError,'ana deliği'):compute('jobs',jobs=dict(j,rows=invalid),action='check')
        different=json.loads(json.dumps(self.geometry))
        different['features'][0]['steps'][1]['depth']+=1
        with self.assertRaisesRegex(ValueError,'değişmiş'):compute('jobs',jobs=dict(j,geometry=different),action='check')
    def test_guards(self):
        for c in [dict(sinkrow,nose=6),dict(sinkrow,angle=120),dict(sinkrow,tool=10),dict(seatrow,tool=10),dict(sinkrow,target='@face1')]:
            with self.assertRaises(ValueError):cam.generate(self.geometry,c)
        m=dict(plate,operations=[hole(0,h=5),sink(0)])
        with self.assertRaisesRegex(ValueError,'tabanını'):server.compute('cam',dict(model=m,cam=dict(sinkrow,nose=0)))
if __name__=='__main__':unittest.main()
