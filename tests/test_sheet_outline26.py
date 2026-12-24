"""The native flat pattern must be the closed sketch, not its envelope."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server
import math
import json
import shutil
import unittest
import subprocess
import sheet
from server import App


def panel(profile,holes=None,t=2,**kwargs):
    outline=dict(profile=profile)
    if holes:
        outline['innerProfiles']=holes
    return dict(sheet=dict(type='P',outline=outline,t=t,**kwargs))


def circle(x=0,y=0,r=3):
    return dict(type='circle',x=x,y=y,r=r)


def polygon(points,**kwargs):
    return dict(type='polygon',points=points,**kwargs)


def mesh(m):
    return server.compute('mesh',dict(model=m),True)


class SheetOutline(unittest.TestCase):
    def tearDown(self):
        self.assertFalse(App.listDocuments())

    def test_concave_bracket_tilted_frame_pierced_and_exported(self):
        p=polygon([[5,10],[55,10],[55,30],[25,30],[25,60],[5,60]])
        frame=dict(id=0,origin=[3,7,12],u=[.8,0,.6],v=[-.6,0,.8],normal=[0,-1,0])
        holes=[circle(15,20),dict(type='slot',x=15,y=45,w=14,h=5,angle=35)]
        m=panel(p,holes,t=1.5,sketchFrame=frame,w=123,length=456)
        data=mesh(m)
        model=data['model']
        self.assertEqual([model['sheet'][k] for k in ['w','length']],[50,50])
        self.assertEqual(mesh(model)['model'],model)
        area=1600-9*math.pi-(9*5+math.pi*2.5**2)
        self.assertAlmostEqual(data['mesh']['volume'],area*1.5,places=5)
        box=sheet._solid(m).optimalBoundingBox(False,False)
        self.assertAlmostEqual(box.YMin,7)
        self.assertAlmostEqual(box.YMax,8.5)
        flat=sheet.request(dict(model=m))
        self.assertAlmostEqual(flat['area'],area,places=5)
        self.assertEqual(flat['loops'],3)
        self.assertEqual(len([p for p in flat['paths'] if p[0]=='arc']),2)
        center=next(p for p in flat['paths'] if p[0]=='circle')
        self.assertLess(math.dist(center[1:],[10,10,3]),1e-5)
        copied=sheet.request(dict(model=m,action='blank'))
        self.assertAlmostEqual(mesh(copied['model'])['mesh']['volume'],area*1.5,places=5)
        self.assertTrue(server.compute('export',dict(model=m,fmt='fcstd')).startswith(b'PK'))

    def test_punched_ring_live_profile_and_thickness(self):
        m=panel(circle(r=20),[circle(r=6)])
        s=m['sheet']
        s.update(sourceDraft='@dring',linkedDraft=True)
        m['draftSketches']=[dict(id='@dring',name='Halka',spec=dict(s['outline'],z=4))]
        for r,t in [(20,1.5),(35,2.5)]:
            s['t']=t
            m['draftSketches'][0]['spec']['profile']=circle(r=r)
            data=mesh(m)
            self.assertAlmostEqual(data['mesh']['volume'],math.pi*(r*r-36)*t,places=5)
            self.assertEqual(data['model']['sheet']['w'],2*r)
            self.assertEqual(data['model']['sheet']['sketchFrame']['origin'],[0,0,4])
            self.assertEqual(len(sheet.request(dict(model=m))['paths']),2)

    def test_arcs_and_corner_rounding_preserve_actual_geometry(self):
        pts=[[0,0],[20,0],[20,10],[0,10]]
        for p,count,area in [(polygon(pts,bulges=[0,1,0,0]),1,200+12.5*math.pi),
                            (polygon(pts,r=2),4,200-4*(4-math.pi))]:
            m=panel(p)
            data=mesh(m)
            flat=sheet.request(dict(model=m))
            self.assertEqual(len([v for v in flat['paths'] if v[0]=='arc']),count)
            self.assertAlmostEqual(flat['area'],area,places=5)
            self.assertAlmostEqual(data['mesh']['volume'],area*2,places=5)

    def test_blind_cuts_block_flat_export(self):
        m=panel(circle(r=20))
        m['operations']=[dict(kind='extrude',mode='cut',profile=circle(),length=1)]
        with self.assertRaisesRegex(ValueError,'boydan boya'):
            sheet.request(dict(model=m))
        m['operations'][0]['length']=3
        flat=sheet.request(dict(model=m))
        self.assertEqual(flat['loops'],2)
        self.assertAlmostEqual(flat['area'],math.pi*391,places=5)

    def test_invalid_shapes_cannot_turn_into_rectangles(self):
        for m in [panel(circle(),[circle(8,0,1)]),panel(circle(),[circle(0,0,2),circle(0,0,1)]),
                  panel(circle(r=1100)),panel(circle(),t=0),panel(polygon([[0,0],[2,2],[2,0],[0,2]])),
                  panel(circle(),corner=dict(kind='round',size=2))]:
            with self.assertRaises(ValueError):
                mesh(m)
        m=panel(circle())
        m['sheet']['type']='L'
        with self.assertRaises(ValueError):
            mesh(m)

    def test_cost_charges_outer_and_inner_perimeters_not_the_envelope(self):
        import costs
        ring=panel(circle(r=20),[circle(r=6)])
        ring['draftSketches']=[dict(id='@dring',name='Halka',spec=ring['sheet']['outline'])]
        ring['sheet'].update(sourceDraft='@dring',linkedDraft=True)
        spec=dict(method='sheet',qty=4,cut=2.50,price=10)
        data=costs.run(dict(model=ring,density=1000,costs=spec))
        self.assertAlmostEqual(data['stockKg'],40*40*2*1e-6)
        self.assertAlmostEqual(data['operation'],4*2.5*2*math.pi*(20+6)/1000)

    def test_linked_rectangular_sheet_keeps_only_true_cutouts(self):
        row=dict(id='@drect',name='Taban',spec=dict(
            profile=polygon([[-20,-10],[20,-10],[20,10],[-20,10]]),innerProfiles=[circle()]))
        s=dict(type='P',sourceDraft=row['id'],linkedDraft=True,w=40,length=20,t=2,
               holes=[dict(kind='circle',panel='web',x=20,y=10,d=6)])
        model=dict(sheet=s,draftSketches=[row])
        flat=sheet.request(dict(model=model))
        self.assertEqual(flat['loops'],2)
        self.assertAlmostEqual(flat['cutLength'],120+6*math.pi)

    @unittest.skipUnless(shutil.which('node'),'Node is required for the browser DXF writer')
    def test_dxf_writer_gets_exact_ellipse_and_spline_geometry(self):
        script="""
            const fs=require('node:fs')
            global.window={}
            require('./ui/sheet.js')
            global.Sheet=window.Sheet
            require('./ui/drawing.js')
            const [s,flat]=JSON.parse(fs.readFileSync(0,'utf8'))
            const dxf=window.Sheet.dxf(s,0,true,flat)
            const assert=require('node:assert/strict')
            assert.throws(()=>window.Sheet.dxf(s))
            const view=window.Drawing.flatView(s,flat).flat
            assert.deepEqual(view.bounds,[0,-flat.length,flat.width,0])
            assert.match(view.visible,s.outline.profile.type==='ellipse'?/A/:/C/)
            assert.doesNotMatch(view.visible,/NaN|undefined/)
            process.stdout.write(dxf)
        """
        for p,entity in [(dict(type='ellipse',x=7,y=3,rx=10,ry=5,angle=35),'ELLIPSE'),
                         (dict(type='periodic-spline',points=[[5,5],[25,5],[25,20],[5,20]]),'SPLINE')]:
            s=sheet.validate(panel(p)['sheet'])
            flat=sheet.request(dict(model=dict(sheet=s)))
            self.assertTrue(all(e[0]==entity.lower() for e in flat['paths']))
            if entity=='SPLINE':
                for _,degree,knots,poles,weights,closed,spans in flat['paths']:
                    self.assertEqual(len(knots),len(poles)+degree+1)
                    self.assertTrue(spans)
            result=subprocess.run(['node','-e',script],cwd=Path(__file__).resolve().parents[1],
                                  input=json.dumps([s,flat]),text=True,capture_output=True,check=True)
            lines=result.stdout.splitlines()
            self.assertEqual(lines.count(entity),len(flat['paths']))
            self.assertNotIn('LINE',lines)
            self.assertNotIn('NaN',result.stdout)


if __name__=='__main__':
    unittest.main()
