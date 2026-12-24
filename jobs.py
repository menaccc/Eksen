"""Ordered, independent CAM drafts for normalized Eksen 2.5D geometry.

No G-code or toolpath is trusted from a project file. Each operation is
regenerated on this request against the current server-side geometry.
"""
import csv
import io
import zipfile

import cam
import audit
import blank44
import posts38
import controllers39
import library39


MAX_ROWS = 24
MAX_MOVES = 250_000
# Only audited G-code drafts. Keep controller-bound .mpf and .h filenames intact.
CNC_POSTS = audit.CNC_OVERRIDE_POSTS | {"iso", "edingcnc"}
_NAMES = {"engrave":("Yazı kazıma","KAZIMA"),"pocket": ("Cep", "CEP"), "drill": ("Delme", "DELME"),
          "profile": ("Dış kontur", "DIS_KONTUR"), "face": ("Alın frezeleme", "ALIN"),
          "spot": ("Punta", "PUNTA"), "millbore": ("Delik frezeleme", "DELIK_FREZE"), "seat":("Silindirik havşa","KADEME"), "sink":("Konik havşa","KONIK")}
_FIELDS = ("tool", "safe", "stepdown", "rpm", "plunge")
_INFO = """EKSEN • CAM TASLAKLARI

Her NC dosyası ayrı bir işlem önizlemesidir. Dosyalar tezgâhta çalıştırılmaya hazır değildir.
NC biçimleri örnektir. Gerçek tezgâh, takım boyu telafisi ve ilk yaklaşma doğrulanmaz.
Tutucu denetimi girilen silindire, bağlama kutularına ve işlenmemiş stok sınırına dayanır.
G54, mm. X ve Y sıfırı parça merkezinde, Z sıfırı üst yüzeydedir.
Tam boy kesim nominal alt yüzeyde biter. Delme derinliği takım ucu içindir.
Cep işlemi merkezden kesen parmak freze varsayar. Dış konturda tutucu köprü yoktur.
Süre tahmini ivmelenme, kurulum ve takım değişimini içermez.
"""


def _targets(model, setup):
    op, target = setup["op"], setup["target"]
    if op=="engrave":return "Üst yüz · "+setup["mark"]+f" · {setup['skin']:g} mm"
    if op=="face":return "Üst yüz"
    if op == "profile":
        return "Parça çevresi"
    kind, label = ("hole", "Delik") if op in ("drill","spot","millbore","seat","sink") else ("pocket", "Cep")
    matching = (f for f in model["features"] if f["type"] == kind and (op!="seat" or "steps" in f) and (op!="sink" or "sink" in f))
    # Numeric identifiers prevent project strings from becoming spreadsheet formulas.
    return ", ".join(f"{label} {idx}" for idx, f in enumerate(matching, 1)
                     if target in ("all", f["id"]) or
                     (target == "matched" and abs(f["d"]-setup["tool"]) <= cam.EPS))


def _generate(model, row, cfg=None, blank=None):
    if not isinstance(row, dict) or row.get("op") not in tuple(_NAMES):
        raise ValueError("İşlem türü geçersiz.")
    op = row["op"]
    if not isinstance(row.get("target"), str) or not row["target"]:
        raise ValueError("Bir hedef seçin.")
    if op == "profile" and row["target"] != "all":
        raise ValueError("Dış kontur yalnızca parça çevresinde kullanılabilir.")
    if op != "drill" and row["target"] == "matched":
        raise ValueError("Geçerli bir cep seçin.")
    required = list(_FIELDS)
    if op in ("face","spot"):required.append("skin")
    if op not in ("drill","spot","sink"):
        required += ["feed", "allowance"]
    if op in ("pocket","face","millbore","seat"):
        required.append("stepover")
    if not all(key in row for key in required):
        raise ValueError("Takım ve işlem alanlarını doldurun.")
    return cam.checked(model, row, cfg, blank)


def _setup_note(cfg):
    post=audit.POSTS[audit.profile(cfg)]
    lines=[f'NC taslak biçimi · {post}']
    if cfg is None:
        lines.append('Yol denetimi kapalı. Hareket, devir, ilerleme, bağlama ve tutucu kontrol edilmedi.')
        return '\n'.join(lines)+'\n'
    for axis in 'xyz':
        lines.append(f"{axis.upper()} · {cfg[axis+'min']:g} … {cfg[axis+'max']:g} mm")
    lines.append(f"En yüksek devir {cfg['rpm']:g} d/dk · ilerleme {cfg['feed']:g} mm/dk · boşluk {cfg['gap']:g} mm")
    for key,title,unit in [('minRpm','En düşük devir','d/dk'),('maxTool','En büyük takım çapı','mm'),('plungeMax','En yüksek dalma','mm/dk')]:
        if key in cfg:lines.append(f"{title} {cfg[key]:g} {unit}")
    if cfg.get('post') in library39.POSTS or cfg.get('post')=='edingcnc' or 'catalogId' in cfg:
        lines.append(library39.description(cfg))
    if cfg.get('post') in controllers39.FAMILIES:
        lines.append(f"İlk program {cfg['programNumber']:04d}; her işlemde numara artar. Denetim yalnızca taslak yolunu kapsar.")
    if cfg.get('post') == controllers39.heiden40.KEY:
        lines.append(f"TNC takım tablosu {cfg['toolNumber']}; aynı takım numarası tüm taslaklarda. İş sıfırını TNC preset tablosundan doğrula.")
    fmt=posts38.options(cfg)
    if fmt:
        lines.append(f"Dosya .{cfg.get('extension43',fmt['extension'])} · {fmt['eol']} · {fmt['end']} · {fmt['maxLine']} karakter")
        if fmt['program']:lines.append(f"İlk program O{fmt['program']:04d}. Her işlem için numara bir artar.")
    elif 'extension43' in cfg:
        lines.append('Dosya .cnc · Kontrolcü biçimi korunur.')
    holder=cfg.get('holder')
    if holder:
        lines.append(f"Tutucu Ø{holder['diameter']:g} mm · en kısa çıkıntı {holder['stickout']:g} mm")
    else:lines.append('Tutucu denetimi kapalı.')
    if not cfg.get('bars'):lines.append('Bağlama bölgesi girilmedi.')
    for i,b in enumerate(cfg.get('bars',[]),1):
        lines.append(f"Bağlama {i} · X {b['xmin']:g} … {b['xmax']:g} · Y {b['ymin']:g} … {b['ymax']:g} · Üst Z {b['z']:g} mm")
    return '\n'.join(lines)+'\n'


def _snapshot(model, jobs):
    if not isinstance(model, dict) or set(model) != {"stock", "features"}:
        raise ValueError("İşlem planı yalnızca desteklenen plaka ve diskler için kullanılabilir.")
    if not isinstance(jobs, dict) or not isinstance(jobs.get("geometry"), dict):
        raise ValueError("Planın kaynak geometrisi eksik. Güncel modelle yeni plan oluşturun.")
    # Both objects should be the normalized stock and features from parts.cam_model.
    # cad.validate also checks wall clearance, overlaps, IDs and flat bottom depth.
    import counterforms
    current = counterforms.validate(model)
    saved = jobs["geometry"]
    if saved != current or counterforms.validate(saved) != current:
        raise ValueError("Planın geometrisi değişmiş. Hedefleri güncel modelle yeniden eşleştirin.")
    if not isinstance(jobs.get("rows"), list) or not 1 <= len(jobs["rows"]) <= MAX_ROWS:
        raise ValueError(f"Planda 1–{MAX_ROWS} işlem olmalı.")
    return current


def _entry(archive, name, content):
    info = zipfile.ZipInfo(name)
    info.compress_type = zipfile.ZIP_DEFLATED
    archive.writestr(info, content)


def run(model, data):
    """Return a report, one preview, separate .cnc drafts, or the original ZIP."""
    action = data.get("action") if isinstance(data, dict) else None
    if action not in ("check", "preview", "zip", "stock", "cnc43"):
        raise ValueError("Plan işlemi geçersiz.")
    current = _snapshot(model, data.get("jobs"))
    rows = data["jobs"]["rows"]
    index = data.get("index")
    if action == "preview" and (type(index) is not int or not 0 <= index < len(rows)):
        raise ValueError("Önizleme için bir işlem seçin.")
    stock = current["stock"]
    blank = blank44.validate(data.get("blank44"), stock)
    if blank != blank44.validate(data["jobs"].get("blank44"), stock):
        raise ValueError("Planın kütüğü değişmiş. Güncel kütükle işlem planını yeniden doğrula.")
    if blank and blank["top"]:
        if not isinstance(rows[0],dict) or rows[0].get("op") != "face":
            raise ValueError("Kütükte üst pay var. Alın frezelemeyi planın ilk işlemi olarak ekle.")
        # The blank controls the facing height, including old operation templates.
        rows = [dict(rows[0], skin=blank["top"]), *rows[1:]]
    cfg=data.get('audit')
    post=audit.profile(cfg)
    if action == "cnc43" and post not in CNC_POSTS:
        raise ValueError(".cnc aktarımı için Tezgâh ve bağlama bölümünden desteklenen bir G kodu profili seç.")
    if post==controllers39.heiden40.KEY and all(isinstance(r,dict) for r in rows):
        # Current format binds one physical tool number to the entire job.
        # Do not re-use that table slot for different tools across drafts.
        kind=lambda r:'mill' if r.get('op') in ('pocket','millbore','seat','profile','face','engrave') else r.get('op')
        if any(r.get('tool')!=rows[0].get('tool') or kind(r)!=kind(rows[0]) for r in rows[1:]):
            raise ValueError('TNC iş planı tek takım tablosu numarası kullanır. Farklı takımları ayrı planlara böl.')
    report = dict(rows=[], length=0., seconds=0., warnings=[], post=post)
    if blank:
        report["blank44"] = blank
        if blank["t"] - blank["top"] > stock["t"] + cam.EPS:
            report["warnings"].append("Kütüğün alt payı bu bağlamada kalır.")
    if action=="stock":report["paths"]=[]
    preview = None
    count = 0
    output = io.BytesIO()
    text = io.StringIO(newline="")
    writer = csv.writer(text, delimiter=";")
    writer.writerow(["Sıra", "NC taslağı", "İşlem", "Hedef", "Takım", "Çap (mm)", "Devir (d/dk)",
                     "İlerleme (mm/dk)", "Dalma (mm/dk)", "Paso (mm)", "Yanal adım (%)",
                     "Yan pay (mm)", "Güvenli Z (mm)", "Paso sayısı", "Kesme (mm)", "Tahmini süre (sn)", "NC taslak biçimi"])
    opened=set()
    with zipfile.ZipFile(output, "w") as archive:
        for i, row in enumerate(rows):
            if i and isinstance(row,dict) and row.get('op')=='face':
                raise ValueError("Alın frezeleme yalnızca ilk işlem olabilir.")
            try:
                toolpath = _generate(current, row, posts38.job_cfg(cfg, i), blank)
            except ValueError as error:
                raise ValueError(f"{i+1}. işlem · {error}") from None
            count += len(toolpath["moves"])
            if count > MAX_MOVES:
                raise ValueError("Plan 250.000 hareketi aşıyor. İşlemleri ayrı planlara bölün.")
            op = row["op"]
            if op in ('drill','millbore','sink','seat'):
                for f in current['features']:
                    if f['type']!='hole' or row['target'] not in ('all','matched',f['id']):continue
                    if op=='drill' and row['target']=='matched' and abs(f['d']-row['tool'])>cam.EPS:continue
                    if op in ('seat','sink'):
                        if ('steps' if op=='seat' else 'sink') in f and f['id'] not in opened:
                            raise ValueError(f"{i+1}. işlem · Havşadan önce aynı hedefte ana deliği tam çapa işleyin.")
                    elif not row.get('allowance'):opened.add(f['id'])
            title, stem = _NAMES[op]
            name = f"{i+1:02d}_{stem}_TASLAK.{toolpath.get('extension','nc')}"
            name = toolpath.get('filename', name)
            if post=='tnc39':name=f"EKS{toolpath['check39']['program']:04d}.H"
            if post=='siemens39':name=f"EKSEN{toolpath['check39']['program']:04d}.mpf"
            target = _targets(current, row)
            if op=="sink":target+=f" · {row['angle']:g} derece · düz uç {row['nose']:g} mm"
            if op=="face":target+=f" · üst stok {row['skin']:g} mm"
            if op=="spot":target+=f" · derinlik {row['skin']:g} mm"
            entry = dict(target=target, file=name,
                         **{key: toolpath[key] for key in ("length", "seconds", "passes")})
            if action == "cnc43":
                # Preserve the preview verbatim, including program number and line endings.
                entry.update(file=name.rsplit(".", 1)[0] + ".cnc", gcode=toolpath["gcode"])
            report["rows"].append(entry)
            report["length"] += toolpath["length"]
            report["seconds"] += toolpath["seconds"]
            if op == "profile" and i < len(rows)-1:
                report["warnings"].append(f"{i+1}. işlemden sonra dış kontur kesilmiş olacak. Bağlamayı kontrol edin.")
            if action=="stock":report["paths"].append(toolpath["moves"])
            if action == "preview" and index == i:
                preview = toolpath
            if action != "zip":
                continue
            # Catalog and Klartext drafts keep their already verified headers.
            code = (toolpath['gcode'] if post in (controllers39.heiden40.KEY, 'edingcnc') or post in library39.POSTS
                    else posts38.stamp(toolpath['gcode'], i+1))
            _entry(archive, name, code.encode("ascii"))
            drill = op in ("drill","spot","sink")
            writer.writerow([i+1, name, title, target, "Havşa" if op=="sink" else "Matkap" if drill else "Parmak freze",
                             row["tool"], row["rpm"], "" if drill else row["feed"], row["plunge"],
                             row["stepdown"], row["stepover"] if op in ("pocket","face","millbore","seat") else "",
                             "" if drill else row["allowance"], row["safe"], toolpath["passes"],
                             toolpath["length"], toolpath["seconds"], audit.POSTS[post]])
        if action == "zip":
            info = _INFO + f"\nParça {stock['w']:g} × {stock['h']:g} × {stock['t']:g} mm\n"
            if blank:
                info += blank44.description(blank)
            _entry(archive, "OKU.txt", info + _setup_note(cfg) + "\n".join(report["warnings"]))
            _entry(archive, "KURULUM.csv", text.getvalue().encode("utf-8-sig"))
    if action == "zip":
        return output.getvalue()
    if preview is not None:
        report["preview"] = preview
    return report
