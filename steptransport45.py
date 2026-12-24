"""Stream large STEP sources to a private snapshot. Run OCCT in an isolated process."""
from pathlib import Path
import select
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time

# Switch transport here, never reject a STEP based on this value.
STREAM_AT = 32 * 1024 * 1024
BLOCK = 2 * 1024 * 1024
STEP_ROUTES = ('step', 'step-view', 'step-part42')
_slot = threading.BoundedSemaphore(1)


def copy_exact(source, target, size, tick=None):
    if type(size) is not int or size <= 0:
        raise ValueError('STEP dosyası boş.')
    while size:
        buf = source.read(min(size, BLOCK))
        if not buf:
            raise ValueError('Dosya aktarımı yarım kaldı. Dosyayı yeniden aç.')
        target.write(buf)
        size -= len(buf)
        if tick:
            tick()


def stage(folder, stream, size, tick):
    if size <= 0:
        raise ValueError('STEP dosyası boş.')
    if shutil.disk_usage(folder).free < size + 256 * 1024 * 1024:
        raise ValueError('STEP kopyası için geçici klasörde yeterli boş alan yok. Diskte yer açıp tekrar dene.')
    with (folder / 'source.step').open('xb') as target:
        copy_exact(stream, target, size, tick)


def worker(folder, view, selected):
    # Import the main driver under its own name. FreeCAD can clear __main__.
    import server
    import exchange
    try:
        data = exchange.open_step_file(folder / 'source.step',
            lambda model: server.compute('mesh', {'model':model}, True), view, selected)
        raw = data if isinstance(data, bytes) else server.dump(data)
        (folder / 'result.bin').write_bytes(raw)
    except (ValueError, MemoryError, OSError) as exc:
        message = (str(exc)[:400] if isinstance(exc, ValueError) else
                   'STEP için bellek yetersiz.' if isinstance(exc, MemoryError) else
                   'STEP işlenirken geçici dosya yazılamadı. Disk alanını kontrol et.')
        (folder / 'error.txt').write_text(message, encoding='utf-8')
        return 1
    return 0


def run_worker(folder, view, selected, tick, connected):
    cmd = [sys.executable, '-B', '-s', str(Path(__file__).resolve()), str(folder),
           '1' if view else '0', str(selected) if selected is not None else '-']
    with subprocess.Popen(cmd, cwd=Path(__file__).resolve().parent,
                          stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                          stderr=subprocess.DEVNULL,
                          creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0)) as child:
        try:
            while True:
                try:
                    code = child.wait(timeout=1)
                    break
                except subprocess.TimeoutExpired:
                    tick()
                    if not connected():
                        raise ConnectionAbortedError('STEP isteği iptal edildi.')
        finally:
            if child.poll() is None:
                child.kill()
                child.wait()
    if code:
        error = folder / 'error.txt'
        if error.is_file():
            raise ValueError(error.read_text(encoding='utf-8')[:400])
        raise ValueError('FreeCAD montajı açamadı. Dosyayı ve kullanılabilir belleği kontrol et.')
    return folder / 'result.bin'


def serve(handler, size=None, request=None, route='step'):
    """No client path is accepted. Sources are uploads or validated picker tokens."""
    if not _slot.acquire(blocking=False):
        return handler.send(503, handler.json_error('Önceki STEP okuması sürüyor. Bitince tekrar dene.'))
    held = True
    def release():
        # Let the next selection start as soon as OCCT exits. The response file
        # belongs to this request only, so its cleanup cannot race the next read.
        nonlocal held
        if held:
            held = False
            _slot.release()
    def tick():
        handler.server.last = time.monotonic()
    def connected():
        sock = handler.connection
        return not select.select([sock], [], [], 0)[0] or bool(sock.recv(1, socket.MSG_PEEK))
    try:
        with tempfile.TemporaryDirectory(prefix='eksen-step45-') as tmp:
            folder = Path(tmp)
            view = route == 'step-view'
            selected = None
            if request is not None:
                import localfiles9
                view = request.get('viewOnly', False)
                selected = request.get('selected')
                if (type(view) is not bool or (selected is not None and
                        (type(selected) is not int or not 0 <= selected < 2**32 or view))):
                    raise ValueError('Geçersiz STEP parça seçimi.')
                with localfiles9.stream_request(request) as (source, size):
                    stage(folder, source, size, tick)
            else:
                if route == 'step-part42':
                    if size <= 4:
                        raise ValueError('STEP parçası veya dosya eksik.')
                    header = handler.rfile.read(4)
                    if len(header) != 4:
                        raise ValueError('STEP parça numarası eksik.')
                    selected = int.from_bytes(header, 'little')
                    size -= 4
                stage(folder, handler.rfile, size, tick)
            result = run_worker(folder, view, selected, tick, connected)
            release()
            with result.open('rb') as content:
                mime = ('application/octet-stream' if content.read(4) == b'ES03'
                        else 'application/json; charset=utf-8')
                content.seek(0)
                handler.send_stream(content, result.stat().st_size, mime)
    except ConnectionError:
        return
    except ValueError as e:
        release()
        handler.send(422, handler.json_error(str(e)[:400]))
    except (OSError, RuntimeError):
        release()
        handler.send(500, handler.json_error('STEP okunamadı. Dosyaya erişimi ve geçici disk alanını kontrol et.'))
    finally:
        tick()
        release()


if __name__ == '__main__':
    from steptransport45 import worker as execute
    raise SystemExit(execute(Path(sys.argv[1]), sys.argv[2] == '1',
                             None if sys.argv[3] == '-' else int(sys.argv[3])))
