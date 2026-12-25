"""Local-only protocol tests using the same handler as the launcher."""
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server  # Initialize FreeCAD before importing the standalone test dependencies.

import http.client
import io
import json
import struct
import threading
import unittest
from unittest.mock import patch
import zipfile

import slicehttp46
import slicer46


class Slice46(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        host = server.ThreadingHTTPServer(('127.0.0.1', 0), server.Handler)
        cls.http = host
        host.host = '127.0.0.1:' + str(host.server_port)
        host.prefix = '/test-slice/'
        cls.addClassCleanup(host.server_close)
        threading.Thread(target=host.serve_forever, daemon=True).start()
        cls.addClassCleanup(host.shutdown)

    def request(self, data=None, expect=200, trusted=True, mime='application/octet-stream',summary=False):
        client = http.client.HTTPConnection(self.http.host, timeout=60)
        try:
            if data is None:
                client.request('GET', self.http.prefix+'slicer46')
            else:
                origin = 'http://'+self.http.host if trusted else 'https://other.invalid'
                client.request('POST', self.http.prefix+'slice46', body=data,
                               headers={'Origin': origin, 'Content-Type': mime,'X-Eksen-Summary':str(int(summary))})
            res = client.getresponse()
            payload = res.read()
            self.assertEqual(res.status, expect, payload[:120])
            self.assertEqual(res.getheader('Cache-Control'), 'no-store')
            return payload
        finally:
            client.close()

    def test_invalid_requests_never_launch(self):
        with patch.object(slicer46, 'slice_stl') as runner:
            self.request(b'STL', 403, trusted=False)
            self.request(b'{}', 403, mime='application/json')
            self.request(b'', 413)
            self.request(b'x', 422)
            self.request(struct.pack('<I', 2)+b'[]'+bytes(136), 422)
            self.request(struct.pack('<I', 64)+bytes(136), 422)
            with slicehttp46._slot:
                self.request(b'x', 409)
            runner.assert_not_called()

    def test_framing(self):
        with patch.object(slicer46, 'status', return_value={'available':False}):
            self.assertFalse(json.loads(self.request())['available'])
        opts = server.dump({'nozzle': 0.4})
        fake = {'gcode':b'G1 X12\n', 'project':b'PK\x03\x04', 'stats':{'description':'Ölçü'}}
        with patch.object(slicer46, 'slice_stl', return_value=fake) as runner:
            out = self.request(struct.pack('<I', len(opts))+opts+bytes(134))
            runner.assert_called_once_with(bytes(134), {'nozzle': 0.4})
        n, m = struct.unpack_from('<II', out)
        self.assertEqual(json.loads(out[8:8+n]), fake['stats'])
        self.assertEqual(out[8+n:8+n+m], fake['gcode'])
        self.assertEqual(out[8+n+m:], fake['project'])

    @unittest.skipUnless(slicer46.status()['available'], 'FreeCAD NumPy and Shapely 2 required')
    def test_freecad_to_sliced_archive(self):
        import formats5
        import Part
        shape = Part.makeBox(15, 12, 3, server.App.Vector(120, 122, 0))
        stl = formats5.to_mesh(shape, 'stl', None)
        opts = server.dump({'printer':'cc', 'nozzle':0.6, 'layer':0.3})
        out = self.request(struct.pack('<I', len(opts))+opts+stl)
        n, m = struct.unpack_from('<II', out)
        meta = json.loads(out[8:8+n])
        self.assertEqual(meta['layers'], 10)
        with patch('pack47.archive', side_effect=AssertionError('Unexpected archive')):
            self.assertEqual(meta,json.loads(self.request(struct.pack('<I',len(opts))+opts+stl,summary=True)))
        with zipfile.ZipFile(io.BytesIO(out[8+n+m:])) as archive:
            self.assertEqual(out[8+n:8+n+m], archive.read('Metadata/plate_1.gcode'))


if __name__ == '__main__':
    unittest.main()
