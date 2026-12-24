"""Local G54 machine presets. Job-specific clamps and NC text never belong here."""
from contextlib import closing
import json
import re
import secrets
import sqlite3
import unicodedata

import audit
import documents
import controllers39
import library39

MAX_PROFILES = 64
_REQUIRED = {'name', 'post', 'xmin', 'xmax', 'ymin', 'ymax', 'zmin', 'zmax', 'rpm', 'feed', 'gap'}
_ALLOWED = _REQUIRED | {'holder', 'minRpm', 'maxTool', 'plungeMax', 'format', 'programNumber', 'toolNumber', 'catalogId', 'program39', 'extension43'}
_CONFLICT = 'Tezgâh profili değişmiş veya silinmiş. Listeyi yenileyip yeniden dene.'


def validate(cfg):
    if type(cfg) is not dict or not _REQUIRED <= cfg.keys() <= _ALLOWED:
        raise ValueError('Tezgâh profilinde eksik veya bilinmeyen alan var.')
    name = cfg['name']
    if (type(name) is not str or len(name) > 64 or not name.strip() or
            not name.isprintable() or '<' in name or '>' in name):
        raise ValueError('Tezgâh adı 1–64 karakter olmalı. < ve > işaretlerini kaldır.')
    name = unicodedata.normalize('NFC', name.strip())
    if len(name) > 64:
        raise ValueError('Tezgâh adı en fazla 64 karakter olabilir.')
    result = dict(name=name, post=audit.profile(cfg), **audit.machine_limits(cfg))
    if result['post'] == 'iso':
        if type(cfg.get('format')) is not dict:
            raise ValueError('ISO biçim ayarları eksik.')
        from posts38 import settings
        result['format'] = settings(cfg['format'])
    elif 'format' in cfg:
        raise ValueError('Özel biçim ayarları yalnızca ISO için kullanılabilir.')
    result.update(library39.extra(cfg))
    if 'extension43' in cfg:
        result['extension43'] = cfg['extension43']
    if result['post'] in controllers39.FAMILIES:
        result['programNumber'] = controllers39.program(cfg)
    if result['post'] == controllers39.heiden40.KEY:
        result['toolNumber'] = controllers39.heiden40.tool_number(cfg)
    holder = audit._holder(cfg)
    if holder is not None:
        if holder.keys() != {'diameter', 'stickout'}:
            raise ValueError('Tutucu için yalnızca çap ve takım çıkıntısı gir.')
        result['holder'] = dict(holder)
    return result


def _key(name):
    # Avoid duplicate labels for Turkish dotted and dotless i, across locales.
    return name.casefold().replace('i\u0307', 'i').replace('ı', 'i')


def _identity(uid, revision):
    if (type(uid) is not str or not re.fullmatch('[0-9a-f]{32}', uid) or
            type(revision) is not int or not 1 <= revision < 2**53):
        raise ValueError('Tezgâh profilinin kimliği veya sürümü geçersiz.')


def _path(filename='machines42.sqlite3'):
    root = documents.ROOT
    if (root.is_symlink() or getattr(root, 'is_junction', lambda: False)() or
            (root.exists() and not root.is_dir())):
        raise ValueError('Tezgâh profili klasörü geçersiz.')
    path = root / filename
    for suffix in ('', '-journal', '-shm', '-wal'):
        file = root / (path.name + suffix)
        if file.is_symlink() or (file.exists() and (not file.is_file() or file.stat().st_nlink > 1)):
            raise ValueError('Tezgâh profili dosyası geçersiz.')
    return path


def _has_preferences(db, table='cnc43'):
    return db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone() is not None


def _list(db):
    # Older releases reject unknown keys in machines.body. A preference only
    # applies to its exact revision, including when an older app edits a row.
    pref = ('(SELECT preference FROM cnc43 c WHERE c.id=m.id AND c.revision=m.revision)'
            if _has_preferences(db) else 'NULL')
    eding = ('(SELECT catalog FROM eding432 e WHERE e.id=m.id AND e.revision=m.revision)'
             if _has_preferences(db, 'eding432') else 'NULL')
    rows = db.execute(f'SELECT id,revision,label,body,{pref},{eding} FROM machines m ORDER BY label LIMIT ?',
                      (MAX_PROFILES + 1,))
    profiles = []
    for uid, revision, label, body, preference, eding_id in rows:
        _identity(uid, revision)
        if len(profiles) >= MAX_PROFILES or type(body) is not str or len(body) > 8192:
            raise ValueError('Tezgâh profili kayıtları geçersiz.')
        cfg = json.loads(body)
        if eding_id is not None:
            # An older client can edit the ISO fallback. Only reattach a matching revision.
            if (not isinstance(cfg,dict) or preference is not None or cfg.get('post')!='iso'
                    or cfg.get('format')!=library39.ISO_CNC_FORMAT or 'catalogId' in cfg
                    or not isinstance(eding_id,str)):
                raise ValueError('EdingCNC profili kaydedilen biçimle eşleşmiyor.')
            cfg.pop('format')
            cfg['post']='edingcnc'
            if eding_id:cfg['catalogId']=eding_id
        if preference is not None and isinstance(cfg, dict):
            if preference == 'cnc':
                cfg['extension43'] = 'cnc'
            elif library39.is_cnc_model(preference):
                cfg['catalogId'] = preference
            else:
                raise ValueError('Kaydedilen tezgâhın .cnc seçimi geçersiz.')
        profile = validate(cfg)
        if _key(profile['name']) != label:
            raise ValueError('Tezgâh profili adı kayıtla eşleşmiyor.')
        profiles.append(dict(id=uid, revision=revision, profile=profile))
    return profiles


def _write(db, data, profile):
    db.execute('BEGIN IMMEDIATE')
    db.execute('CREATE TABLE IF NOT EXISTS machines (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, '
               'label TEXT NOT NULL UNIQUE, body TEXT NOT NULL)')
    uid, revision = data.get('id'), data.get('revision')
    if uid is not None and _has_preferences(db):
        db.execute('DELETE FROM cnc43 WHERE id=?', (uid,))
    if uid is not None and _has_preferences(db, 'eding432'):
        db.execute('DELETE FROM eding432 WHERE id=?', (uid,))
    if data['action'] == 'delete':
        if db.execute('DELETE FROM machines WHERE id=? AND revision=?', (uid, revision)).rowcount != 1:
            raise ValueError(_CONFLICT)
        return dict(profiles=_list(db))
    label = _key(profile['name'])
    # Old clients can still load a new ISO model as a custom preset, with
    # the actual ISO formatting and limits (including any RPM floor) intact.
    legacy = dict(profile)
    preference = legacy.pop('extension43', None)
    eding_id = None
    if legacy['post']=='edingcnc':
        eding_id = legacy.pop('catalogId','')
        legacy.update(post='iso', format=library39.ISO_CNC_FORMAT)
    if library39.is_cnc_model(legacy.get('catalogId')):
        preference = legacy.pop('catalogId')
    body = json.dumps(legacy, ensure_ascii=False, allow_nan=False, separators=(',', ':'))
    if uid is None:
        if db.execute('SELECT count(*) FROM machines').fetchone()[0] >= MAX_PROFILES:
            raise ValueError(f'En fazla {MAX_PROFILES} tezgâh profili saklayabilirsin.')
        uid, revision = secrets.token_hex(16), 1
        db.execute('INSERT INTO machines(id,revision,label,body) VALUES (?,?,?,?)',
                   (uid, revision, label, body))
    else:
        updated = db.execute('UPDATE machines SET label=?,body=?,revision=revision+1 WHERE id=? AND revision=?',
                             (label, body, uid, revision))
        if updated.rowcount != 1:
            raise ValueError(_CONFLICT)
        revision += 1
    if preference:
        db.execute('CREATE TABLE IF NOT EXISTS cnc43 (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, '
                   'preference TEXT NOT NULL)')
        db.execute('INSERT INTO cnc43(id,revision,preference) VALUES (?,?,?)', (uid, revision, preference))
    if eding_id is not None:
        db.execute('CREATE TABLE IF NOT EXISTS eding432 (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, '
                   'catalog TEXT NOT NULL)')
        db.execute('INSERT INTO eding432(id,revision,catalog) VALUES (?,?,?)', (uid, revision, eding_id))
    return dict(id=uid, revision=revision, profile=profile, profiles=_list(db))


def _with_legacy(result):
    """Read both previous branches as templates. Never write either old store."""
    templates=[]
    unavailable=[]
    for filename,version in (('machines38.sqlite3','0.38–0.39'),('machines40.sqlite3','0.40–0.41')):
        try:
            path=_path(filename)
            if not path.exists():continue
            with closing(sqlite3.connect(path.resolve().as_uri()+'?mode=ro',uri=True,timeout=.5)) as db:
                db.execute('PRAGMA trusted_schema=OFF')
                db.execute('PRAGMA query_only=ON')
                for row in _list(db):
                    templates.append(dict(version=version,profile=row['profile']))
        except (OSError,sqlite3.Error,ValueError,RecursionError):
            unavailable.append(version)
    if templates:result['templates']=templates
    if unavailable:result['unavailable']=unavailable
    return result


def handle(data):
    action = data.get('action') if type(data) is dict else None
    if action=='catalog' and set(data)=={'action'}:
        return dict(rows=list(library39.catalog().values()),posts=library39.POSTS)
    if action not in ('list', 'save', 'delete', 'validate'):
        raise ValueError('Tezgâh profili işlemi geçersiz.')
    keys = {'action'}
    if action in ('save', 'validate'):
        keys.add('profile')
    if action == 'delete' or (action == 'save' and 'id' in data):
        keys.update(('id', 'revision'))
        _identity(data.get('id'), data.get('revision'))
    if data.keys() != keys:
        raise ValueError('Tezgâh profili isteği eksik veya bilinmeyen alanlar içeriyor.')
    profile = validate(data['profile']) if 'profile' in keys else None
    if action == 'validate':
        return dict(profile=profile)
    try:
        path = _path()
        if action == 'list':
            if not path.exists():
                return _with_legacy(dict(profiles=[]))
            with closing(sqlite3.connect(path.resolve().as_uri() + '?mode=ro', uri=True)) as db:
                return _with_legacy(dict(profiles=_list(db)))
        if 'id' in data and not path.exists():
            raise ValueError(_CONFLICT)
        path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        if not path.exists():
            path.touch(mode=0o600, exist_ok=True)
        with closing(sqlite3.connect(path, timeout=5)) as db, db:
            saved=_write(db, data, profile)
        return _with_legacy(saved)
    except sqlite3.IntegrityError as exc:
        raise ValueError('Bu tezgâh adı kullanılıyor. Farklı bir ad gir veya kayıtlı profili güncelle.') from exc
    except (OSError, sqlite3.Error, json.JSONDecodeError, RecursionError) as exc:
        raise ValueError('Tezgâh profilleri okunamadı veya kaydedilemedi. Kullanıcı klasörünü kontrol et.') from exc
