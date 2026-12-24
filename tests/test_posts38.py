"""Metric outputs never invent geometry or take instructions from presets."""
import io
import json
import re
import sys
import unittest
import zipfile
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import server
import posts38
import documents


class Post38(unittest.TestCase):
    def setUp(self):
        self.cfg=dict(xmin=-150,xmax=150,ymin=-120,ymax=120,zmin=-80,zmax=80,
                      rpm=18000,minRpm=200,feed=1200,plungeMax=320,gap=1,maxTool=16,
                      bars=[],holder=dict(diameter=24,stickout=40),name='Deneme 38',
                      post='iso',format=dict(program=100,sequence=5,extension='cnc'))
        self.model=server.parts.validate(dict(stock=dict(type='rect',w=50,h=40,t=8),
                         features=[dict(type='hole',id='a',x=1.5,y=-3,d=6,through=True)]))
        self.row=dict(op='drill',tool=6,safe=5,stepdown=2,stepover=40,rpm=10000,feed=600,
                      plunge=150,allowance=0,target='a')
        self.args=dict(model=self.model,cam=self.row,audit=self.cfg,
                       jobs=dict(geometry=self.model,rows=[self.row,self.row]))

    def test_machine_endpoint_uses_validated_project_copy(self):
        with TemporaryDirectory() as td,patch.object(documents,'ROOT',Path(td)):
            def call(**kw):return json.loads(server.compute('machines38',kw))
            saved=self.cfg.copy()
            saved.pop('bars')
            self.assertFalse(call(action='list')['profiles'])
            res=call(action='save',profile=saved)
            current=call(action='list')['profiles'][0]
            self.assertEqual(current['id'],res['id'])
            saved['rpm']=500
            call(action='save',profile=saved,id=res['id'],revision=res['revision'])
            self.assertEqual(current['profile']['rpm'],18000)
            with self.assertRaisesRegex(ValueError,'Devir sınırı'):
                server.compute('cam',{**self.args,'audit':call(action='list')['profiles'][0]['profile']})
            self.assertEqual(json.loads(server.compute('cam',self.args))['post'],'iso')

    def test_custom_nc_keeps_motion_and_limits(self):
        raw=json.loads(server.compute('cam',dict(self.args,audit=None)))
        p=json.loads(server.compute('cam',self.args))
        self.assertEqual(p['moves'],raw['moves'])
        self.assertEqual(p['extension'],'cnc')
        code=p['gcode']
        self.assertTrue(code.startswith('%\r\nO0100\r\n(EKSEN - ISO'))
        self.assertIn('N5 G21\r\n',code)
        self.assertIn(' G0 X0. Y0.\r\n',code)
        self.assertIn(' G0 X1.5 Y-3.\r\n',code)
        self.assertIn(' G1 Z-2. F150.\r\n',code)
        self.assertNotIn('Deneme',code)
        self.assertTrue(code.endswith(' M30\r\n%\r\n'))
        self.assertTrue(all(len(s)<=80 for s in code.splitlines()))
        self.assertNotRegex(posts38.path_text(p),r'(?m)^[NO%]')
        for a in ('generic','grbl','mach3','linuxcnc','iso'):
            cfg=dict(self.cfg,post=a)
            if a!='iso':del cfg['format']
            plan=json.loads(server.compute('cam',dict(self.args,audit=cfg)))
            self.assertEqual(plan['moves'],p['moves'])
            if a=='mach3':
                self.assertNotIn('%',plan['gcode'])
                self.assertIn('\r\nG61\r\n',plan['gcode'])
                self.assertEqual(plan['extension'],'tap')
                self.assertTrue(plan['gcode'].endswith('M5\r\nM30\r\n'))

    def test_alternative_format_and_job_archive(self):
        self.cfg['format'].update(tape=False,decimal=False,end='M2',eol='LF',maxLine=48)
        output=server.compute('jobs',dict(self.args,action='zip'))
        with zipfile.ZipFile(io.BytesIO(output)) as z:
            for j in (1,2):
                code=z.read(f'{j:02d}_DELME_TASLAK.cnc').decode('ascii')
                self.assertTrue(code.startswith(f'O{99+j:04d}\n(EKSEN DRAFT {j:02d}'))
                self.assertNotIn('%',code)
                self.assertNotIn('\r',code)
                self.assertTrue(code.endswith(' M2\n'))
                self.assertTrue(all(len(s)<=48 for s in code.splitlines()))
            self.assertIn('En yüksek dalma 320 mm/dk',z.read('OKU.txt').decode())
        self.cfg['format']['program']=7999
        with self.assertRaisesRegex(ValueError,'2. işlem'):server.compute('jobs',dict(self.args,action='zip'))

    def test_unknown_format_cannot_be_a_machine_command(self):
        for value in (None,{'macro':'G0 X30'},{'end':'M30\nG0'},{'sequence':True},{'tape':1},
                      {'extension':'../out'},{'program':-1},{'maxLine':300},{'decimal':0}):
            with self.subTest(value=value):
                cfg=dict(self.cfg,format=value)
                for endpoint in ('audit','cam','export','jobs'):
                    with self.assertRaises(ValueError):server.compute(endpoint,dict(self.args,
                                                        fmt='path',action='zip',audit=cfg))

    def test_format_does_not_truncate_or_round(self):
        cfg=dict(self.cfg,format={'sequence':10,'maxLine':48})
        lines=['%','G1 X-1234.123456 Y-1234.123456 Z-1234.123456 F10000','M5','M30','%']
        with self.assertRaisesRegex(ValueError,'karakter'):posts38.render(lines,cfg)
        with self.assertRaisesRegex(ValueError,'99999'):
            posts38.render(['%']+['G0 X0 Y0']*10000+['M5','M30','%'],cfg)

    def test_complex_export_keeps_all_g54_coordinates(self):
        source=json.loads((ROOT/'samples/Yuzey37.eksen').read_text(encoding='utf8'))['model']
        args=dict(model=source,cam=dict(op='surface37',tool=6),audit=self.cfg,autoCam=True)
        p=json.loads(server.compute('cam',args))
        self.assertIn('NOT MACHINE READY',p['gcode'])
        self.assertGreater(len(p['moves']),500)
        data=server.compute('export',dict(args,fmt='path'))
        with TemporaryDirectory() as td:
            target=Path(td)/'test.FCStd'
            target.write_bytes(data)
            doc=server.App.openDocument(str(target))
            try:
                commands=doc.getObject('EksenCAM').Path.Commands
                motion=[c for c in commands if c.Name in ('G0','G1','G00','G01')]
                self.assertEqual(len(motion),len(p['moves'])+1)
                last={}
                for point,c in zip(p['moves'],motion[1:]):
                    last.update(c.Parameters)
                    if 'Z' not in last:last['Z']=motion[0].Parameters['Z']
                    for k,v in zip('XYZ',point):self.assertAlmostEqual(last[k],v,places=6)
            finally:server.App.closeDocument(doc.Name)
