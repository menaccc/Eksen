"""Bundled offline mill definitions. Never load machine code from a profile."""
from functools import lru_cache
from pathlib import Path
import json
import re
from urllib.parse import urlsplit

POSTS={'fanuc39':'FANUC · Freze','haas39':'Haas NGC','siemens39':'SINUMERIK · 828D / 840D','tnc39':'Heidenhain · Klartext'}
EXT={'fanuc39':'nc','haas39':'nc','siemens39':'mpf','tnc39':'H'}
# Only bundled ISO records can select this preset. Keep them separate from
# the industrial dispatch table, which routes to controller-specific posts.
ISO_CNC_FORMAT = dict(extension='cnc', eol='CRLF', end='M30', program=0,
                      sequence=0, tape=False, decimal=False, maxLine=80)


@lru_cache(maxsize=1)
def catalog():
    try:
        rows=json.loads(Path(__file__).with_name('catalog39.json').read_text(encoding='utf-8-sig'))
        data={}
        for row in rows:
            key=row['id']
            if not re.fullmatch(r'[a-z0-9][a-z0-9._-]{0,79}',key) or key in data:raise ValueError
            if row['post'] in ('iso','edingcnc'):
                if row.get('output')!='cnc':raise ValueError
            elif row['post'] not in POSTS:raise ValueError
            if not all(isinstance(row[k],str) and row[k].strip() for k in ('brand','model','controller')):raise ValueError
            for key_url in ('source','controlSource'):
                if key_url=='controlSource' and key_url not in row:continue
                url=urlsplit(row[key_url])
                if url.scheme!='https' or not url.hostname or url.username or url.password:raise ValueError
            # Control electronics alone never imply a machine envelope.
            if row.get('controllerOnly') is True:
                if row['post']!='edingcnc' or any(row[k] is not None for k in ('travel','rpm','feed')):
                    raise ValueError
            elif not isinstance(row['travel'],list) or len(row['travel'])!=3:raise ValueError
            for n in (row['travel'] or [])+[row[k] for k in ('rpm','feed') if row[k] is not None]:
                if type(n) not in (float,int) or not 0<n<=1e7:raise ValueError
            if 'minRpm' in row and (type(row['minRpm']) not in (float,int)
                                    or not 0<row['minRpm']<=row['rpm']):raise ValueError
            data[key]=row
        if not data:raise ValueError
        return data
    except (TypeError,KeyError,OSError,ValueError) as e:
        raise ValueError('Tezgâh kütüphanesi okunamadı. catalog39.json dosyasını kontrol et.') from e


def is_cnc_model(key):
    return isinstance(key,str) and catalog().get(key,{}).get('post')=='iso'


def program(cfg):
    num=cfg.get('program39',1001)
    if type(num) is not int or not 1<=num<=7999:
        raise ValueError('NC taslağı için 1–7999 arasında tam sayı program numarası gir.')
    return num


def model(cfg):
    post=cfg.get('post')
    if post in POSTS:program(cfg)
    elif 'program39' in cfg:raise ValueError('Program numarası seçili NC biçimiyle uyuşmuyor.')
    if 'catalogId' not in cfg:return None
    key=cfg['catalogId']
    if type(key) is not str or key not in catalog():
        raise ValueError('Tezgâh kaydı bulunamadı. Kütüphaneden modeli tekrar seç.')
    row=catalog()[key]
    if row['post']!=post:raise ValueError('Seçilen kontrolcü bu kütüphane kaydıyla uyuşmuyor.')
    if post=='iso':
        from posts38 import settings
        if settings(cfg.get('format'))!=ISO_CNC_FORMAT:
            raise ValueError('Seçili tezgâh için .cnc biçimini kütüphaneden yeniden yükle.')
    return row


def validate_limits(cfg,limits):
    row=model(cfg)
    if not row and cfg.get('post')!='edingcnc':return
    travel=row['travel'] if row else None
    for d,span in zip('xyz',travel or (None,)*3):
        lo,hi=limits[d+'min'],limits[d+'max']
        if span is not None and hi-lo>span+1e-8:
            raise ValueError(f"{d.upper()} aralığı {hi-lo:g} mm. {row['model']} katalog hareketi {span:g} mm.")
        if not lo<=0<=hi:
            raise ValueError(f'Parça sıfırı {d.upper()} aralığının dışında. İş sıfırına göre kullanılabilir hareketi gir.')
    if not row:return
    for key,label,unit in [('rpm','Devir','d/dk'),('feed','İlerleme','mm/dk')]:
        if row[key] is not None and limits[key]>row[key]:
            raise ValueError(f"{label} sınırı {row['model']} için katalog değerini aşıyor ({row[key]:g} {unit}).")
    if 'minRpm' in row:
        low=limits.setdefault('minRpm',row['minRpm'])
        if not row['minRpm']<=low<=limits['rpm']:
            raise ValueError(f"{row['model']} için en düşük devir en az {row['minRpm']:g} d/dk olmalı.")


def extra(cfg):
    """Strictly limited project metadata for portable user profiles."""
    model(cfg)
    return {k:cfg[k] for k in ('catalogId','program39') if k in cfg}


def job(cfg,index):
    return dict(cfg,program39=program({'program39':program(cfg)+index}))


def rapid_hit(moves,bar,radius,gap,lift=0):
    # On some controls G0 XY may take a dogleg. Check the whole rectangle
    # bounded by its endpoints, not just one idealised segment.
    top=bar['z']+gap-lift
    for i,(a,b) in enumerate(zip(moves,moves[1:]),1):
        if b[3]!='rapid' or min(a[2],b[2])>top+1.e-9:continue
        if a[2]==b[2] and (a[0]==b[0] or a[1]==b[1]):continue
        dx=max(0,bar['xmin']-max(a[0],b[0]),min(a[0],b[0])-bar['xmax'])
        dy=max(0,bar['ymin']-max(a[1],b[1]),min(a[1],b[1])-bar['ymax'])
        if dx*dx+dy*dy<=(radius+gap)**2+1.e-10:return i
    return None


def description(cfg):
    row=model(cfg)
    lines=[]
    if row:
        lines.extend([f"Profil · {row['brand']} {row['model']} · {row['controller']}",
                     ("Katalog hareketleri · "+" × ".join(str(v) for v in row['travel'])+" mm"
                      if row['travel'] else "Kontrolcü profili · Hareket, devir ve ilerleme sınırlarını kullanıcı belirledi."),
                     "Üretici · "+row['source']])
    if cfg['post']=='edingcnc':
        lines.append("EdingCNC · G54 · mm · XYZ. Her dosyayı EdingCNC içinde açıp iş sıfırını, takım boyunu ve yaklaşma yolunu doğrula.")
    if cfg['post'] in POSTS:lines.append(f"İlk program {program(cfg)}. Her dosyada bir artar.")
    lines.append("Her işlem tek takım içindir. Otomatik takım değişimi yok. Takım boyunu ve ilk yaklaşmayı ayrıca doğrula.")
    if cfg['post']=='tnc39':
        lines.append("Klartext, etkin parça sıfırını kullanır. Bu sıfırın Eksen G54 koordinatlarıyla eşleştiğini kontrol et.")
    return '\n'.join(lines)
