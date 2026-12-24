"""Reference cases in mm, N, kg and seconds. No third-party numerical packages."""
from math import pi, sqrt
import json,sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server,fea8,parts
import FreeCAD as App

L=1000
I=20*40**3/12
E=210000
A=800
rho=7850
P=100
default=dict(type='rect',start=[0,0,0],end=[L,0,0],w=20,h=40)
profile=dict(member=default)
rod=dict(member=dict(default,type='round',d=40))
def load(kind='force',x=100,value=P,**k):
    return dict(kind=kind,x=x,value=value,**k)
def solve(*loads,model=profile,**kw):
    return json.loads(server.compute('fea8',dict(model=model,study=dict(loads=list(loads),**kw))))


class BeamStudy(unittest.TestCase):
    def ratio(self,value,reference,tol=1e-6):
        self.assertAlmostEqual(value/reference,1,delta=tol)

    def test_cantilever(self):
        for n in [4,16,80]:
            r=solve(load(),n=n,fy=240)
            self.ratio(r['peak']['displacement'],P*L**3/(3*E*I))
            self.ratio(r['peak']['moment'],P*L/1000)
            self.ratio(r['peak']['stress'],P*L*20/I)
            self.ratio(r['peak']['strain'],P*L*20/I/E*1e6)
            self.ratio(r['ratio'],240/(P*L*20/I))
            self.ratio(r['reactions'][0]['force'],-P)
            self.ratio(r['reactions'][0]['moment'],-P*L/1000)

    def test_point_load_at_exact_station(self):
        a=372.5
        r=solve(load(x=a/10),load('mesh',x=39),load('mesh',x=40))
        self.assertIn(a,r['nodes'])
        self.ratio(r['rows'][-1]['displacement'],P*a*a*(3*L-a)/(6*E*I))
        jump=[s['shear'] for s in r['rows'] if abs(s['x']-a)<1e-8]
        self.assertEqual(len(jump),2)
        self.ratio(jump[0]-jump[1],P)
        self.assertIn(390,r['nodes'])

    def test_displacement_extremum_off_grid(self):
        a=400
        b=sqrt((L*L-a*a)/3)
        peak=P*a*b*(L*L-a*a-b*b)/(6*L*E*I)
        for n in (4,24):
            r=solve(load(x=40),support='simple',n=n)
            row=max(r['rows'],key=lambda p:p['displacement'])
            self.ratio(row['x'],L-b,1e-8)
            self.ratio(r['peak']['displacement'],peak,1e-8)

    def test_simple_modes_and_euler(self):
        r=solve(load(x=50),support='simple',n=32)
        self.ratio(r['peak']['displacement'],P*L**3/(48*E*I))
        self.ratio(r['peak']['moment'],P*L/4000)
        self.ratio(r['buckling'],pi*pi*E*I/L**2)
        for i,f in enumerate(r['hz'],1):
            self.ratio(f,(i*pi/L)**2*sqrt(E*I/(rho*A*1e-12))/(2*pi),1e-5)
        for i in range(4):self.assertAlmostEqual(max(abs(s['shapes'][i]) for s in r['rows']),1)

    def test_critical_load_and_mode(self):
        r=solve(n=40)
        self.ratio(r['buckling'],pi*pi*E*I/(4*L**2))
        self.ratio(r['hz'][0],1.8751040687**2*sqrt(E*I/(rho*A*1e-12))/(2*pi*L**2))
        self.ratio(solve(support='fixed',n=40)['buckling'],4*pi*pi*E*I/L**2)
        self.assertEqual(r['peak']['stress'],0)
        self.assertIsNone(r['ratio'])

    def test_spring_and_moment(self):
        k=200
        r=solve(load(),load('spring',value=k))
        d=P/(3*E*I/L**3+k)
        self.ratio(r['rows'][-1]['displacement'],d)
        self.ratio(r['reactions'][1]['force'],-k*d)
        r=solve(load('moment',value=-2))
        self.ratio(r['rows'][-1]['displacement'],-2000*L**2/(2*E*I))

    def test_pressure_uniform_gravity(self):
        q=2.
        for l in [[load('line',0,q,end=100)],[load('pressure',0,q/20,end=100)]]:
            r=solve(*l,support='fixed')
            self.ratio(r['peak']['displacement'],q*L**4/(384*E*I))
            self.ratio(r['peak']['moment'],q*L**2/12000)
        r=solve(g=9.81)
        self.ratio(r['reactions'][0]['force'],-9.81*A*L*rho*1e-9)
        self.ratio(r['peak']['displacement'],9.81*A*rho*1e-9*L**4/(8*E*I))
        r=solve(load('line',x=20,end=55,value=1),support='prop')
        self.ratio(sum(s['force'] for s in r['reactions']),-350)

    def test_verified_area_and_inertia(self):
        for kind in ('round','roundTube','rect','rectTube','U'):
            m=dict(member=dict(default,type=kind,d=35,t=2,end=[0,0,L]))
            doc,obj=parts.build(parts.validate(m))
            try:
                shape=obj.Shape
                for axis in ('h','w'):
                    r=solve(model=m,axis=axis)['section']
                    self.ratio(shape.Volume/L,r['area'])
                    ref=shape.MatrixOfInertia
                    self.ratio((ref.A11 if axis=='h' else ref.A22)/L-shape.Volume*L/12,r['inertia'])
            finally:App.closeDocument(doc.Name)

    def test_stock_rejection_and_axis(self):
        m=dict(stock=dict(type='rect',w=1000,h=20,t=40,r=0))
        self.assertEqual(solve(model=m)['section']['inertia'],I)
        self.assertEqual(solve(model=m,axis='w')['section']['inertia'],I/4)
        with self.assertRaises(ValueError):
            solve(model=dict(m,features=[dict(id='c',type='hole',x=0,y=0,d=5)]))
        with self.assertRaises(ValueError):solve(model=dict(member=dict(default,type='L',t=3)))

    def test_conduction(self):
        r=solve(thermal=dict(k=50,power=5,left=20,right=20))
        self.ratio(r['thermal']['maximum']-20,5*L*1e3/(8*50*A))
        ramp=solve(thermal=dict(T0=20,left=100,right=20))
        self.ratio(ramp['thermal']['expansion'],40*12e-6*L)
        self.ratio(ramp['thermal']['stress'],-40*12e-6*E)
        self.assertEqual(ramp['rows'][0]['temp'],100)
        self.assertEqual(ramp['rows'][-1]['temp'],20)

    def test_transient_conduction(self):
        t1=solve(thermal=dict(seconds=100,steps=100))
        t2=solve(thermal=dict(seconds=1000,steps=100))
        self.assertGreater(t2['thermal']['expansion'],t1['thermal']['expansion'])
        self.assertLess(t2['thermal']['expansion'],.36)
        large=solve(thermal=dict(seconds=1e7,steps=100))
        self.ratio(large['thermal']['expansion'],.36)
        fixed=solve(thermal=dict(T0=100,left=100,right=100,seconds=30))
        self.assertAlmostEqual(fixed['thermal']['expansion'],0,places=10)

    def test_torque_and_response(self):
        out=solve(model=rod,torsion=dict(torque=20,G=80000))
        self.ratio(out['torsion']['twist'],20000*L/(80000*pi*40**4/32)*180/pi)
        self.ratio(out['torsion']['tau'],20000*20/(pi*40**4/32))
        slow=solve(support='simple',harmonic=dict(force=P,hz=.001,x=50))
        self.ratio(slow['amplitude'],P*L**3/(48*E*I),.003)
        near=solve(support='simple',harmonic=dict(force=P,hz=slow['hz'][0],x=50))
        self.assertGreater(near['amplitude'],slow['amplitude']*20)

    def test_invalid(self):
        for options in (dict(n=5.5),dict(n=True),dict(E=-3),dict(rho=float('inf')),
                dict(thermal=dict(steps=501)),dict(harmonic=dict(damping=0)),dict(torsion={}),
                dict(axis='z'),dict(support='free'),dict(thermal=[])):
            with self.assertRaises(ValueError):solve(**options)
        for loads in [[load('spring',value=0)],[load(x=30),load(x=30.0001)],
                      [load('line',x=50,end=50)],[load()]*17,[load(x=-2)]]:
            with self.assertRaises(ValueError):solve(*loads)
        with self.assertRaises(ValueError):solve(load('pressure',x=0,end=100),model=rod)

if __name__=='__main__':unittest.main()
