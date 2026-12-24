"""Versioned trial notes, isolated from project state and from browser ports."""
from contextlib import closing
import json
import re
import sqlite3
import documents


def validate(rows):
    if type(rows) is not dict or len(rows) > 1600:
        raise ValueError("Deneme listesi geçersiz.")
    for code, item in rows.items():
        if (not re.fullmatch(r"[A-Z]{3}-[0-9]{3}", code) or type(item) is not dict
                or set(item) != {"state", "note"} or item["state"] not in ("ok", "fail", "missing", "note")
                or type(item["note"]) is not str or len(item["note"]) > 2000 or "\x00" in item["note"]):
            raise ValueError("Deneme kaydı geçersiz. Notlar en çok 2.000 karakter olabilir.")
    return rows


def run(data):
    if type(data) is not dict or data.get('op') not in ('read', 'write'):
        raise ValueError("Deneme işlemi geçersiz.")
    root = documents.ROOT
    if root.is_symlink() or (root.exists() and not root.is_dir()):
        raise ValueError("Kayıt dizini kullanılamıyor.")
    path = root / 'trial.sqlite3'
    for suffix in ('', '-journal', '-shm', '-wal'):
        f = root / (path.name + suffix)
        if f.is_symlink() or (f.exists() and (not f.is_file() or f.stat().st_nlink != 1)):
            raise ValueError("Kayıt dosyası geçersiz.")
    write = data['op'] == 'write'
    if write:
        raw = json.dumps(validate(data.get("items")), ensure_ascii=False)
        if type(data.get('revision')) is not int:
            raise ValueError("Liste sürümü eksik.")
    if not path.exists() and not write:
        return dict(revision=0, items={})
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    try:
        with closing(sqlite3.connect(path, timeout=5)) as db, db:
            db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            db.execute("CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, rev INTEGER, items TEXT)")
            row = db.execute("SELECT rev, items FROM notes WHERE id=1").fetchone()
            rev, old = row or (0, '{}')
            if not write:
                return dict(revision=rev, items=validate(json.loads(old)))
            if data["revision"] != rev:
                raise ValueError("Liste başka pencerede değişti. Listeyi kapatıp yeniden aç.")
            db.execute("INSERT OR REPLACE INTO notes VALUES (1,?,?)", (rev + 1, raw))
            return dict(revision=rev + 1)
    except sqlite3.Error as exc:
        raise ValueError("Deneme listesi okunamadı veya kaydedilemedi.") from exc
