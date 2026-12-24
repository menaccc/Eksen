"""Offline Turkish CAD command language and bounded conversational revisions."""
from copy import deepcopy
import re
from time import perf_counter

import fastback26
import plan25

CAR_EXAMPLE="Bana V6 motorlu bir fastback araba yap"
PLATE_EXAMPLE="80×50×6 mm plaka, köşelerden 8 mm içeride dört Ø5 delik aç"
FLANGE_EXAMPLE="112 mm çapında 12 mm kalınlığında flanş; merkezde Ø20 delik; PCD 86 üzerinde 8 adet Ø6 delik; x 0 y 27 noktasında 10×8 mm cep derinliği 3 mm; Ø37 yükselti yükseklik 7 mm iç çap 20; Ø26 kademe derinliği 4 mm z 7"
N=r"(\d{1,4}(?:[.,]\d{1,4})?)"
X=r"(-?\d{1,4}(?:[.,]\d{1,4})?)"
MM=r"(?:\s*mm)?"
TRANSLIT=str.maketrans("ıİşŞğĞüÜöÖçÇ×Øø⌀","iIsSgGuUoOcCxddd")

def n(x):
    return float(x.replace(",","."))

def simplify(s):
    return re.sub(r"\s+"," ",s.translate(TRANSLIT).lower()).strip(" .!?")

def clean_clause(s):
    return re.sub(r"\s+(?:ac|yap|ciz|olustur|olsun)$","",s.strip(" ,."))

def details(text):
    return {"reply":text,"requiresInput":True}

def parse_features(clauses):
    features=[]
    for i,raw in enumerate(clauses,1):
        s=clean_clause(raw)
        m=re.fullmatch(r"merkez(?:e|de|den)\s*d\s*"+N+MM+r"\s*delik",s)
        if m:
            features.append(dict(op="hole",id="bore",x=0,y=0,diameter=n(m[1])))
            continue
        m=re.fullmatch(r"pcd\s*"+N+MM+r"\s*(?:uzerinde\s*)?(\d{1,2})\s*(?:adet\s*)?d\s*"+N+MM+r"\s*delik",s)
        if m:
            features.append(dict(op="bolt_circle",id="mount",pcd=n(m[1]),count=int(m[2]),diameter=n(m[3])))
            continue
        m=re.fullmatch(r"x\s*"+X+r"\s*y\s*"+X+r"\s*(?:noktasinda\s*)?"+N+r"\s*x\s*"+N+MM+r"\s*cep\s*derinligi\s*"+N+MM,s)
        if m:
            features.append(dict(op="pocket",id=f"pocket_{i}",x=n(m[1]),y=n(m[2]),width=n(m[3]),height=n(m[4]),depth=n(m[5])))
            continue
        m=re.fullmatch(r"d\s*"+N+MM+r"\s*yukselti\s*yukseklik\s*"+N+MM+r"(?:\s*ic cap\s*"+N+MM+r")?",s)
        if m:
            step=dict(op="boss",id=f"boss_{i}",x=0,y=0,diameter=n(m[1]),height=n(m[2]),z=0)
            if m[3]:step["inner"]=n(m[3])
            features.append(step)
            continue
        m=re.fullmatch(r"d\s*"+N+MM+r"\s*kademe\s*derinligi\s*"+N+MM+r"\s*z\s*"+X+MM,s)
        if m:
            features.append(dict(op="counterbore",id=f"seat_{i}",x=0,y=0,diameter=n(m[1]),depth=n(m[2]),z=n(m[3])))
            continue
        if "delik" in s and re.search(r"\b\d+\s*(?:adet\s*)?d",s) and "pcd" not in s:
            raise ValueError("Çevresel delikler için merkezlerin bulunduğu dairenin çapı (PCD) kaç mm?")
        raise ValueError(f"{i}. unsur tarifini uygulamadım. Örnekteki biçimi kullan; eksik ölçüyü tahmin etmiyorum.")
    return features

def previous(raw):
    if not isinstance(raw, dict):
        return None
    if raw.get("family")=="fastback" and set(raw)=={"family","dims"}:
        d=raw["dims"]
        plan25.keys(d,fastback26.CAR_DEFAULT)
        return {"family":"fastback","dims":{k:plan25.number(v,1000,6000) for k,v in d.items()}}
    if raw.get("family")=="part" and set(raw)=={"family","plan"}:
        plan25.compile_plan(raw["plan"])
        return deepcopy(raw)
    return None

def parse(raw, prior=None):
    if not isinstance(raw,str) or not 1<=len(raw.strip())<=1200 or "\x00" in raw:
        return details("1–1200 karakterlik bir parça tarifi yaz.")
    s=simplify(raw)
    if re.search(r"\b(?:cm|inch|inc|inches|metre|meter)\b",s):
        return details("Bu sürüm yalnız mm ile çalışıyor. Ölçüleri mm olarak ver.")
    s=re.sub(r"^(?:bana|lutfen)\s+","",s)
    car=re.fullmatch(r"v6(?:\s+motorlu)?(?:\s+bir)?\s+fastback(?:\s+(?:araba|otomobil|konsept))?(?:\s+(?:yap|ciz|olustur|modelle))?",s)
    if car:
        return {"family":"fastback","dims":dict(fastback26.CAR_DEFAULT)}
    if "fastback" in s:
        return details("Şu an V6 fastback konseptini çizebiliyorum. Önce o tarifi gönder; ardından boy, genişlik veya aks aralığını mm olarak değiştir.")
    change=re.fullmatch(r"(boyu|uzunlugu|genisligi|eni|aks araligini|dingil mesafesini|kalinligi|delikleri|deliklerin capini|pcd(?:yi)?|merkez deligini)\s*(?:d\s*)?"+N+MM+r"\s*(?:yap|olsun|degistir)",s)
    if change:
        ctx=previous(prior)
        if not ctx:return details("Önce bir parça veya fastback konsepti oluştur.")
        k,v=change[1],n(change[2])
        if ctx["family"]=="fastback":
            keys={"boyu":"length","uzunlugu":"length","genisligi":"width","eni":"width","aks araligini":"wheelbase","dingil mesafesini":"wheelbase"}
            if k not in keys:return details("Fastback’te boy, genişlik ve aks aralığını değiştirebilirsin.")
            ctx["dims"][keys[k]]=v
        else:
            p=ctx["plan"]
            if k=="kalinligi":p["stock"]["thickness"]=v
            elif k.startswith("pcd"):
                rows=[x for x in p["steps"] if x["op"]=="bolt_circle"]
                if len(rows)!=1:return details("Değiştirmek için tek bir PCD delik dizisi gerekli.")
                rows[0]["pcd"]=v
            else:
                rows=[x for x in p["steps"] if (x["id"]=="bore" if k=="merkez deligini" else x["id"].startswith("corner_") or x["op"]=="bolt_circle")]
                if not rows:return details("Bu parçada hangi delikleri kastettiğini belirleyemedim. Merkez deliğini veya delik dizisini belirt.")
                for r in rows:r["diameter"]=v
        return ctx
    m=re.fullmatch(N+r"\s*x\s*"+N+r"\s*x\s*"+N+MM+r"\s*plaka(?:\s*(?:,|;)\s*|\s+)?(.*)",s)
    if m:
        w,h,t=[n(m[i]) for i in range(1,4)]
        p=dict(version=1,units="mm",name="Ölçülü plaka",stock=dict(type="plate",width=w,height=h,thickness=t),steps=[])
        tail=clean_clause(m[4])
        if tail and tail not in ("yap","ciz","olustur"):
            found=re.fullmatch(r"kose(?:ler)?den\s*"+N+MM+r"\s*(?:iceride|iceriden)\s*(?:dort|4)\s*(?:adet\s*)?d\s*"+N+MM+r"\s*delik",tail)
            if not found:return details("Köşe delikleri için kenardan mesafe, dört delik ve çapı belirt.")
            inset,diam=n(found[1]),n(found[2])
            if not 0<inset<min(w,h)/2:return details("Köşe mesafesi sıfırdan büyük ve kısa kenarın yarısından küçük olmalı.")
            p["steps"]=[dict(op="hole",id=f"corner_{i+1}",x=a*(w/2-inset),y=b*(h/2-inset),diameter=diam)
                        for i,(a,b) in enumerate([(-1,-1),(-1,1),(1,1),(1,-1)])]
        return dict(family="part",plan=p)
    clauses=s.split(";")
    m=re.fullmatch(N+MM+r"\s*capinda\s*"+N+MM+r"\s*kalinliginda\s*(?:bir\s*)?(?:flans|disk)",clean_clause(clauses[0]))
    if m:
        p=dict(version=1,units="mm",name="Ölçülü flanş",stock=dict(type="disc",diameter=n(m[1]),thickness=n(m[2])),
               steps=parse_features(clauses[1:]))
        return dict(family="part",plan=p)
    return details("Tarifi tanıyamadım. V6 fastback, ölçülü plaka veya flanş tarif edebilirsin. Örneklerden başla.")

def run(raw,build):
    if raw=={"op":"examples"}:return dict(car=CAR_EXAMPLE,plate=PLATE_EXAMPLE,flange=FLANGE_EXAMPLE)
    if not isinstance(raw,dict) or set(raw)!={"text","context"}:
        raise ValueError("Geçerli bir sohbet isteği gönder.")
    start=perf_counter()
    try:
        ctx=parse(raw["text"],raw["context"])
        if "requiresInput" in ctx:return ctx
        parsed=perf_counter()
        if ctx["family"]=="fastback":
            p=fastback26.model(ctx["dims"])
            built=build(p["model"],True)
            d=ctx["dims"]
            message=(f"1:4 V6 fastback konsepti · tam boy hedefi {d['length']:g} × {d['width']:g} mm · "
                f"aks aralığı {d['wheelbase']:g} mm. Gövde, tekerler ve işlevsiz V6 yerleşim maketi ayrı. "
                "Bu bir üretim tasarımı veya doğrulanmış motor yerleşimi değil.")
        else:
            p,_=plan25.compile_plan(ctx["plan"])
            built=build(p["model"],False)
            message=f"{p['name']} · {len(p['model']['features'])+len(p['model'].get('operations',[]))} düzenlenebilir unsur."
        p["model"]=built["model"]
        return dict(project=p,mesh=built["mesh"],context=ctx,reply=message,
                    parseMs=round((parsed-start)*1000,2),totalMs=round((perf_counter()-start)*1000,2))
    except (TypeError,ValueError) as e:
        return details(str(e)[:400])
