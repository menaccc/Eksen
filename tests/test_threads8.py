import math, unittest, json, sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server, parts, threads8
import FreeCAD as App
V=App.Vector


def call(action, model):
    return json.loads(server.compute(action,dict(model=model)))


def sample():
    return dict(stock=dict(type='disc',w=18,t=6),features=[dict(id='test',x=0,y=0,type='hole',d=8)])


def threaded(m,inside,**changes):
    w=next(v for v in call('threads8',m)['walls'] if v['inside']==inside)
    args=dict(wall=w,type='thread',pitch=1.5,value=.81,length=6)
    args.update(changes)
    return dict(m,finishing=m.get('finishing',[])+[args])


class Threads(unittest.TestCase):
    def tearDown(self):self.assertFalse(App.listDocuments())
    def test_detect(self):
        walls=call('threads8',sample())['walls']
        self.assertEqual(sorted((w['inside'], w['radius'], w['length']) for w in walls),[(False,9,6),(True,4,6)])
        m=dict(stock=dict(type='rect',w=60,h=45,t=15,r=5),features=[])
        self.assertFalse(call('threads8',m)['walls']) # corner rounds
        m['features']=[dict(type='hole',d=6,id='p',x=8,y=2,through=False,depth=8)]
        w=call('threads8',m)['walls'][0]
        self.assertEqual(w['origin'],[8,2,-8])
        self.assertEqual(w['length'],8)
    def test_right_cut_start_and_angle(self):
        m=threaded(sample(),False,angle=30,offset=1,length=4)
        doc,obj=parts.build(parts.validate(m))
        try:
            # On the upper end viewed along +Z, descending 1/4 turn
            # advances a right hand thread clockwise by 90 degrees.
            def check(z,a):
                t=math.radians(a)
                return obj.Shape.isInside(V(8.6*math.cos(t),8.6*math.sin(t),z),1e-5,False)
            self.assertFalse(check(-1.375,-60))
            self.assertTrue(check(-1.375,120))
            self.assertTrue(check(-.75,90))
            self.assertTrue(check(-5.125,120))
        finally:App.closeDocument(doc.Name)
    def test_left_inner_and_lead(self):
        m=threaded(sample(),True,hand='left',starts=2,end='min')
        doc,obj=parts.build(parts.validate(m))
        try:
            for degree in (-90,90):
                t=math.radians(degree)
                self.assertFalse(obj.Shape.isInside(V(4.3*math.cos(t),4.3*math.sin(t),-5.25),1e-5,False))
            self.assertTrue(obj.Shape.isInside(V(4.3,0,-5.25),1e-5,False))
            self.assertFalse(obj.Shape.isInside(V(4.3*math.sqrt(.5),-4.3*math.sqrt(.5),-5.625),1e-5,False))
            self.assertTrue(obj.Shape.isInside(V(4.3*math.sqrt(.5),4.3*math.sqrt(.5),-5.625),1e-5,False))
        finally:App.closeDocument(doc.Name)
    def test_add(self):
        for inside in (False, True):
            m=sample()
            data=call('mesh',threaded(m,inside,mode='add',pitch=1.5,length=4.7,starts=2,hand='left'))
            self.assertGreater(data['mesh']['volume'],call('mesh',m)['mesh']['volume'])
            self.assertEqual(len(data['mesh']['edgeKeys']),len(data['mesh']['edges']))
            self.assertIsNone(data['mesh']['camModel'])
    def test_cosmetic_and_reorder(self):
        m=sample();s=threaded(m,True,mode='cosmetic',starts=3)
        s['finishing'][0]['wall']['face']=1
        ref=call('mesh',m)['mesh']
        data=call('mesh',s)['mesh']
        self.assertEqual(len(data['threadLines']),3)
        self.assertEqual(data['volume'],ref['volume'])
        self.assertEqual(data['edges'],ref['edges'])
        s['finishing'][0]['node']=dict(off=True)
        self.assertNotIn('threadLines',call('mesh',s)['mesh'])
    def test_horizontal_bore(self):
        frame=dict(id=0,origin=[0,-3,-8],u=[1,0,0],v=[0,0,1],normal=[0,-1,0])
        m=dict(stock=dict(type='rect',w=36,h=6,t=16,r=0),operations=[dict(kind='extrude',mode='cut',plane=frame,finishCount=0,length=1,end='through',profile=dict(type='circle',x=-7,y=0,r=3))])
        thread=threaded(m,True,length=5,offset=.5,starts=4,pitch=1.25,value=.625)
        result=call('mesh',thread)
        self.assertLess(result['mesh']['volume'],call('mesh',m)['mesh']['volume'])
        self.assertEqual(result['model']['finishing'][0]['wall']['axis'],[0,1,0])
    def test_conflicts(self):
        for invalid in (dict(pitch=0),dict(hand='both'),dict(starts=7),dict(value=1.5),
                        dict(length=6,offset=.1),dict(angle=721),dict(length=6, pitch=.15,value=.08)):
            with self.assertRaises(ValueError):parts.validate(threaded(sample(),True,**invalid))
        m=threaded(sample(),True)
        m['features'][0]['x']=.5
        with self.assertRaisesRegex(ValueError,'değişti'):call('mesh',m)
    def test_export_and_new_turn(self):
        m=threaded(sample(),False,mode='cut',starts=2)
        for fmt in ['fcstd','step']:
            content=server.compute('export',dict(model=m,fmt=fmt))
            self.assertIn(content[:2],(b'PK',b'IS'))
        cut=call('mesh',m)
        again=call('mesh',cut['model'])
        self.assertAlmostEqual(cut['mesh']['volume'],again['mesh']['volume'],places=4)


if __name__=='__main__':
    unittest.main()
