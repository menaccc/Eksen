"""STEP preview extraction uses original geometry and bounded edit complexity."""
import json
from pathlib import Path
import struct
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
import exchange
import Part

def source(shape):
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / 'scene.stp'
        shape.exportStep(str(path))
        return path.read_bytes()

def pick(raw, index):
    return json.loads(server.compute('step-part42', struct.pack('<I', index)+raw))

class Step42(unittest.TestCase):
    def test_267_disjoint_boxes_editable(self):
        boxes = [Part.makeBox(10,10,10, server.App.Vector(i%20*15,i//20*15,0))
                 for i in range(267)]
        model = json.loads(server.compute('step', source(Part.makeCompound(boxes))))
        self.assertEqual(len(model['model']['components']),267)
        self.assertEqual(len(model['mesh']['edges']),3204)
        self.assertAlmostEqual(model['mesh']['volume'],267000)
        self.assertTrue(all('brep' in c['model']['exchange'] for c in model['model']['components']))

    def test_preview_selects_exact_world_occurrence_and_preserves_placement(self):
        cyl = Part.makeCylinder(2,7,server.App.Vector(15,3,-8),server.App.Vector(1,0,0))
        raw = source(Part.makeCompound([Part.makeBox(1,1,1),cyl]))
        with patch.object(exchange,'MAX_EDGES',10):
            payload = server.compute('step',raw)
        self.assertEqual(payload[:4],b'ES03')
        rows = json.loads(payload[8:8+int.from_bytes(payload[4:8],'little')])['parts']
        row = max(rows,key=lambda p:p['volume'])
        self.assertTrue(row['solid'])
        result = pick(raw,row['id'])
        self.assertIn('brep',result['model']['exchange'])
        self.assertAlmostEqual(result['mesh']['volume'],cyl.Volume)
        for a,b in zip(result['mesh']['bounds'],row['bounds']):
            for x,y in zip(a,b):
                self.assertAlmostEqual(x,y,places=5)
        with self.assertRaises(ValueError):
            pick(raw,2)
        with patch.object(exchange,'MAX_EDGES',2), self.assertRaises(ValueError):
            pick(raw,row['id'])
        with patch.object(exchange,'MAX_BREP',100), self.assertRaises(ValueError):
            pick(raw,row['id'])
        with patch.object(exchange,'MAX_TRIANGLES',1), self.assertRaises(ValueError):
            pick(raw,row['id'])

    def test_single_and_aggregate_limits(self):
        from stepio import Component
        box = Component('box','',Part.makeBox(1,1,1))
        cyl = Component('cylinder','',Part.makeCylinder(3,1))
        with patch.object(exchange,'MAX_EDGES',12):
            self.assertTrue(exchange._within_edge_budget([box]*2))
            self.assertFalse(exchange._within_edge_budget([box]*3))
            self.assertFalse(exchange._within_edge_budget([cyl]*5))
        with patch.object(exchange,'MAX_EDGES',11):
            self.assertFalse(exchange._within_edge_budget([box]))

    def test_no_surface_or_invalid_input_as_solid(self):
        plane = source(Part.makePlane(1,1))
        for data in (b'',b'\0'*4,plane,plane.replace(b'DATA;',b'DATA;\n#314159=DOCUMENT_FILE();',1)):
            with self.assertRaises(ValueError):
                pick(data,0)
        self.assertEqual(set(server.App.listDocuments()),set())

if __name__ == '__main__':
    unittest.main()
