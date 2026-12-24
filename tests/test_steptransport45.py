"""HTTP import through both the disk picker and normal browser endpoints."""
import http.client
import io
import json
from pathlib import Path
import secrets
import struct
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
import localfiles9
import steptransport45 as tr
import Part


class Import45(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(tmp.cleanup)
        cls.path = Path(tmp.name).resolve() / 'Deneme.stp'
        Part.makeCompound([Part.makeBox(2, 3, 4),
            Part.makeBox(1, 1, 1, server.App.Vector(5, 0, 0))]).exportStep(str(cls.path))
        cls.raw = cls.path.read_bytes()
        cls.http = server.ThreadingHTTPServer(('127.0.0.1',0),server.Handler)
        cls.http.host = '127.0.0.1:' + str(cls.http.server_port)
        cls.http.prefix = '/' + secrets.token_urlsafe(24) + '/'
        cls.addClassCleanup(cls.http.server_close)
        threading.Thread(target=cls.http.serve_forever, daemon=True).start()
        cls.addClassCleanup(cls.http.shutdown)
        patcher = patch.object(tr, 'STREAM_AT', 1)
        patcher.start()
        cls.addClassCleanup(patcher.stop)
        selection = patch.object(localfiles9, '_session', {})
        selection.start()
        cls.addClassCleanup(selection.stop)
        with patch.object(localfiles9,'pick',return_value=str(cls.path)):
            cls.chosen = localfiles9.handle({'op':'pick'})

    def post(self, route, data, status=200, trusted=True):
        conn = http.client.HTTPConnection(self.http.host, timeout=45)
        try:
            json_data = isinstance(data, dict)
            mime = 'application/json' if json_data else 'application/octet-stream'
            conn.request('POST', self.http.prefix + route,
                body=server.dump(data) if json_data else data,
                headers={'Origin':'http://'+self.http.host if trusted else 'https://invalid.example',
                         'Content-Type':mime})
            res = conn.getresponse()
            raw = res.read()
            self.assertEqual(res.status,status,raw[:150])
            return raw if res.getheader('Content-Type')=='application/octet-stream' else json.loads(raw)
        finally:
            conn.close()

    def test_open_preview_and_edit_world_occurrence(self):
        opened = self.post('step',self.raw)
        self.assertEqual(len(opened['model']['components']),2)
        packet = self.post('step-view',self.raw)
        self.assertEqual(packet[:4],b'ES03')
        meta = json.loads(packet[8:8+int.from_bytes(packet[4:8],'little')])
        self.assertEqual(len(meta['parts']),2)
        body = self.post('step-part42',struct.pack('<I',1)+self.raw)
        self.assertAlmostEqual(body['mesh']['volume'],1)
        self.assertAlmostEqual(body['mesh']['bounds'][0][0],5)
        self.assertTrue(body['model']['exchange']['brep'])

    def test_picker_only_uses_authorized_file_and_checks_snapshot(self):
        row = self.chosen
        common = dict(id=row['id'])
        self.assertEqual(self.post('files9',dict(common,op='bytes')),self.raw)
        self.assertEqual(self.post('files9',dict(common,op='info'))['size'],len(self.raw))
        cmd = dict(common,op='step',size=row['size'],modified=row['modified'])
        self.assertEqual(self.post('files9',dict(cmd,viewOnly=True))[:4],b'ES03')
        self.assertAlmostEqual(self.post('files9',dict(cmd,selected=0))['mesh']['volume'],24)
        for invalid in [dict(path=str(self.path)),dict(id='bad'),dict(modified=0),dict(size=1),
                        dict(viewOnly=True,selected=0),dict(selected=True),dict(selected=-1)]:
            self.assertIn('error',self.post('files9',dict(cmd,**invalid),422))

    def test_bad_sources_do_not_replace_or_unlock_current_document(self):
        self.post('step',self.raw,403,False)
        for data in (b'wrong',self.raw[:-128],self.raw.replace(b'DATA;',b'DATA;\n#982=DOCUMENT_FILE();',1)):
            self.assertIn('error',self.post('step',data,422))
        self.assertIn('error',self.post('step-part42',b'abcd',422))
        self.assertIn('error',self.post('step-part42',struct.pack('<I',25)+self.raw,422))
        self.assertTrue(tr._slot.acquire(False))
        try:
            self.assertIn('error',self.post('step',self.raw,503))
        finally:
            tr._slot.release()

    def test_blocks_short_stream_and_insufficient_disk(self):
        sizes = []
        class Stream(io.BytesIO):
            def read(self,n):
                sizes.append(n)
                return super().read(n)
        raw = b'X'*(tr.BLOCK*2+1)
        tr.copy_exact(Stream(raw),io.BytesIO(),len(raw))
        self.assertEqual(sizes,[tr.BLOCK,tr.BLOCK,1])
        with self.assertRaises(ValueError):
            tr.copy_exact(io.BytesIO(b'abc'),io.BytesIO(),5)
        with self.assertRaisesRegex(ValueError,'alan'):
            tr.stage(self.path.parent,io.BytesIO(b'abc'),2**62,None)

    def test_other_limits_are_independent(self):
        with patch.object(server.exchange, 'MAX_BINARY', 4):
            for route in ('iges','brep','stl','stl-solid'):
                self.assertIn('error',self.post(route,b'12345',413))
        with patch.object(server.exchange, 'MAX_PROJECT', 4):
            self.assertIn('error',self.post('mesh',dict(model={}),413))


if __name__ == '__main__':
    unittest.main()
