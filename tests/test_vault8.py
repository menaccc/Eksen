import sys,unittest,tempfile,json
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server,vault8
def api(op,**kw):return json.loads(server.compute('vault8',dict(op=op,**kw)))
class Revisions(unittest.TestCase):
 def setUp(self):
    d=tempfile.TemporaryDirectory();self.addCleanup(d.cleanup)
    self.patch=patch.object(vault8,'ROOT',Path(d.name)/'.eksen')
    self.patch.start();self.addCleanup(self.patch.stop)
    self.assertEqual(api('list')['items'],[])
    self.assertFalse(vault8.ROOT.exists())
    v=api('create',name='Deneme')['id']
    p=dict(version=8,name='Parça',model=dict(stock=dict(type='rect',t=5,w=10,h=20,r=0),features=[]))
    self.v=v;self.p=p;self.i=api('add',vault=v,title='Levha',project=p,rev='A')['id']
 def tearDown(self):self.assertFalse(server.App.listDocuments())
 def test_archive(self):
    i=self.i
    lock=api('checkout',id=i,seq=1)['token']
    with self.assertRaises(ValueError):api('checkout',id=i)
    with self.assertRaises(ValueError):api('stage',id=i,head=1,stage='review')
    with self.assertRaises(ValueError):api('checkin',id=i,head=1,token='no',rev='B',project=self.p)
    update=deepcopy(self.p)
    update['model']['stock']['t']=7
    update['metadata']=dict(number='A14')
    with self.assertRaises(ValueError):api('checkin',id=i,head=1,token=lock,rev='A',project=update)
    self.assertEqual(api('checkin',id=i,head=1,token=lock,rev='B',project=update)['head'],2)
    self.assertEqual(api('get',id=i,seq=1)['project'],self.p)
    self.assertEqual(api('get',id=i)['project'],update)
    with self.assertRaises(ValueError):api('checkout',id=i,seq=1)
    out=api('compare',id=i,a=1,b=2)
    self.assertEqual(out['volume'],400)
    self.assertEqual(out['features'],dict(stock='Değişti'))
    self.assertEqual(out['metadata']['number'],'Yeni')
    self.assertEqual(len(api('detail',id=i)['history']),2)
 def test_lock_and_flow(self):
    i=self.i
    api('checkout',id=i)
    with self.assertRaises(ValueError):api('cancel',id=i,head=1)
    api('cancel',id=i,head=1,recover=True)
    for kind in ['Sorun','Değişiklik','Görev']:api('task',id=i,head=1,text='Ölçüleri denetle',kind=kind)
    api('stage',id=i,head=1,stage='review')
    with self.assertRaises(ValueError):api('stage',id=i,head=1,stage='approved')
    for t in api('detail',id=i)['tasks']:api('done',id=i,head=1,task=t['id'])
    api('stage',id=i,head=1,stage='approved')
    with self.assertRaises(ValueError):api('checkout',id=i)
    api('stage',id=i,head=1,stage='draft')
    self.assertTrue(api('checkout',id=i)['token'])
 def test_use_and_bom(self):
    assembly=server.samples()[4]
    part=assembly['model']['components'][0]
    i=api('add',vault=self.v,title='Mil',project=dict(version=8,name='Test',model=part['model']),rev='1')['id']
    j=api('add',vault=self.v,title='Takım',project=assembly,rev='1')['id']
    self.assertEqual(api('detail',id=i)['uses'][0]['id'],j)
    self.assertEqual(len(api('detail',id=j)['summary']['bom']),2)
 def test_rollback(self):
    with self.assertRaises(ValueError):api('add',vault=self.v,title='A',rev='A',project=dict(model=dict(stock={}),version=8))
    self.assertEqual(len(api('list')['items']),1)
    with self.assertRaises(ValueError):api('create',name='Deneme')
    with self.assertRaises(ValueError):api('get',id='../')
    with self.assertRaises(ValueError):api('stage',id=self.i,head=4,stage='review')
