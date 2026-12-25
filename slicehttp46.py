"""Length-prefixed local slicer protocol. No filesystem paths cross the HTTP boundary."""
import json
import struct
import threading

import slicer46

# uint32 configuration byte count, UTF-8 JSON, binary STL.
MAX_OPTIONS = 4096
MAX_BODY = 4 + MAX_OPTIONS + 84 + 50 * 200_000
_slot = threading.Lock()


def _unpack(body):
    try:
        n, = struct.unpack_from('<I', body)
        if not 1 <= n <= MAX_OPTIONS or len(body) < 4 + n + 134:
            raise ValueError()
        options = json.loads(body[4:4+n].decode('utf-8'))
        if not isinstance(options, dict):
            raise ValueError()
        return options, body[4+n:]
    except (struct.error, ValueError, RecursionError):
        raise ValueError('Dilimleme paketi okunamadı. Modeli yeniden yükle.') from None


def serve(handler, body, dump):
    # Slicing runs separately from the single-threaded FreeCAD worker.
    if not _slot.acquire(blocking=False):
        return handler.send(409, dump({'error': 'Bir tabla zaten dilimleniyor. Bitince tekrar dene.'}))
    try:
        try:
            opts, stl = _unpack(body)
            if handler.headers.get('X-Eksen-Summary') == '1':
                # Orientation scoring has no use for the archive or the path
                # preview. The same planner is used in both cases.
                preview = slicer46.slice_stl(stl, opts, summary_only=True)
                return handler.send(200, dump(preview['stats']), 'application/json')
            result = slicer46.slice_stl(stl, opts)
            info = dump(result['stats'])
            code = result['gcode']
            project = result.get('project') or b''
            if not code:
                raise RuntimeError('Dilimleyici boş G-code döndürdü.')
            # Two little-endian byte counts avoid buffering large base64 strings.
            parts = (struct.pack('<II', len(info), len(code)), info, code, project)
        except (RuntimeError, ValueError) as exc:
            return handler.send(422, dump({'error': str(exc)[:480]}))
        except Exception:
            return handler.send(500, dump({'error': 'Dilimleme tamamlanamadı. Kurulumu ve profili kontrol et.'}))
        try:
            handler._headers(200, sum(map(len, parts)), 'application/octet-stream')
            for piece in parts:
                handler.wfile.write(piece)
        except OSError:
            handler.close_connection = True
    finally:
        _slot.release()
