"""Run the browser's saved-sketch builder and verify its geometry in FreeCAD."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import compute

import json
import math
from pathlib import Path
import shutil
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]
CANDIDATE = r"""
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const [project,kind,mode,params]=JSON.parse(fs.readFileSync(0,'utf8'))
const ctx=vm.createContext({project})
ctx.window=ctx
const run=s=>vm.runInContext(s,ctx)
run("const model=()=>project.model, rounds=()=>model().finishing||[], mesh={planes:[]}, clone=o=>JSON.parse(JSON.stringify(o))")
for (const name of ['draft13','sketchSheet','sketchFeature'])run(fs.readFileSync('ui/'+name+'.js','utf8'))
const row=project.model.draftSketches[0], before=JSON.stringify(project)
const [p,id]=ctx.SketchFeature.candidate(row,kind,mode,params)
assert.equal(JSON.stringify(project),before)
assert.notEqual(project.model,p.model)
assert.notEqual(row,p.model.draftSketches[0])
console.log(JSON.stringify([p.model,id]))
"""

def rectangle(x1=-30, y1=-20, x2=30, y2=20):
    return dict(profile=dict(type='polygon',points=[[x1,y1],[x2,y1],[x2,y2],[x1,y2]]))


@unittest.skipUnless(shutil.which('node'), 'Node is required for browser-to-kernel tests')
class FeaturePanel(unittest.TestCase):
    def candidate(self, spec, kind='extrude', mode='base', **params):
        row=dict(id='@dpanel', name='Eskiz 1', spec=spec)
        m=dict(draftSketches=[row], features=[])
        if mode=='base':
            m['sketchOnly']=True
        else:
            m['stock']=dict(type='rect',w=60,h=40,t=12,r=0)
        initial=compute('mesh', dict(model=m), True)['model']
        stdin=json.dumps([dict(model=initial),kind,mode,params]).encode()
        data=subprocess.check_output(['node','-e',CANDIDATE],cwd=ROOT,input=stdin)
        model,id=json.loads(data)
        self.assertEqual(id,'stock' if mode=='base' else '@s0')
        self.assertEqual(model['draftSketches'],initial['draftSketches'])
        result=compute('mesh',dict(model=model),True)
        saved=result['model']
        self.assertNotIn('sketchOnly',saved)
        self.assertEqual(saved['draftSketches'],initial['draftSketches'])
        feature=saved['operations'][0] if mode!='base' else saved['sheet' if kind=='sheet' else 'base']
        self.assertEqual(feature['sourceDraft'],row['id'])
        return result['mesh']

    def test_distance_and_world_directions(self):
        for options,low,high in ((dict(direction='in'),-10,0),
                                 (dict(direction='out'),0,10),
                                 (dict(end='mid'),-5,5)):
            with self.subTest(**options):
                mesh=self.candidate(rectangle(),length=10,**options)
                self.assertAlmostEqual(mesh['volume'],24000)
                self.assertAlmostEqual(mesh['bounds'][0][2],low,places=5)
                self.assertAlmostEqual(mesh['bounds'][1][2],high,places=5)

    def test_open_profile(self):
        spec=dict(profile=dict(type='polygon',points=[[-10,0],[10,0]]),open=True)
        mesh=self.candidate(spec,length=10,thin=2,direction='in')
        self.assertAlmostEqual(mesh['volume'],(40+math.pi)*10,places=5)

    def test_revolve_on_saved_xy(self):
        mesh=self.candidate(rectangle(0,0,5,10),'revolve',axis='y',angle=360)
        self.assertAlmostEqual(mesh['volume'],math.pi*25*10,places=5)
        for bounds in mesh['bounds']:
            self.assertAlmostEqual(abs(bounds[2]),5,places=5)
        self.assertAlmostEqual(mesh['bounds'][0][1],0,places=5)
        self.assertAlmostEqual(mesh['bounds'][1][1],10,places=5)

    def test_revolve_around_profile_edge(self):
        mesh=self.candidate(rectangle(),'revolve',axis='l2',angle=180)
        self.assertAlmostEqual(mesh['volume'],math.pi*40**2*60/2,places=5)

    def test_sheet(self):
        mesh=self.candidate(rectangle(),'sheet',thickness=2)
        self.assertAlmostEqual(mesh['volume'],4800,places=5)

    def test_existing_stock(self):
        frame=dict(id=3,origin=[0,0,0],normal=[0,0,1],u=[1,0,0],v=[0,1,0],
                   stockFace=dict(side='top',at=[0,0]))
        spec=dict(profile=dict(type='circle',x=0,y=0,r=3),plane=frame)
        cut=self.candidate(spec,mode='cut',direction='in',end='through')
        self.assertAlmostEqual(cut['volume'],(2400-math.pi*9)*12,places=5)
        add=self.candidate(spec,mode='add',direction='out',length=5)
        self.assertAlmostEqual(add['volume'],2400*12+math.pi*9*5,places=5)

if __name__=='__main__':
    unittest.main()
