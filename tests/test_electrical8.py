import sys,math,json,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server,electrical8

def call(kind,**kw):return electrical8.run(dict(action=kind,**kw))
class Electrical(unittest.TestCase):
    def test_pin_route(self):
        wire=dict(kind='wire',points=[[0,0,0],[50,0,0],[50,30,0],[50,30,40]],d=2,radius=5,extra=12)
        items=call('measure',routes=[wire,dict(wire,radius=20),dict(wire,radius=.5)])['lengths']
        self.assertAlmostEqual(items[0]['length'],100+math.pi*5)
        self.assertAlmostEqual(items[0]['cut'],112+math.pi*5)
        self.assertTrue(all('error' in a for a in items[1:]))
        self.assertRaises(ValueError,call,'measure',routes=[wire]*129)
    def test_ecad(self):
        data='\ufeffRef,Val,Package,PosX,PosY,Rot,Side\n"R1","4k7","R_0603",25,10,90,top\nC1,cap,0805,15,10,-90,bottom'
        board=call('read',text=data)
        self.assertEqual(board['estimated'],['w','h','d'])
        self.assertEqual(board['items'][0]['part'],'R_0603')
        self.assertEqual(board['items'][1]['angle'],-90)
        result=call('board',layout=dict(w=40,h=25,t=1.6,items=board['items']))
        mesh=server.compute('mesh',result,True)['mesh']
        self.assertEqual(mesh['clashes'],[])
        self.assertAlmostEqual(mesh['volume'],1648)
        self.assertAlmostEqual(mesh['bounds'][0][2],-3.6)
        self.assertAlmostEqual(mesh['bounds'][1][2],2)
        self.assertRaises(ValueError,call,'read',text=data+'\nC1,cap,0805,16,10,90,top')
    def test_panel(self):
        items=call('read',text='Ref;X;Y;Width;Length;Height;Rotation\nKT1;35,5;20;15;5;8;90')['items']
        result=call('panel',layout=dict(w=40,h=40,t=3,items=items))
        self.assertAlmostEqual(result['model']['components'][1]['position'][0],35.5)
        self.assertRaises(ValueError,call,'panel',layout=dict(w=37,h=40,t=3,items=items))
        self.assertRaises(ValueError,call,'read',text='Ref;X;Y\nU1;NaN;3')
        self.assertRaises(ValueError,call,'read',text='abc')
        self.assertRaises(ValueError,call,'board',layout=dict(w=35,h=20,t=2,items=[dict(items[0],ref='R'+str(v)) for v in range(20)]))
    def test_project_endpoint(self):
        response=json.loads(server.compute('electrical8',dict(action='read',text='Ref;X;Y\nR1;5;5')))
        self.assertEqual(response['items'][0]['x'],5)
