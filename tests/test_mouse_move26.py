"""A real CAD face, viewport ray, temporary translation, solve, and undo boundary."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from server import compute


MOVE = r"""
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const {before,after}=JSON.parse(fs.readFileSync(0,'utf8'))
const code=f=>fs.readFileSync('ui/'+f+'.js','utf8')
const clicks={},log=[],requests=[]
const env=vm.createContext({
 mode:'assembly',waiting:false,spread:0,componentSession:null,selected:'anchor',
 project:{model:before.model,name:'test'},model:()=>env.project.model,mesh:before.mesh,
 HistoryTools:{rolling:()=>false,remember(){}},Select9:{safe:()=>true,items:()=>[]},
 Mate26:{clear(){},pick(){throw Error('A drag cannot open mate selection')}},
 clone:structuredClone,historyBack:[],historyNext:[],same:(a,b)=>JSON.stringify(a)===JSON.stringify(b),
 partCam:()=>({}),variantInfo:()=>({}),resetTool(){},clearPlan(){},render(){},features:()=>[],
 validateSelection:id=>id,cleanName:String,nice:String,document:{createElement:()=>({remove(){}})},
 $:()=>({append(){}}),busy:x=>env.waiting=x,msg:s=>log.push(s),errorText:e=>e.message,AbortController,
 api:async(cmd,body)=>{assert.equal(cmd,'mesh');requests.push(structuredClone(body));return after}
})
env.window=env
for(const name of ['view','assemblytools','freedom26','move26'])vm.runInContext(code(name),env)
const app=code('app')
vm.runInContext(app.slice(app.indexOf('async function apply('),app.indexOf('function showError(')),env)
const canvas={id:'view',style:{},classList:{add(){},remove(){}},setPointerCapture(){},
 getBoundingClientRect:()=>({left:0,top:0}),addEventListener:(k,f)=>clicks[k]=f}
const v=env.view=Object.assign(Object.create(env.CadView.prototype),{
 W:1000,H:600,ratio:1,perspective:true,distance:2.5,target:null,history:[],yaw:.24,elevation:.87,roll:.12,
 selected:'anchor',canvas,pointers:new Map(),invalidate(){this.screen=null}
})
v.setMesh(before.mesh,true)
v.bind()
const point=[32,1,0],start=v.project(point)
const hit=v.faceAt(...start)
assert.equal(hit.featureId,'moving')
const send=(type,x,y)=>clicks[type]({clientX:start[0]+x,clientY:start[1]+y,button:0,
 pointerId:7,pointerType:'mouse',preventDefault(){}})
send('pointerdown',0,0)
send('pointermove',40,15)
send('pointermove',57,23)
assert.equal(env.historyBack.length,0)
assert.equal(requests.length,0)
send('pointerup',57,23)
setImmediate(()=>{
 assert.equal(requests.length,1)
 if(!after){process.stdout.write(JSON.stringify(requests[0]));return}
 assert.equal(env.historyBack.length,1,JSON.stringify(log))
 assert.equal(env.selected,'moving')
 assert.equal(env.model().motionStart,undefined)
 const p=env.mesh.components.find(p=>p.id==='moving').position
 const projected=v.project([p[0],p[1]+1,p[2]])
 const wanted=[start[0]+57,start[1]+23]
 const error=Math.hypot(projected[0]-wanted[0],projected[1]-wanted[1])
 assert.equal(v.faceAt(...wanted).featureId,'moving')
 process.stdout.write(JSON.stringify({error,original:env.historyBack[0].model}))
})
"""


@unittest.skipUnless(shutil.which("node"), "Node required for the viewport drag")
class MouseMove26(unittest.TestCase):
    def test_perspective_pick_move_and_undo(self):
        def part(key, x, fixed):
            return dict(name=key, id=key, fixed=fixed, rotation=[0, 0, 0],
                        position=[x, 0, 0], mate=None,
                        model=dict(stock=dict(type="rect", w=22, h=16, t=7)))

        before = compute("mesh", dict(model=dict(components=[
            part("anchor", -22, True), part("moving", 32, False)
        ], collisionGuard=True)), True)

        def run(after):
            return json.loads(subprocess.check_output(
                ["node", "-e", MOVE], cwd=ROOT, timeout=20,
                input=json.dumps(dict(before=before, after=after)).encode()))

        request = run(None)
        self.assertEqual(request["model"]["motionStart"]["moving"]["position"], [32, 0, 0])
        after = compute("mesh", request, True)
        report = run(after)
        self.assertLess(report["error"], .001)
        self.assertEqual(report["original"], before["model"])
        self.assertEqual(before["mesh"]["components"][0]["position"],
                         after["mesh"]["components"][0]["position"])


if __name__ == "__main__":
    unittest.main()
