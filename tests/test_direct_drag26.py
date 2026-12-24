"""Check direct dragging against real, normalized FreeCAD planes and solids."""
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import compute

import copy
import json
import math
from pathlib import Path
import shutil
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]
DRAG = r"""
const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict')
const [m,f,point,value]=JSON.parse(fs.readFileSync(0,'utf8'))
const ctx=vm.createContext({clone:structuredClone})
ctx.window=ctx
vm.runInContext(fs.readFileSync('ui/directDrag.js','utf8'),ctx)
const d=ctx.DirectDrag,item=d.info(f,point,m)
assert.ok(item,'Expected a direct handle')
const original=JSON.stringify(m)
const result=d.candidate({model:m},item,value)
assert.equal(JSON.stringify(m),original)
console.log(JSON.stringify([result.model,item.id]))
"""


def mesh(m):
    return compute('mesh',dict(model=m),True)


def rectangle(length=10):
    return dict(kind='extrude',mode='base',length=length,
                profile=dict(type='polygon',points=[[-40,-25],[40,-25],[40,25],[-40,25]]))


@unittest.skipUnless(shutil.which('node'), 'Browser interaction tests require Node')
class DirectDrag(unittest.TestCase):
    def drag(self, model, value, z, point=None, id='stock'):
        before=copy.deepcopy(model)
        result=mesh(model)
        faces=[f for f in result['mesh']['planes']
               if abs(f['normal'][2])>.99999 and abs(f['origin'][2]-z)<1e-6]
        self.assertEqual(len(faces),1)
        face=faces[0]
        args=[result['model'],face,point or face['origin'],value]
        text=subprocess.check_output(['node','-e',DRAG],input=json.dumps(args).encode(),cwd=ROOT)
        candidate,target=json.loads(text)
        self.assertEqual(target,id)
        after=mesh(candidate)
        self.assertEqual(model,before)
        return after

    def test_extrude_from_both_directions_and_midplane(self):
        for spec,z,expected in ((rectangle(),0,-16),(rectangle(),-10,-16),
                                (rectangle(-10),10,16),(dict(rectangle(),end='mid'),5,16)):
            with self.subTest(spec=spec,z=z):
                updated=self.drag(dict(base=spec),16,z)
                self.assertEqual(updated['model']['base']['length'],math.copysign(16,spec['length']))
                self.assertAlmostEqual(updated['mesh']['volume'],64000,places=5)
                if spec.get('end')=='mid':
                    self.assertAlmostEqual(updated['mesh']['bounds'][1][2],8,places=5)
                else:
                    self.assertAlmostEqual(updated['mesh']['bounds'][int(expected>0)][2],expected,places=5)

    def test_anchored_blind_cut_and_boss(self):
        stock=dict(type='rect',w=80,h=50,t=10,r=0)
        p=dict(id=6,origin=[0,0,0],normal=[0,0,1],u=[1,0,0],v=[0,1,0],
               stockFace=dict(side='top',at=[0,0]))
        for sign in (-1,1):
            op=dict(kind='extrude',mode='cut' if sign<0 else 'add',length=-sign*3,
                    plane=p,profile=dict(type='circle',x=0,y=0,r=5))
            updated=self.drag(dict(stock=stock,operations=[op]),6,sign*3,id='@s0')
            self.assertEqual(updated['model']['operations'][0]['length'],-sign*6)
            self.assertAlmostEqual(updated['mesh']['volume'],40000+sign*150*math.pi,places=5)

    def test_stock_and_sheet(self):
        for key,s in [('stock',dict(type='rect',w=80,h=50,t=10,r=0)),
                      ('sheet',dict(type='P',w=80,length=50,t=2,h=25,r=2,k=.4))]:
            updated=self.drag({key:s},4.25,0)
            self.assertEqual(updated['model'][key]['t'],4.25)
            self.assertAlmostEqual(updated['mesh']['volume'],17000,places=5)
