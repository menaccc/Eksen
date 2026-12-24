"""Private Eksen templates and optional snapshots. Only the profile store is used."""
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import time
from contextlib import closing

ROOT = Path.home() / ".eksen"
LIMIT = 64 * 1024 * 1024
MAX_FILE = 32 * 1024 * 1024
MAX_TEMPLATES = 12
MAX_RECENT = 8
KINDS = ("recent", "template", "recovery")
TOKEN = re.compile(r"[a-f0-9]{32}")


def _create_store():
    if ROOT.is_symlink():
        raise ValueError("Yerel belge klasörü bir bağlantı olamaz.")
    ROOT.mkdir(mode=0o700, exist_ok=True)
    file = ROOT / 'documents.sqlite3'
    if file.is_symlink() or (file.exists() and not file.is_file()):
        raise ValueError("Yerel belge deposuna erişilemiyor.")
    file.touch(mode=0o600, exist_ok=True)
    return sqlite3.connect(file, timeout=5)


def _trim(db, kind, count):
    used = 0
    rows = db.execute("SELECT id,length(payload) FROM snapshots WHERE kind=? ORDER BY id DESC", (kind,))
    for i, (key, size) in enumerate(rows.fetchall()):
        used += size
        if used > LIMIT or i >= count:
            db.execute("DELETE FROM snapshots WHERE id=?", (key,))


def _list(db):
    remember, backups = db.execute("SELECT remember,backups FROM options WHERE id=1").fetchone()
    rows = db.execute("SELECT id,kind,name,updated,length(payload),active FROM snapshots ORDER BY id DESC")
    return {"remember": bool(remember), "backups": backups,
            "items": [{"id": k, "kind": kind, "name": name, "time": ts, "size": n,
                       "pending": bool(active)} for k,kind,name,ts,n,active in rows]}


def _write(db, data, kind):
    name = data.get("name")
    project = data.get("project")
    if (not isinstance(name, str) or not name.strip() or len(name) > 64 or
            any(ord(c) < 32 for c in name)):
        raise ValueError("1–64 karakterlik bir ad gir.")
    if (not isinstance(project, dict) or not isinstance(project.get('model'), dict) or
            not project['model'] or project.get('version') not in (1, 2, 3, 4, 5, 6, 7, 8)):
        raise ValueError("Geçerli bir Eksen projesi gerekli.")
    name = name.strip()
    remember, backups = db.execute("SELECT remember,backups FROM options WHERE id=1").fetchone()
    if (kind == 'recent' and not remember) or (kind == 'recovery' and not backups):
        return
    payload = json.dumps(project, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode()
    if len(payload) > MAX_FILE:
        raise ValueError("Yerel kopya 32 MB sınırını aşıyor.")
    digest = hashlib.sha256(payload).hexdigest()
    token = ''
    if kind == "template":
        rows = db.execute("SELECT name,length(payload) FROM snapshots WHERE kind='template'").fetchall()
        if any(row[0].casefold() == name.casefold() for row in rows):
            raise ValueError("Bu şablon adı kullanılıyor.")
        if len(rows) >= MAX_TEMPLATES or sum(row[1] for row in rows) + len(payload) > LIMIT:
            raise ValueError("Şablon sınırı 12 kayıt ve toplam 64 MB. Önce bir şablon sil.")
    elif kind == "recent":
        db.execute("DELETE FROM snapshots WHERE kind='recent' AND digest=?", (digest,))
    else:
        token = _token(data)
        # Only the latest unsaved snapshot in a tab should prompt on startup.
        db.execute("UPDATE snapshots SET active=0 WHERE token=? AND active=1", (token,))
        db.execute("DELETE FROM snapshots WHERE token=? AND digest=?", (token, digest))
    db.execute("INSERT INTO snapshots(kind,name,updated,payload,digest,token,active) VALUES (?,?,?,?,?,?,?)",
               (kind, name, int(time.time() * 1000), payload, digest, token, int(kind == "recovery")))
    if kind != "template":
        _trim(db, kind, MAX_RECENT if kind == "recent" else backups)


def _token(data):
    value = data.get("token")
    if not isinstance(value, str) or not TOKEN.fullmatch(value):
        raise ValueError("Geçersiz belge kimliği.")
    return value


def _handle(db, data):
    op, kind = data.get("op"), data.get("kind")
    if op in ("read", "clear", "write", "delete") and kind not in KINDS:
        raise ValueError("Geçersiz kayıt grubu.")
    if op in ("read", "delete", "dismiss"):
        key = data.get("id")
        if type(key) is not int or not 1 <= key < 2**63:
            raise ValueError("Geçersiz kayıt numarası.")
        if op == "dismiss":
            db.execute("UPDATE snapshots SET active=0 WHERE id=? AND kind='recovery'", (key,))
        elif op == "read":
            row = db.execute("SELECT payload FROM snapshots WHERE kind=? AND id=?", (kind, key)).fetchone()
            if not row:
                raise ValueError("Bu yerel kopya artık yok.")
            return {"project": json.loads(row[0])}
        else:
            db.execute("DELETE FROM snapshots WHERE kind=? AND id=?", (kind, key))
    elif op == "settings":
        remember, n = data.get("remember"), data.get("backups")
        if type(remember) is not bool or type(n) is not int or not 0 <= n <= 10:
            raise ValueError("Yedek sayısı 0–10 arasında olmalı.")
        db.execute("UPDATE options SET remember=?,backups=? WHERE id=1", (int(remember), n))
        # Disabling writes does not purge stored snapshots.
        if n:
            _trim(db, "recovery", n)
    elif op == "clear":
        db.execute("DELETE FROM snapshots WHERE kind=?", (kind,))
    elif op == "saved":
        db.execute("UPDATE snapshots SET active=0 WHERE token=?", (_token(data),))
    elif op == "write":
        _write(db, data, kind)
    elif op != "list":
        raise ValueError("Geçersiz belge işlemi.")
    return _list(db)


def handle(data):
    if not isinstance(data, dict):
        raise ValueError("Belge isteği geçersiz.")
    if data.get("op") == "list" and not (ROOT / "documents.sqlite3").exists():
        return {"remember": False, "backups": 0, "items": []}
    try:
        with closing(_create_store()) as db, db:
            db.execute("PRAGMA secure_delete = ON")
            db.execute("CREATE TABLE IF NOT EXISTS options (id INTEGER PRIMARY KEY, remember INTEGER, backups INTEGER)")
            db.execute("CREATE TABLE IF NOT EXISTS snapshots (id INTEGER PRIMARY KEY AUTOINCREMENT, "
                       "kind TEXT,name TEXT,updated INTEGER,payload BLOB,digest TEXT,token TEXT,active INTEGER)")
            db.execute("INSERT OR IGNORE INTO options VALUES (1,0,0)")
            return _handle(db, data)
    except (sqlite3.Error, OSError) as e:
        raise ValueError("Yerel belge deposu açılamadı. Kullanıcı klasörünü ve disk alanını kontrol et.") from e
