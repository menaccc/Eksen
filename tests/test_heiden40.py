import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile
import heiden40
import posts38
import server

ROOT=Path(__file__).resolve().parents[1]

class Heiden40(unittest.TestCase):
    def setUp(self):
        self.cfg=dict(post=heiden40.KEY,programNumber=1234,toolNumber=12,name='Fixture',
                      xmin=-150,xmax=150,ymin=-120,ymax=120,zmin=-80,zmax=80,
                      rpm=18000,feed=1200,gap=1,holder=dict(diameter=24,stickout=40))
        self.model=server.parts.validate(dict(stock=dict(type='rect',w=50,h=40,t=8),
                          features=[dict(type='hole',id='a',x=1.5,y=-3,d=6,through=True)]))
        self.row=dict(op='drill',tool=6,safe=5,stepdown=2,stepover=40,rpm=10000,feed=600,
                      plunge=150.125,allowance=0,target='a')
        self.args=dict(model=self.model,cam=self.row)
    def call(self, cfg=None):
        return json.loads(server.compute('cam',dict(self.args,audit=self.cfg if cfg is None else cfg)))
    def test_native_post_and_export(self):
        res=self.call()
        self.assertEqual(res['filename'],'EKSEN1234.h')
        code=res['gcode']
        self.assertTrue(code.startswith('0 BEGIN PGM EKSEN1234 MM\n'))
        self.assertIn('TOOL CALL 12 Z S10000',code)
        self.assertIn('F150.125000',code)
        self.assertIn('FMAX',code)
        self.assertFalse(res['machineValidated'])
        self.assertEqual(res['moves'],json.loads(server.compute('cam',self.args))['moves'])
        self.assertEqual(posts38.path_text(res),res['sourceGcode'])
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'path.FCStd'
            p.write_bytes(server.compute('export',dict(self.args,fmt='path',audit=self.cfg)))
            doc=server.App.openDocument(str(p))
            try:
                self.assertTrue(doc.getObject('EksenCAM').Path.Commands)
            finally: server.App.closeDocument(doc.Name)
    def test_distinct_archives_and_no_global_state(self):
        original=self.call()['gcode']
        cfg=heiden40.tool_number(self.cfg)
        self.assertEqual(cfg,12)
        arc=server.compute('jobs',dict(self.args,audit=self.cfg,action='zip',
                            jobs=dict(geometry=self.model,rows=[self.row,self.row])))
        with zipfile.ZipFile(io.BytesIO(arc)) as z:
            self.assertEqual(z.read('EKSEN1234.h').decode(),original)
            self.assertTrue(z.read('EKSEN1235.h').startswith(b'0 BEGIN PGM EKSEN1235 MM'))
        self.assertEqual(self.call()['gcode'],original)
    def test_unsupported_and_missing_dependencies(self):
        for n in (0,True,1.5,1000,'12',None):
            with self.subTest(n=n), self.assertRaises(ValueError):
                self.call(dict(self.cfg,toolNumber=n))
        bad=dict(self.cfg);del bad['toolNumber']
        with self.assertRaises(ValueError):self.call(bad)
        with patch.object(heiden40,'find_spec',return_value=None):
            with self.assertRaisesRegex(ValueError,'FreeCAD'):self.call()
    def test_replay_rejects_mutation(self):
        original=heiden40._backend()
        raw=original.HEIDEN_Line
        with patch.object(heiden40,'_backend',return_value=original):
            original.HEIDEN_Line=lambda *a: raw(*a).replace('FMAX','F100')
            with self.assertRaisesRegex(ValueError,'korunmadı'):self.call()
    def test_mixed_tools_archive_is_blocked(self):
        with self.assertRaisesRegex(ValueError,'Farklı takımları'):
            server.compute('jobs',dict(self.args,audit=self.cfg,action='zip',
                           jobs=dict(geometry=self.model,rows=[self.row,dict(self.row,tool=5)])))
    def test_complex_surface(self):
        model=json.loads((ROOT/'samples/Yuzey37.eksen').read_text())['model']
        result=json.loads(server.compute('cam',dict(model=model,cam=dict(op='surface37',tool=6),
                                      autoCam=True,audit=self.cfg)))
        self.assertGreater(len(result['moves']),500)
        self.assertEqual(result['postCheck'],'linear-path-match')
