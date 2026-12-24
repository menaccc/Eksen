"""Validation and exact solid replay of named sketch blocks."""
import unittest, json, sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server
import profiles

def pair():
    return dict(kind='extrude', length=6, profile=dict(type='circle',r=25,x=0,y=0),
                innerProfiles=[dict(type='circle',r=3,x=x,y=0) for x in (-12,12)],
                blocks=[dict(name='Dikme çifti', members=[2,1], origin=[0,0])])

class Blocks(unittest.TestCase):
    def test_saved(self):
        spec=pair()
        payload=dict(model=dict(base=spec))
        first=json.loads(server.compute('mesh',payload))
        block=first['model']['base']['blocks'][0]
        self.assertEqual(block,dict(spec['blocks'][0],members=[1,2]))
        self.assertEqual(profiles.validate(first['model']['base'])['blocks'],[block])
        self.assertEqual(spec['blocks'][0]['members'],[2,1])
        self.assertEqual(server.compute('export',dict(payload,fmt='fcstd'))[:2],b'PK')
        self.assertFalse(server.App.listDocuments())
    def test_boundaries(self):
        for key,values in [('name',['','  ','x\n','<>','x'*49,None]),('origin',[None,[True,0],[0,0,0],[0,2001]]),
                           ('members',[[False],[1.,2],[3],[-1],[1,1],[],None])]:
            for v in values:
                with self.subTest(key=key,value=v):
                    s=pair()
                    s['blocks'][0][key]=v
                    self.assertRaises(ValueError,profiles.validate,s)
    def test_overlap(self):
        for block in [dict(name='A',members=[2]),dict(name='Dikme çifti',members=[0])]:
            s=pair()
            s['blocks'].append(dict(block,origin=[0,0]))
            self.assertRaises(ValueError,profiles.validate,s)

if __name__=='__main__':unittest.main()
