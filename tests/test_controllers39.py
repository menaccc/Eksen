"""Conformance below a real controller simulator; never talk to a machine."""
import io
import json
from pathlib import Path
import tempfile
import unittest
import zipfile

import audit
import controllers39 as ctrl
import machines38
import posts38
import server

ROOT=Path(__file__).resolve().parents[1]

class Controllers39(unittest.TestCase):
    def setUp(self):
        self.cfg=dict(post='haas_ngc',programNumber=1234,name='Fixture',
                      xmin=-150,xmax=150,ymin=-120,ymax=120,zmin=-80,zmax=80,
                      rpm=18000,feed=1200,gap=1,holder=dict(diameter=24,stickout=40))
        self.model=server.parts.validate(dict(stock=dict(type='rect',w=50,h=40,t=8),
                          features=[dict(type='hole',id='a',x=1.5,y=-3,d=6,through=True)]))
        self.row=dict(op='drill',tool=6,safe=5,stepdown=2,stepover=40,rpm=10000,feed=600,
                      plunge=150,allowance=0,target='a')
        self.args=dict(model=self.model,cam=self.row)
    def call(self,post,**overrides):
        return json.loads(server.compute('cam',dict(self.args,audit=dict(self.cfg,post=post,**overrides))))
    def test_three_envelopes_have_same_motion(self):
        raw=json.loads(server.compute('cam',self.args))
        prefixes={'haas_ngc':'%\nO1234\n','fanuc_iso':'%\r\nO1234\r\n','sinumerik_iso':'%_N_EKSEN1234_MPF\n'}
        for post,prefix in prefixes.items():
            with self.subTest(post=post):
                result=self.call(post)
                self.assertEqual(result['moves'],raw['moves'])
                self.assertEqual(result['postCheck'],'linear-path-match')
                self.assertFalse(result['machineValidated'])
                self.assertTrue(result['gcode'].startswith(prefix))
                self.assertEqual(result['extension'],'mpf' if post=='sinumerik_iso' else 'nc')
                self.assertNotRegex(posts38.path_text(result),r'(?m)^[NO%]')
                self.assertNotRegex(result['gcode'],r'\b(?:M6|G28|G53|G43|G291|G290)\b')
    def test_bad_program_and_limits_rejected(self):
        for case in (-1,0,8000,True,1.2,'1234',None):
            with self.subTest(case=case), self.assertRaises(ValueError):
                self.call('haas_ngc',programNumber=case)
        for p in ctrl.FAMILIES:
            cfg=dict(self.cfg,post=p)
            cfg.pop('programNumber')
            with self.assertRaises(ValueError): machines38.validate(cfg)
        with self.assertRaises(ValueError):self.call('haas_ngc',rpm=700)
        with self.assertRaises(ValueError):self.call('heidenhain')
    def test_numbered_job_uses_distinct_ids(self):
        for post in ('haas_ngc','fanuc_iso','sinumerik_iso'):
            cfg=dict(self.cfg,post=post)
            archive=server.compute('jobs',dict(self.args,audit=cfg,action='zip',
                               jobs=dict(geometry=self.model,rows=[self.row,self.row])))
            with zipfile.ZipFile(io.BytesIO(archive)) as z:
                ext=ctrl.FAMILIES[post]['extension']
                for i in (1,2):
                    code=z.read(f'{i:02d}_DELME_TASLAK.{ext}').decode()
                    start=code.splitlines()
                    self.assertEqual(start[0 if post=='sinumerik_iso' else 1],
                        f'%_N_EKSEN{1233+i:04d}_MPF' if post=='sinumerik_iso' else f'O{1233+i:04d}')
                    self.assertIn('NOT MACHINE READY',code)
                self.assertIn('1234',z.read('OKU.txt').decode())
        with self.assertRaises(ValueError):
            server.compute('jobs',dict(self.args,audit=dict(self.cfg,programNumber=7999),action='zip',
                                      jobs=dict(geometry=self.model,rows=[self.row,self.row])))
    def test_reject_injected_opcode_wrong_mode_and_desync(self):
        p=json.loads(server.compute('cam',self.args))
        lines=p['gcode'].splitlines()
        for mode in ('G20','G91','G53','G291','M6'):
            with self.subTest(mode=mode),self.assertRaises(ValueError):
                ctrl.render(lines[:1]+[mode]+lines[1:],self.cfg,p)
        forged={**p,'moves':[p['moves'][0],*p['moves'][1:-1], [1,1,5,'rapid']]}
        with self.assertRaises(ValueError):
            ctrl.render(lines,self.cfg,forged)
    def test_freecad_and_complex_surface(self):
        source=json.loads((ROOT/'samples/Yuzey37.eksen').read_text())['model']
        request=dict(model=source,cam=dict(op='surface37',tool=6),autoCam=True,
                     audit=dict(self.cfg,post='sinumerik_iso'))
        result=json.loads(server.compute('cam',request))
        self.assertGreater(len(result['moves']),500)
        self.assertEqual(result['postCheck'],'linear-path-match')
        with tempfile.TemporaryDirectory() as d:
            f=Path(d)/'surface.FCStd'
            f.write_bytes(server.compute('export',dict(request,fmt='path')))
            doc=server.App.openDocument(str(f))
            try:
                commands=doc.getObject('EksenCAM').Path.Commands
                self.assertEqual(sum(c.Name in ('G0','G1','G00','G01') for c in commands),
                                     len(result['moves'])+1)
            finally:server.App.closeDocument(doc.Name)
