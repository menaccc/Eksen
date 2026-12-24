"""Session-only transfer of checked CAM drafts. Never accept a path or NC text over HTTP."""
import secrets
import subprocess
import sys
import threading
from collections import OrderedDict
from pathlib import Path

import cncfiles43
from jobs import CNC_POSTS


_TK = """
import sys
import tkinter as tk
from tkinter.filedialog import askdirectory
root = tk.Tk()
root.withdraw()
root.attributes('-topmost', True)
try:
    directory = askdirectory(parent=root, mustexist=True, title='Eksen · USB veya ağ klasörünü seç')
    sys.stdout.buffer.write((directory or '').encode('utf-8'))
finally:
    root.destroy()
"""
_QT = """
import sys
try:
    from PySide6.QtWidgets import QApplication, QFileDialog
except ImportError:
    from PySide2.QtWidgets import QApplication, QFileDialog
app = QApplication([])
directory = QFileDialog.getExistingDirectory(None, 'Eksen · USB veya ağ klasörünü seç')
sys.stdout.buffer.write((directory or '').encode('utf-8'))
"""


def pick():
    # Like files9, isolate the GUI from the headless FreeCAD main thread.
    for script in (_TK, _QT):
        try:
            process = subprocess.run([sys.executable, '-I', '-B', '-c', script],
                                     stdin=subprocess.DEVNULL, capture_output=True, check=True,
                                     timeout=180, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
            return Path(process.stdout.decode('utf-8')) if process.stdout else None
        except subprocess.TimeoutExpired:
            raise ValueError('Klasör seçme süresi doldu. Yeniden dene.') from None
        except (OSError, subprocess.SubprocessError, UnicodeError):
            continue
    raise ValueError('Klasör seçilemedi. FreeCAD kurulumunu kontrol et veya taslağı indir.')


class Transfers:
    """Keep immutable server output separate from project data, bounded by size and count."""
    def __init__(self):
        self._drafts = OrderedDict()
        self._size = 0
        self._lock = threading.Lock()
        self._dialog = threading.Lock()
        self._target = None

    def offer(self, result, batch=False):
        if result.get('post') not in CNC_POSTS:
            return result
        rows = result['rows'] if batch else [result]
        programs = tuple(row['gcode'].encode('ascii') for row in rows)
        size = sum(map(len, programs))
        key = secrets.token_urlsafe(24)
        with self._lock:
            self._drafts[key] = programs
            self._size += size
            while len(self._drafts) > 8 or self._size > 40 * 1024 * 1024:
                _, expired = self._drafts.popitem(last=False)
                self._size -= sum(map(len, expired))
        result['cncTicket'] = key
        return result

    def _get(self, key):
        if not isinstance(key, str) or key not in self._drafts:
            raise ValueError('Aktarım için takım yolunu yeniden hesapla.')
        return self._drafts[key]

    def handle(self, data):
        if type(data) is not dict:
            raise ValueError('Aktarım isteği geçersiz.')
        key = data.get('ticket')
        if data.get('action') == 'pick' and set(data) == {'action', 'ticket'}:
            with self._lock:
                self._get(key)
            if not self._dialog.acquire(blocking=False):
                raise ValueError('Klasör seçme penceresi zaten açık.')
            try:
                with self._lock:
                    self._target = None
                path = pick()
                if path is None:
                    return dict(cancelled=True)
                snapshot = cncfiles43.folder(path)
                dest = secrets.token_urlsafe(24)
                with self._lock:
                    self._get(key)
                    self._target = (key, dest, snapshot)
                return dict(folder=str(path), target=dest)
            finally:
                self._dialog.release()
        if data.get('action') == 'write' and set(data) == {'action', 'ticket', 'target', 'names'}:
            names = data['names']
            with self._lock:
                programs = self._get(key)
                if not self._target or self._target[:2] != (key, data['target']):
                    raise ValueError('Bu işlem için hedef klasörü yeniden seç.')
                if type(names) is not list or len(names) != len(programs) or not all(type(n) is str for n in names):
                    raise ValueError('Dosya listesi işlem planıyla uyuşmuyor.')
                snapshot = self._target[2]
                self._target = None
            return cncfiles43.publish(snapshot, list(zip(names, programs)))
        raise ValueError('Aktarım isteği geçersiz.')
