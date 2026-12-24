"""Exact flat patterns, sheet conversion and equivalent fold states."""
import sys
import json
import math
from pathlib import Path
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server
from server import App
import sheet


def section(shape='Z',**kw):
    return dict(dict(type=shape,w=100,h=40,h2=47,length=150,t=2,r=3,k=.4,angle=60,angle2=110),**kw)


def cut(s,panel,x,y,profile=None,sign=1,**kwargs):
    center,u=sheet._frame(s,sheet.layout(s),dict(panel=panel,x=x,y=y))
    v=App.Vector(0,sign,0)
    normal=u.cross(v)
    plane=dict(id=1,origin=list(center+normal*(s['t']/2)),u=list(u),v=list(v),normal=list(normal))
    return dict(dict(kind='extrude',mode='cut',length=s['t']+.1,plane=plane,
                     profile=profile or dict(type='circle',x=0,y=0,r=3)),**kwargs)


def query(m,**kwargs):
    return json.loads(server.compute('sheet-flat',dict(model=m,**kwargs)))


class Development(unittest.TestCase):
    def tearDown(self):
        self.assertFalse(App.listDocuments())

    def test_oblique_slots_and_native_holes(self):
        s=section(holes=[dict(kind='circle',panel='web',x=60,y=90,d=10)])
        a=cut(s,'left',14,50,dict(type='slot',x=0,y=0,w=14,h=4,angle=-32))
        b=cut(s,'right',11,75,sign=-1)
        result=query(dict(sheet=s,operations=[a,b]))
        self.assertEqual(result['loops'],4)
        self.assertEqual(result['counts'],dict(web=1,left=1,right=1))
        arcs=[row for row in result['paths'] if row[0]=='arc']
        circles=[row for row in result['paths'] if row[0]=='circle']
        self.assertEqual(len(arcs),2)
        self.assertEqual(len(circles),2)
        self.assertAlmostEqual(sum(p[1] for p in arcs),28)
        self.assertAlmostEqual(sum(p[2] for p in arcs),100)
        for a in arcs:
            self.assertAlmostEqual((a[-1]-a[-2])%360,180)
        web=sheet.layout(s)['panels']['web'][0]
        right=sheet.layout(s)['panels']['right'][0]
        self.assertAlmostEqual(sum(p[1] for p in circles),web+60+right+11)
        self.assertAlmostEqual(result['area'],result['width']*150-38*math.pi-40)

    def test_merge_clip_edge_and_suppression(self):
        s=section('P',holes=[dict(kind='circle',panel='web',x=50,y=70,d=4)])
        a=cut(s,'web',50,70)
        b=cut(s,'web',0,15)
        c=cut(s,'web',20,40,node=dict(off=True))
        result=query(dict(sheet=s,operations=[a,b,c]))
        self.assertEqual(result['loops'],2)
        self.assertAlmostEqual(result['area'],15000-13.5*math.pi)
        self.assertEqual(sum(p[0]=='circle' for p in result['paths']),1)

    def test_fold_and_return(self):
        s=section()
        ops=[cut(s,'left',10,32),cut(s,'right',20,55,sign=-1),cut(s,'web',25,50)]
        flat=dict(s,open=True,open2=True)
        opened=query(dict(sheet=s,operations=ops),action='refold',revised=flat)
        self.assertEqual(opened['counts'],dict(web=1,left=1,right=1))
        for op in opened['operations']:
            self.assertAlmostEqual(abs(op['plane']['normal'][2]),1)
        refold=query(dict(sheet=flat,operations=opened['operations']),action='refold',revised=s)
        self.assertAlmostEqual(opened['area'],refold['area'])
        for a,b in zip(ops,refold['operations']):
            for key in ('origin','u','v','normal'):
                self.assertLess(math.dist(a['plane'][key],b['plane'][key]),1e-7)
        with self.assertRaises(ValueError):
            query(dict(sheet=s,operations=ops),action='refold',revised=dict(flat,t=3))

    def test_drill_two_legs(self):
        s=section('U',angle=90,angle2=90,h2=40)
        op=cut(s,'left',14,50,end='through',sign=-1)
        result=query(dict(sheet=s,operations=[op]))
        self.assertEqual(result['counts'],dict(web=0,left=1,right=1))
        with self.assertRaises(ValueError):
            query(dict(sheet=s,operations=[op]),action='refold',revised=dict(s,open=True))

    def test_declines_incomplete_or_unsupported_development(self):
        s=section()
        for op in [cut(s,'web',20,50,length=1),cut(s,'web',.5,15),
                   cut(s,'web',25,70,mode='add',length=-4),
                   cut(s,'web',25,70,dict(type='ellipse',rx=5,ry=2))]:
            with self.subTest(op=op),self.assertRaises(ValueError):
                query(dict(sheet=s,operations=[op]))

    def test_panel_cut_walls42(self):
        s=section()
        first=cut(s,'web',25,10,dict(type='slot',x=0,y=0,w=10,h=4,angle=0))
        second=cut(s,'web',37,10)
        result=query(dict(sheet=s,operations=[first,second]))
        self.assertEqual(result['loops'],3)
        self.assertAlmostEqual(result['walls42']['edge'],7,places=5)
        self.assertAlmostEqual(result['walls42']['between'],4,places=5)

    def test_panel_curves_explain_the_offending_operation42(self):
        s=section()
        first=cut(s,'web',12,8)
        ellipse=cut(s,'web',25,10,dict(type='ellipse',x=0,y=0,rx=5,ry=2,angle=0))
        with self.assertRaisesRegex(ValueError,'2. etkin işlemdeki 1. kontur'):
            query(dict(sheet=s,operations=[first,ellipse]))

    def test_four_free_corners(self):
        for kind in ('round','chamfer'):
            s=section(corner=dict(kind=kind,size=6))
            result=query(dict(sheet=s))
            self.assertEqual(len(result['paths']),8)
            self.assertEqual(result['loops'],1)
            self.assertEqual(sum(p[0]=='arc' for p in result['paths']),4 if kind=='round' else 0)
            factor=(4-math.pi) if kind=='round' else 2
            self.assertAlmostEqual(result['area'],result['width']*150-36*factor)
            with self.assertRaises(ValueError):
                query(dict(sheet=dict(s,holes=[dict(panel='left',x=1,y=1,d=1,kind='circle')])))
        for bad in [None,False,0,-2,2e3]:
            with self.assertRaises(ValueError):
                sheet.validate(section(corner=dict(kind='round',size=bad)))

    def test_oblique_relief_survives_unfold_and_refold(self):
        for kind in ('U','Z'):
            with self.subTest(kind=kind):
                s=section(kind,angle=95,angle2=99,
                          relief=dict(side='both',edge='front',margin=1,depth=4))
                flat=dict(s,open=True,open2=True)
                a=query({'sheet':s})
                self.assertAlmostEqual(a['area'],query({'sheet':flat})['area'],places=5)
                for part in (s,flat):
                    data=json.loads(server.compute('mesh',{'model':{'sheet':part}}))
                    self.assertGreater(data['mesh']['volume'],0)

    def test_bend_end_relief(self):
        r=dict(side='both',edge='both',margin=2,depth=6)
        s=section(relief=r)
        folded=query(dict(sheet=s))
        d=sheet.layout(s)
        area=150*d['width']-12*(d['left']['ba']+d['right']['ba']+8)
        self.assertAlmostEqual(folded['area'],area)
        self.assertEqual(len(folded['paths']),20)
        self.assertAlmostEqual(query(dict(sheet=dict(s,open=True,open2=True)))['area'],area)
        self.assertAlmostEqual(query(dict(sheet=dict(s,relief=dict(r,edge='front'))))['area'],
                               (area+150*d['width'])/2)
        with self.assertRaises(ValueError):
            query(dict(sheet=dict(s,holes=[dict(kind='circle',panel='web',x=1,y=3,d=1)])))
        for invalid in (dict(r,side='unsupported'),dict(r,depth=76),dict(r,margin=45),dict(r,edge=[])):
            with self.assertRaises(ValueError):
                sheet.validate(section(relief=invalid))
        with self.assertRaises(ValueError):
            sheet.validate(section('P',relief=r))

    def test_solid_conversion(self):
        stock=dict(type='rect',w=85,h=70,t=2,r=7)
        drill=dict(id='A',type='hole',x=20,y=5,d=8,through=True)
        slot=dict(id='B',type='pocket',x=-3,y=0,w=6,h=21,r=3,through=True)
        m=dict(stock=stock,features=[drill,slot])
        info=query(m,action='convert')
        self.assertAlmostEqual(info['difference'],0,places=5)
        self.assertEqual(info['sheet']['corner'],dict(kind='round',size=7))
        self.assertEqual(sorted(h['kind'] for h in info['sheet']['holes']),['circle','slotY'])
        for radius in (0,1.5):
            m=dict(stock=stock,features=[dict(slot,r=radius)])
            rebuilt=query(m,action='convert')
            self.assertEqual(rebuilt['sheet']['holes'][0]['kind'],'rect')
            self.assertAlmostEqual(rebuilt['sheet']['holes'][0]['rv'],radius)
            self.assertAlmostEqual(rebuilt['difference'],0,places=5)
        for feat in (dict(drill,through=False,depth=1),dict(slot,r=0,through=False,depth=1)):
            with self.assertRaises(ValueError):
                query(dict(stock=stock,features=[feat]),action='convert')


if __name__=='__main__':
    unittest.main()
