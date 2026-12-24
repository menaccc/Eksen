"""Large STL viewing and explicit planar solid conversion."""
import importlib.util
import json
import math
from pathlib import Path
import struct
import sys
import unittest
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
import exchange
import stl26

HEADER = struct.Struct('<80sI')
TRI = struct.Struct('<12fH')
HAS_NUMPY = importlib.util.find_spec('numpy') is not None


def binary(records):
    # A legal binary STL can have the same prefix as the text format.
    return HEADER.pack(b'solid Eksen', len(records)//50) + records


def perforated_cube(n):
    """Subdivided square tube with a through cutout of side n / 2."""
    records = bytearray()
    a, b = n//4, 3*n//4

    def wall(axis, z, inward, start, stop, cut=False):
        def point(x, y):
            p = [x, y, z]
            return p[2-axis:] + p[:2-axis]
        for x in range(start, stop):
            for y in range(n):
                if cut and a <= x < b and a <= y < b:
                    continue
                p, q = point(x, y), point(x+1, y)
                r, s = point(x+1, y+1), point(x, y+1)
                if inward:
                    q, s = s, q
                for u, v in ((q, r), (r, s)):
                    records.extend(TRI.pack(0, 0, 0, *p, *u, *v, 0))

    # Positive orientation in the cyclic coordinates (y,z,x), (z,x,y), (x,y,z).
    for k in range(3):
        wall(k, 0, True, 0, n, k == 2)
        wall(k, n, False, 0, n, k == 2)
    wall(0, a, False, a, b)
    wall(0, b, True, a, b)
    # Rotate (z,x,y) so x is limited and z spans the tube.
    for y, inward in ((a, True), (b, False)):
        for x in range(a, b):
            for z in range(n):
                p, q = (x,y,z), (x+1,y,z)
                r, s = (x+1,y,z+1), (x,y,z+1)
                if inward:
                    q, s = s, q
                for u, v in ((q,r), (r,s)):
                    records.extend(TRI.pack(0,0,0,*p,*u,*v,0))
    return binary(records)


class STL26(unittest.TestCase):
    def view(self, raw):
        packed = server.compute('stl', raw)
        self.assertEqual(packed[:4], b'ES03')
        start = 8 + struct.unpack_from('<I', packed, 4)[0]
        self.assertEqual(start % 4, 0)
        meta = json.loads(packed[8:start])
        self.assertEqual(meta['format'], 'stl')
        self.assertTrue(meta['reference'])
        self.assertEqual(meta['parts'][0]['count'], meta['triangles']*3)
        self.assertEqual(meta['triangles']*36, len(packed)-start)
        return meta, memoryview(packed)[start:]

    def test_binary_stride_normals_and_last_triangle(self):
        tri = TRI.pack(0,0,1, -10,5,3, 1,3,0, 20,3,0, 65535)
        last = TRI.pack(1,0,0, 5,6,7, 9,0,-7, 9,9,10, 0)
        raw = binary(tri*100_000 + last)
        with mock.patch.object(stl26, '_small', side_effect=AssertionError), \
                mock.patch.object(stl26, '_planar', side_effect=AssertionError):
            meta, data = self.view(raw)
        self.assertEqual(meta['triangles'], 100001)
        self.assertEqual(meta['bounds'], [[-10,0,-7],[20,9,10]])
        self.assertEqual(meta['canConvert'], HAS_NUMPY)
        self.assertEqual(data[:36], tri[12:48])
        self.assertEqual(data[-36:], last[12:48])

    def test_ascii_multiple_solids_and_open_mesh(self):
        tri = (b' facet normal 0 0 1\r\n  outer loop\r\n'
               b' vertex -2.5e1 0 5\n vertex 0 0 5\n vertex 0 2.5 5\n'
               b' endloop\n endfacet\r\n')
        small = b'solid one\r\n' + tri + b'endsolid one\r\n'
        meta, _ = self.view(small)
        self.assertEqual(meta['triangles'], 1)
        meta, pts = self.view(b'\xef\xbb\xbf' + small + b'SOLID two\n' + tri*30000 + b'ENDSOLID two\n')
        self.assertEqual(meta['triangles'], 30001)
        self.assertEqual(meta['bounds'], [[-25,0,5],[0,2.5,5]])
        self.assertEqual(pts[:36], pts[-36:])

    @unittest.skipUnless(HAS_NUMPY, 'Optional dense-to-solid conversion requires NumPy')
    def test_dense_tube_becomes_ten_faces_with_hole_preserved(self):
        n = 52
        raw = perforated_cube(n)
        meta, _ = self.view(raw)
        self.assertTrue(meta['canConvert'])
        self.assertEqual(meta['triangles'], 15*n*n)
        result = json.loads(server.compute('stl-solid', raw))
        self.assertEqual(result['model']['exchange']['source'], 'stl')
        self.assertEqual(len(result['mesh']['planes']), 10)
        self.assertAlmostEqual(result['mesh']['volume'], .75*n**3)
        rebuilt = json.loads(server.compute('mesh', {'model':result['model']}))
        self.assertAlmostEqual(rebuilt['mesh']['volume'], .75*n**3)

    @unittest.skipUnless(HAS_NUMPY, 'Optional dense-to-solid conversion requires NumPy')
    def test_hole_in_shell_cannot_silently_be_filled(self):
        raw = binary(perforated_cube(52)[84:-50])
        self.view(raw)
        with self.assertRaisesRegex(ValueError, 'kapalı'):
            server.compute('stl-solid', raw)

    def test_invalid_coordinates_truncated_files_and_upload_limit(self):
        tri = TRI.pack(0,0,1,0,0,0,1,0,0,0,1,0,0)
        bad = TRI.pack(0,0,1,0,0,0,math.nan,0,0,0,1,0,0)
        for raw in [binary(b''), binary(tri)[:-2], binary(tri*30000+bad),
                    b'solid bad\nfacet normal 0 0 0\nendsolid\n']:
            with self.assertRaises(ValueError):
                server.compute('stl', raw)
        with mock.patch.object(exchange, 'MAX_BINARY', 100):
            with self.assertRaisesRegex(ValueError, '128 MB'):
                server.compute('stl', binary(tri))

    def test_conversion_budget_never_blocks_viewing(self):
        tri = TRI.pack(0,0,1,0,0,0,1,0,0,0,1,0,0)
        raw = binary(tri*30001)
        with mock.patch.object(stl26, '_CONVERT', 30000):
            meta, _ = self.view(raw)
            self.assertFalse(meta['canConvert'])
            with self.assertRaisesRegex(ValueError, '500.000'):
                server.compute('stl-solid', raw)
