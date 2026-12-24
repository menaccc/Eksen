"""Atomic UI preferences. Store only validated command names and never executable content."""
from pathlib import Path
import sys, tempfile, unittest
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import documents, settings9

def read(key):
    return settings9.category(dict(op='get',group=key))['value']

def save(**items):
    return settings9.category(dict(op='put',group='workspace',value=items))['value']

class PreferenceChecks(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        override=patch.object(documents,'ROOT',Path(temp.name)/'.eksen')
        override.start()
        self.addCleanup(override.stop)

    def test_atomic_changes(self):
        bars=read('bars')
        wanted=dict(tabs=read('tabs')[::-1],bars=dict(bars,status=False),keys={'Alt+F8':'materials'},
                    mouse=dict(mode='alt',count=8,min=40,map={'↗':'test-check'}))
        self.assertEqual(save(**wanted),wanted)
        with self.assertRaises(ValueError):save(bars=bars,keys={'Ctrl+S':'fit'})
        for k,v in wanted.items():self.assertEqual(read(k),v)
        self.assertEqual(settings9.handle(dict(op='get'))['system'],settings9.DEFAULTS)

    def test_reject_unusable_choices(self):
        mouse=read('mouse')
        bars=read('bars')
        for k,v in [('tabs',[dict(r,show=False) for r in read('tabs')]),('bars',dict(bars,quick=1)),
                    ('mouse',dict(mouse,count=6)),('mouse',dict(mouse,map={'→':'<script>'})),
                    ('mouse',dict(mouse,min=15)),('keys',{'Ctrl+Z':'materials'}),
                    ('keys',{'<tag>':'fit'}),('keys',{'Shift+K':'<x>'}),('not-a-setting',{})]:
            with self.subTest(k=k,v=v),self.assertRaises(ValueError): save(**{k:v})
        self.assertFalse(documents.ROOT.exists())
