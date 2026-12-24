"""Advanced assembly relationships checked against positions and actual solids."""
from pathlib import Path
import sys,unittest,math,json
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server,assembly,parts
from server import App

def box(key='a',w=80,h=45,t=10,**kw):
    return dict(id=key,model=dict(stock=dict(type='rect',w=w,h=h,t=t)),**kw)

def disc(key='b',d=8,t=10,**kw):
    return dict(id=key,model=dict(stock=dict(type='disc',w=d,t=t)),**kw)

def call(*rows,study=None):
    data=dict(model=dict(components=list(rows)))
    if study:return json.loads(server.compute('motion',dict(data,study=study)))['frames']
    return server.compute('mesh',data,True)

def flat(mesh,key,axis,sign):
    return next(p for p in mesh['planes'] if p['component']==key and sign*p['localNormal'][axis]>.99999)

def roller(mesh,key):
    return next(p for p in mesh['cylinders'] if p['component']==key and p['closed'])

def center(mesh,key):
    return next(p for p in mesh['components'] if p['id']==key)['position']

def mate(mode,**kw):
    return dict(mode=mode,target="a",**kw)

def slot():
    a=box(fixed=True)
    a['model']['operations']=[dict(kind='extrude',mode='cut',length=11,
        profile=dict(type='slot',x=0,y=0,w=40,h=12,angle=20))]
    return a

class TestAdvancedMates(unittest.TestCase):
    def tearDown(self):self.assertFalse(App.listDocuments())
    def vec(self,actual,expected):self.assertLess(math.dist(actual,expected),1e-5)
    def test_profile_center_and_roller(self):
        a=box(fixed=True,rotation=[33,45,10],position=[4,7,9])
        b=disc()
        data=call(a,b)['mesh']
        face=flat(data,'a',2,1)
        bottom=flat(data,'b',2,-1)
        b['mate']=mate('center',face=bottom['face'],targetFace=face['face'],u=9,v=3,spin=12)
        out=call(a,b)['mesh']
        self.vec(flat(out,'b',2,-1)['origin'],face['origin'])
        self.assertFalse(out['clashes'])
        b['mate']=mate('tangent',face=roller(data,'b')['face'],targetFace=face['face'],u=-8,v=2,angle=90,spin=40)
        out=call(b,a)['mesh']
        ref=App.Rotation(10,45,33)
        self.vec(roller(out,'b')['center'],ref.multVec(App.Vector(-8,2,4))+App.Vector(4,7,9))
        self.vec(roller(out,'b')['axis'],ref.multVec(App.Vector(0,1,0)))
        self.assertFalse(out['clashes'])
    def test_width(self):
        a=box(fixed=True,w=40)
        a['model']['features']=[dict(id='slot',type='pocket',x=0,y=0,w=12,h=24,r=0,through=True)]
        b=box('b',w=8,h=16,t=4)
        data=call(a,b)['mesh']
        sides=[f for f in data['planes'] if f['component']=='a' and abs(f['localNormal'][0])>.999 and abs(f['origin'][0])<7]
        b['mate']=mate('width',face=flat(data,'b',0,1)['face'],endFace=flat(data,'b',0,-1)['face'],
                     targetFace=sides[0]['face'],targetEnd=sides[1]['face'],travel=1)
        m=call(a,b)['mesh']
        self.assertFalse(m['clashes'])
        self.assertAlmostEqual(abs(center(m,'b')[0]),1)
        self.assertAlmostEqual(center(m,'b')[2],-3)
        b['mate']['travel']=3
        with self.assertRaisesRegex(ValueError,"Genişlik"):call(a,b)
        b['mate'].update(travel=1,targetEnd=sides[0]['face'])
        with self.assertRaisesRegex(ValueError,"karşıt"):call(a,b)
    def test_reflected_frame(self):
        a=box(position=[14,-2,1],rotation=[0,0,30])
        b=box('b',mate=mate('symmetry',axis='X',offset=7))
        m=call(a,b)['mesh']
        self.vec(center(m,'b'),[0,-2,1])
        self.vec(m['components'][1]['rotation'],[0,0,-30])
    def test_motion_along_path(self):
        a=box(fixed=True,position=[20,40,30],rotation=[0,0,90])
        b=disc(mate=mate('path',path=[[0,0,0],[10,0,0],[10,0,20]],travel=15,flip=True))
        m=call(a,b)['mesh']
        self.vec(center(m,'b'),[20,50,35])
        frames=call(a,b,study=dict(mode='key',axis='travel',driver='b',keys=[dict(t=0),dict(t=1,x=15)]))
        self.vec(frames[-1]['origin'],[20,50,50])
        for value in (31,-1):
            b['mate']['travel']=value
            with self.assertRaisesRegex(ValueError,"Yol mesafesi"):call(a,b)
    def test_real_slot_pin(self):
        a,b=slot(),disc()
        data=call(a,b)['mesh']
        ends=[p for p in data['cylinders'] if p['component']=='a' and p['half']]
        b['mate']=mate('slot',targetFace=ends[0]['face'],targetEnd=ends[1]['face'],face=roller(data,'b')['face'],travel=14)
        m=call(a,b)['mesh']
        self.assertFalse(m['clashes'])
        self.vec(roller(m,'b')['center'],[0,0,-5])
        b['mate']['travel']=28
        m=call(a,b)['mesh']
        self.vec(roller(m,'b')['center'],ends[1]['center'])
        with self.assertRaisesRegex(ValueError,"Yuva mesafesi"):
            call(a,dict(b,mate=dict(b['mate'],travel=28.2)))
        with self.assertRaisesRegex(ValueError,"sığmıyor"):
            call(a,disc(d=14,mate=b['mate']))
    def test_cam_and_guide(self):
        # Off-center circular cam from an extruded circle.
        a=box()
        a['model']=dict(base=dict(kind='extrude',length=10,profile=dict(type='circle',x=5,y=0,r=15)))
        b=disc(d=10)
        m=call(a,b)['mesh']
        b['mate']=mate('cam',face=roller(m,'b')['face'],targetFace=roller(m,'a')['face'],axis='Y',rail=0)
        self.vec(roller(call(a,b)['mesh'],'b')['center'],[0,math.sqrt(375),-5])
        a['rotation']=[0,0,90]
        m=call(a,b)['mesh'];self.assertFalse(m['clashes'])
        self.vec(roller(m,'b')['center'],[0,25,-5])
        b['mate']['rail']=35
        with self.assertRaisesRegex(ValueError,"erişimi"):call(a,b)
    def test_cardan_continuous_belt(self):
        a=disc('a',rotation=[0,0,765])
        b=disc(mate=mate('cardan',bend=60,reference=0,position=[12,0,0],rotation=[60,0,0]))
        c=disc('c',mate=dict(mode='belt',target='b',driverDiameter=10,diameter=20,reference=0,position=[30,0,0],rotation=[0,0,0]))
        m=call(a,b,c)['mesh']
        v=720+math.degrees(math.atan(.5))
        self.assertAlmostEqual(m['components'][1]['drive'],v)
        self.assertAlmostEqual(m['components'][2]['drive'],v/2)
        for angle in [-900,-540,-180,180,540,900]:
            self.assertAlmostEqual(assembly._cardan(angle,60),angle)
        with self.assertRaisesRegex(ValueError,"Mafsal"):call(a,dict(b,mate=dict(b['mate'],bend=90)))
    def test_reference_repair(self):
        a=box(fixed=True)
        b=disc()
        data=call(a,b)['mesh']
        plane=flat(data,'a',2,1)
        anchor=dict(type='plane',axis=plane['localNormal'],center=plane['localCenter'])
        b['mate']=mate('tangent',face=roller(data,'b')['face'],targetFace=999,anchors=dict(targetFace=anchor))
        out=call(a,b)
        self.assertEqual(out['model']['components'][1]['mate']['targetFace'],plane['face'])
        with self.assertRaisesRegex(ValueError,"Bağlantı yüzleri"):
            call(a,dict(b,mate=mate('symmetry',axis='Z',face=1,anchors=dict(face=anchor))))
        anchor['center'][2]+=1
        with self.assertRaisesRegex(ValueError,"Referans yüz"):call(a,b)
    def test_world_selection_chamfer_and_fillet(self):
        for kind in ['fillet','chamfer']:
            a=box()
            b=box('b',rotation=[20,30,60],position=[100,10,5])
            data=call(a,b)['mesh']
            self.assertEqual(len(data['edges']),len(data['edgeRefs']))
            for item in [a,b]:
                _,number,key=next(row for row in data['edgeRefs'] if row[0]==item['id'])
                item['model']['finishing']=[dict(type=kind,value=1,edges=[number],keys=[key])]
            result=call(a,b)['mesh']
            self.assertLess(result['volume'],data['volume'])
            self.assertEqual(len(result['edges']),len(result['edgeRefs']))
