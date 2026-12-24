import math, unittest, json, tempfile
from pathlib import Path
from test_face_sketch_flow import mesh, face, circle, append, server

class DrivenCenter42(unittest.TestCase):
    def test_two_disjoint_holes_reopen_native(self):
        base=mesh(dict(stock=dict(type='rect',w=120,h=60,t=12)))
        top=face(base,[0,0,1],[0,0,0])
        op=circle(top,'cut',12,3,x=-20,innerProfiles=[dict(type='circle',x=35,y=0,r=3)],
                  relations=[dict(t='DX',a=0,b=1,v=55)],end='through')
        saved=append(base,op)
        again=mesh(saved['model'])
        self.assertAlmostEqual(again['mesh']['volume'],120*60*12-2*9*math.pi*12,5)
        self.assertEqual(saved['model'],again['model'])
        self.assertEqual(again['model']['operations'][0]['relations'],op['relations'])
        reply=json.loads(server.compute('constraints',dict(spec=op)))
        self.assertAlmostEqual(reply['innerProfiles'][0]['x'],35)
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'pair.FCStd'
            path.write_bytes(server.compute('export',dict(model=again['model'],fmt='fcstd')))
            doc=server.App.openDocument(str(path))
            try:
                sketch=next(s for s in doc.Objects if s.TypeId=='Sketcher::SketchObject' and s.GeometryCount==2)
                self.assertAlmostEqual(sketch.Constraints[0].Value,55)
                self.assertEqual(sketch.Constraints[0].Type,'DistanceX')
            finally:
                server.App.closeDocument(doc.Name)
        op['innerProfiles'][0]['x']=31
        with self.assertRaises(ValueError):
            append(base,op)
