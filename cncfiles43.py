"""Publish verified CAM drafts in a folder chosen by the local operator.

Publication is atomic per name. Never undo a published file or replace a target,
even if the network disconnects before the final read-back.
"""
from dataclasses import dataclass
import errno
import os
from pathlib import Path
import re
import secrets
import stat


_NAME = re.compile(r"[A-Za-z0-9_-]{1,48}\.cnc")
_DEVICE = re.compile(r"(CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])", re.I)


@dataclass(frozen=True)
class _Folder:
    path: Path
    identity: tuple


def _plain(info, kind):
    attrs = getattr(info, "st_file_attributes", 0)
    return kind(info.st_mode) and not (attrs & stat.FILE_ATTRIBUTE_REPARSE_POINT)


def _identity(info):
    return info.st_dev, info.st_ino, getattr(info, "st_birthtime_ns", None)


def folder(path: Path):
    """Remember the selected directory, not just a potentially reused drive letter."""
    if not isinstance(path, Path) or not path.is_absolute() or ".." in path.parts:
        raise ValueError("Geçerli bir hedef klasör seç.")
    try:
        # lstat each component before walking through it, including a UNC share root.
        for part in (*reversed(path.parents), path):
            info = part.lstat()
            if not _plain(info, stat.S_ISDIR):
                raise ValueError("Hedef gerçek bir klasör olmalı. Bağlantı içermeyen bir yol seç.")
    except OSError as exc:
        raise ValueError("Hedef klasöre erişilemiyor. USB veya ağ bağlantısını kontrol et.") from exc
    if not info.st_dev and not info.st_ino:
        raise ValueError("Hedef klasörün kimliği doğrulanamadı.")
    return _Folder(path, _identity(info))


def _check(dest):
    if not isinstance(dest, _Folder) or folder(dest.path) != dest:
        raise ValueError("Hedef klasör veya sürücü değişti. Klasörü tekrar seç.")


def _preflight(dest, files):
    if not isinstance(files, list) or not files:
        raise ValueError("Aktarılacak program yok.")
    names = {}
    for row in files:
        if not isinstance(row, (list, tuple)) or len(row) != 2:
            raise ValueError("Geçersiz aktarım kaydı.")
        name, data = row
        if not isinstance(name, str) or not _NAME.fullmatch(name) or _DEVICE.fullmatch(name[:-4]):
            raise ValueError("Geçersiz .cnc dosya adı. 1–48 harf, rakam, alt çizgi veya tire kullan.")
        if not isinstance(data, bytes) or not data:
            raise ValueError(f"{name} için program verisi yok.")
        if name.casefold() in names:
            raise ValueError(f"{name} aktarım listesinde birden çok kez geçiyor.")
        names[name.casefold()] = name
    _check(dest)
    with os.scandir(dest.path) as entries:
        for item in entries:
            match = names.get(item.name.casefold())
            if match:
                raise ValueError(f"{match} hedefte zaten var. Yeni bir ad seç.")


def _verify(path, data, expected=None):
    info = path.lstat()
    if not _plain(info, stat.S_ISREG) or (expected is not None and _identity(info) != expected):
        raise ValueError("Dosya aktarım sırasında değişti.")
    with path.open("rb") as stream:
        if (not os.path.samestat(info, os.fstat(stream.fileno()))
                or stream.read(len(data) + 1) != data
                or not os.path.samestat(info, path.lstat())):
            raise ValueError("Geri okunan dosya programla eşleşmedi.")


def _commit(source, target):
    if os.name == "nt":
        os.rename(source, target)  # Windows refuses an existing destination.
    else:
        os.link(source, target, follow_symlinks=False)  # POSIX rename would overwrite.


def _detail(exc):
    if isinstance(exc, ValueError):
        return str(exc)
    if isinstance(exc, FileExistsError):
        return "Hedefte aynı adla bir dosya oluştu. Üzerine yazılmadı."
    if isinstance(exc, PermissionError):
        return "Klasörün okuma ve yazma izinlerini kontrol et."
    if exc.errno == errno.ENOSPC:
        return "Hedefte yeterli boş alan yok."
    return "Dosya işlemi tamamlanamadı. USB veya ağ bağlantısını kontrol et."


def publish(snapshot, files):
    """Return only verified names in written. Report ambiguous and partial writes."""
    written, pending, staged = [], {}, []
    error = current = uncertain = ""
    try:
        _preflight(snapshot, files)
        for current, data in files:
            _check(snapshot)
            tmp = snapshot.path / (".eksen-" + secrets.token_hex(12) + ".tmp")
            with tmp.open("xb") as stream:
                pending[tmp] = None
                pending[tmp] = _identity(os.fstat(stream.fileno()))
                stream.write(data)
                stream.flush()
                os.fsync(stream.fileno())
            if len(files) > 1:
                # Check the full batch before making the first draft visible.
                _check(snapshot)
                _verify(tmp, data, pending[tmp])
            staged.append((tmp, current, data))

        for tmp, current, data in staged:
            _check(snapshot)
            _verify(tmp, data, pending[tmp])
            target = snapshot.path / current
            uncertain = current  # An SMB disconnect can hide a successful rename.
            try:
                _commit(tmp, target)
            except FileExistsError:
                uncertain = ""
                raise
            if os.name == "nt":
                del pending[tmp]
            _check(snapshot)
            _verify(target, data)
            _check(snapshot)
            written.append(current)
            uncertain = ""
    except (OSError, ValueError) as exc:
        error = (f"{current} · " if current else "") + _detail(exc)
        if uncertain:
            error += f" {uncertain} doğrulanamadı, hedefte kalmış olabilir. Dosyayı kontrol et."
    finally:
        leftovers = []
        for tmp, expected in pending.items():
            try:
                _check(snapshot)
                info = tmp.lstat()
                if not _plain(info, stat.S_ISREG) or _identity(info) != expected:
                    raise ValueError("Geçici dosyanın kimliği değişti.")
                tmp.unlink()
            except FileNotFoundError:
                pass
            except (OSError, ValueError):
                leftovers.append(tmp.name)
        if leftovers:
            error = (error + " Geçici dosya kalmış olabilir · " + ", ".join(leftovers)).strip()
    return {"written": written, "error": error}
