"""File-backed recent documents. Paths come exclusively from an OS file chooser."""
from contextlib import closing, contextmanager
import os
from pathlib import Path
import secrets
import sqlite3
import stat
import subprocess
import sys
import time

import documents

LIMITS = {'eksen': 32, 'json': 32, 'dxf': 1, 'step': None, 'stp': None, **{
    ext: 128 for ext in ('iges', 'igs', 'brep', 'brp', 'stl')}}
_session = {}
_TK = """
import sys, tkinter as tk
from tkinter.filedialog import askopenfilename
root = tk.Tk()
root.withdraw()
root.attributes('-topmost', True)
name = askopenfilename(parent=root, title='Eksen · Dosya aç',
    filetypes=[('Eksen / CAD', sys.argv[1].split(';')), ('Tümü', '*')])
root.destroy()
sys.stdout.buffer.write(name.encode('utf-8'))
"""
_WIN = """
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$picker = New-Object System.Windows.Forms.OpenFileDialog
$picker.Filter = 'Eksen / CAD|@FILTER@'
$picker.DereferenceLinks = $false
$picker.RestoreDirectory = $true
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$owner.ShowInTaskbar = $false
try {
    if ($picker.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) {
        $b = [Text.Encoding]::UTF8.GetBytes($picker.FileName)
        [Console]::OpenStandardOutput().Write($b,0,$b.Length)
    }
} finally { $owner.Dispose(); $picker.Dispose() }
"""


def pick():
    """A dedicated process owns the dialog and returns UTF-8 or empty bytes."""
    mask = ';'.join('*.' + x for x in LIMITS)
    commands = [[sys.executable, '-I', '-B', '-c', _TK, mask]]
    if os.name == 'nt':
        ps = Path(os.environ['SystemRoot']) / 'System32/WindowsPowerShell/v1.0/powershell.exe'
        commands.insert(0, [str(ps), '-NoProfile', '-NonInteractive', '-STA',
                            '-Command', _WIN.replace('@FILTER@', mask)])
    for cmd in commands:
        try:
            output = subprocess.run(cmd, stdin=subprocess.DEVNULL, capture_output=True,
                                    timeout=140, check=True)
            return output.stdout.decode('utf-8') or None
        except subprocess.TimeoutExpired:
            return None
        except (OSError, subprocess.SubprocessError, UnicodeError):
            pass
    raise ValueError('Sistem dosya seçicisi açılamadı. Tarayıcıdan Aç ile dosya seç.')


def _inspect(path):
    ext = path.suffix[1:].lower()
    if ext not in LIMITS or not path.is_absolute():
        raise ValueError('Desteklenmeyen dosya biçimi.')
    limit = LIMITS[ext]
    stat0 = path.lstat()
    if not stat.S_ISREG(stat0.st_mode) or path.resolve(strict=True) != path:
        raise ValueError('Dosya bağlantısı veya özel dosya açılamaz.')
    if stat0.st_size <= 0:
        raise ValueError('Dosya boş.')
    if limit is not None and stat0.st_size > limit * 1048576:
        raise ValueError(f'Dosya {limit} MB sınırını aşıyor.')
    return stat0


@contextmanager
def _opened(path):
    before = _inspect(path)
    flags = os.O_RDONLY | getattr(os, 'O_BINARY', 0) | getattr(os, 'O_NOFOLLOW', 0)
    flags |= getattr(os, 'O_NONBLOCK', 0)
    with os.fdopen(os.open(path, flags), 'rb') as stream:
        if not os.path.samestat(before, os.fstat(stream.fileno())):
            raise ValueError('Dosya değişti. Tekrar aç.')
        yield stream, before
        after = os.fstat(stream.fileno())
        if before.st_size != after.st_size or before.st_mtime_ns != after.st_mtime_ns:
            raise ValueError('Dosya okunurken değişti. Tekrar aç.')

def _read(path):
    with _opened(path) as (stream, before):
        buf = stream.read(before.st_size + 1)
        if len(buf) != before.st_size:
            raise ValueError('Dosya okunurken değişti. Tekrar aç.')
        return buf

@contextmanager
def stream_request(data):
    """Only OS picker / recent-list tokens can address local files, never client paths."""
    op = data.get('op')
    fields = {'op','id'}
    if op == 'step':
        fields.update(('selected','size','modified','viewOnly'))
    token = data.get('id')
    if (op not in ('step','bytes') or set(data) - fields or
            not isinstance(token,str) or not documents.TOKEN.fullmatch(token)):
        raise ValueError('Geçersiz dosya isteği.')
    path = _path(token)
    if op == 'step' and path.suffix.lower() not in ('.step','.stp'):
        raise ValueError('STEP veya STP dosyası seç.')
    with _opened(path) as (stream, info):
        for key, value in [('size',info.st_size), ('modified',info.st_mtime_ns // 1_000_000)]:
            if key in data and (type(data[key]) is not int or data[key] != value):
                raise ValueError('Dosya değişti. Parçayı seçmeden önce montajı tekrar aç.')
        yield stream, info.st_size


def _info(token, path, ts):
    row = dict(id=token, name=path.name, path=str(path), timestamp=ts,
               unavailable=True, size=0, modified=0)
    try:
        info = _inspect(path)
        row.update(size=info.st_size, modified=info.st_mtime_ns // 1000000, unavailable=False)
    except (ValueError, OSError, RuntimeError):
        pass
    return row


def _history(op, token=None, path=None):
    dbfile = documents.ROOT / 'sources.sqlite3'
    if documents.ROOT.is_symlink() or dbfile.is_symlink() or (dbfile.exists() and not dbfile.is_file()):
        raise ValueError('Yerel listeye erişilemiyor.')
    if not dbfile.exists() and op != 'remember':
        return []
    if not dbfile.exists():
        dbfile.touch(mode=0o600, exist_ok=True)
    with closing(sqlite3.connect(dbfile, timeout=5)) as db, db:
        db.execute("PRAGMA secure_delete=ON")
        db.execute("CREATE TABLE IF NOT EXISTS recent (seq INTEGER PRIMARY KEY, "
                   "token TEXT UNIQUE, path TEXT, key TEXT UNIQUE, stamp INTEGER)")
        if op == 'remember':
            db.execute("INSERT OR REPLACE INTO recent(token,path,key,stamp) VALUES (?,?,?,?)",
                       (token, str(path), os.path.normcase(path), time.time_ns() // 1000000))
            db.execute("DELETE FROM recent WHERE seq NOT IN (SELECT seq FROM recent ORDER BY seq DESC LIMIT 32)")
        elif op == 'clear':
            db.execute('DELETE FROM recent')
        elif op == 'forget':
            db.execute('DELETE FROM recent WHERE token=?', (token,))
        return db.execute('SELECT token,path,stamp FROM recent ORDER BY seq DESC').fetchall()


def _path(token):
    if token not in _session:
        for key, source, _ in _history('list'):
            if key == token:
                _session[key] = Path(source)
                break
    if token not in _session:
        raise ValueError('Belge listede yok. Dosyayı tekrar seç.')
    return _session[token]


def handle(data):
    if not isinstance(data, dict) or set(data) - {'op', 'id'}:
        raise ValueError('Geçersiz dosya isteği.')
    op, token = data.get('op'), data.get('id')
    if op not in ('pick', 'bytes', 'info', 'list', 'remember', 'forget', 'clear'):
        raise ValueError('Geçersiz dosya işlemi.')
    if op in ('bytes', 'info', 'remember', 'forget'):
        if not isinstance(token, str) or not documents.TOKEN.fullmatch(token):
            raise ValueError('Geçersiz dosya kimliği.')
    try:
        if op == 'pick':
            source = pick()
            if not source:
                return dict(cancelled=True)
            path = Path(source)
            _inspect(path)
            token = next((k for k, p in _session.items() if p == path), None) or secrets.token_hex(16)
            _session[token] = path
            return _info(token, path, time.time_ns() // 1000000)
        if op == 'bytes':
            return _read(_path(token))
        if op == 'info':
            return _info(token, _path(token), time.time_ns() // 1000000)
        path = None
        if op == 'remember':
            path = _path(token)
            _inspect(path)
            if not documents.handle(dict(op='list'))['remember']:
                op = 'list'
        entries = _history(op, token, path)
        return dict(items=[_info(k, Path(p), t) for k, p, t in entries])
    except (OSError, sqlite3.Error, RuntimeError) as e:
        raise ValueError('Dosyaya veya geçmişe erişilemedi. Dosya taşınmış olabilir.') from e
