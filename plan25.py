"""Bounded, deterministic, data-only command contract for Eksen."""
import math
import re
from time import perf_counter

MAX_ITEMS=32

DEMO={
    "version":1,"units":"mm","name":"Kademeli bağlantı flanşı",
    "stock":{"type":"disc","diameter":112,"thickness":12},
    "steps":[
        {"op":"hole","id":"pilot","x":0,"y":0,"diameter":20},
        {"op":"bolt_circle","id":"mount","count":8,"pcd":86,"diameter":6,"phase":0},
        {"op":"pocket","id":"key","x":0,"y":27,"width":10,"height":8,"radius":1,"depth":3},
        {"op":"boss","id":"hub","x":0,"y":0,"diameter":37,"inner":20,"z":0,"height":7},
        {"op":"counterbore","id":"seat","x":0,"y":0,"diameter":26,"z":7,"depth":4},
    ],
}

def keys(x, required, optional=()):
    if not isinstance(x,dict) or not set(required)<=set(x) or set(x)-set(required)-set(optional):
        raise ValueError("Eksik veya desteklenmeyen alan; plan şemasını kontrol edin.")

def number(x,lo=.1,hi=2000):
    if type(x) not in (int,float) or not lo<=x<=hi or not math.isfinite(x):
        raise ValueError(f"{lo:g}–{hi:g} aralığında gerçek sayı gerekiyor.")
    return x

def xy(s):
    return {a:number(s[a],-2000) for a in ("x","y")}

def circle(x,y,d):
    return dict(type="circle",x=x,y=y,r=d/2)

def compile_plan(raw):
    keys(raw,("version","units","name","stock","steps"))
    if type(raw["version"]) is not int or raw["version"]!=1 or raw["units"]!="mm":
        raise ValueError("Plan sürümü 1, birim mm olmalı.")
    name=raw["name"]
    if not isinstance(name,str) or not 1<=len(name.strip())<=64 or not name.isprintable():
        raise ValueError("Parça adı 1–64 okunabilir karakter olmalı.")
    s=raw["stock"]
    if isinstance(s,dict) and s.get("type")=="disc":
        keys(s,("type","diameter","thickness"))
        d=number(s["diameter"])
        stock=dict(type="disc",w=d,h=d,t=number(s["thickness"]))
    else:
        keys(s,("type","width","height","thickness"),("radius",))
        if s["type"]!="plate":raise ValueError("Gövde tipi plate veya disc olmalı.")
        w,h=number(s["width"]),number(s["height"])
        stock=dict(type="rect",w=w,h=h,t=number(s["thickness"]),r=number(s.get("radius",0),0,min(w,h)/2))
    steps=raw["steps"]
    if not isinstance(steps,list) or len(steps)>MAX_ITEMS:
        raise ValueError(f"En fazla {MAX_ITEMS} plan adımı.")
    features,operations,ids,groups=[],[],set(),[]
    for i,s in enumerate(steps,1):
        try:
            if not isinstance(s,dict):raise ValueError("Adım nesne olmalı.")
            ident=s.get("id","")
            if (not isinstance(ident,str) or not re.fullmatch(r"[a-z][a-z0-9_]{0,23}",ident)
                    or ident in ids or ident in ("stock","all","matched")):
                raise ValueError("Benzersiz bir adım kimliği girin.")
            ids.add(ident)
            op=s.get("op")
            if op in ("hole","pocket","bolt_circle") and operations:
                raise ValueError("Stok delik/cepleri, yükselti ve kademe işlemlerinden önce gelmeli.")
            if op=="hole":
                keys(s,("op","id","x","y","diameter"),("depth",))
                f=dict(id=ident,type="hole",d=number(s["diameter"]),through="depth" not in s,**xy(s))
                if "depth" in s:f["depth"]=number(s["depth"])
                features.append(f)
                groups.append(dict(id=ident,op=op,native=1))
            elif op=="bolt_circle":
                keys(s,("op","id","count","pcd","diameter"),("phase",))
                n=s["count"]
                if type(n) is not int or not 2<=n<=24:raise ValueError("Dizide 2–24 delik olmalı.")
                r,d,theta=number(s["pcd"])/2,number(s["diameter"]),math.radians(number(s.get("phase",0),-360,360))
                for j in range(n):
                    a=theta+math.tau*j/n
                    features.append(dict(id=f"{ident}:{j+1}",type="hole",d=d,through=True,x=r*math.cos(a),y=r*math.sin(a)))
                groups.append(dict(id=ident,op=op,native=n))
            elif op=="pocket":
                keys(s,("op","id","x","y","width","height","depth"),("radius",))
                w,h=number(s["width"]),number(s["height"])
                features.append(dict(id=ident,type="pocket",w=w,h=h,r=number(s.get("radius",0),0,min(w,h)/2),through=False,depth=number(s["depth"]),**xy(s)))
                groups.append(dict(id=ident,op=op,native=1))
            elif op in ("boss","counterbore"):
                boss=op=="boss"
                keys(s,("op","id","x","y","diameter","z","height" if boss else "depth"),("inner",) if boss else ())
                pos=xy(s); d=number(s["diameter"]); z=number(s["z"],-2000)
                length=number(s["height" if boss else "depth"])
                row=dict(kind="extrude",mode="add" if boss else "cut",profile=circle(**pos,d=d),length=-length if boss else length,z=z,node={"label":ident})
                if "inner" in s:
                    inner=number(s["inner"])
                    if d-inner<.1:raise ValueError("Halka cidarı en az 0,05 mm olmalı.")
                    row["innerProfiles"]=[circle(**pos,d=inner)]
                operations.append(row)
                groups.append(dict(id=ident,op=op,native=1))
            else:raise ValueError("Bilinmeyen komut.")
            if len(features)+len(operations)>64:raise ValueError("Açılmış unsur sınırı 64.")
        except (TypeError,ValueError) as e:
            raise ValueError(f"{i}. plan adımı: {e}") from None
    m=dict(stock=stock,features=features)
    if operations:m["operations"]=operations
    return dict(version=8,name=name.strip(),model=m),groups

def preview(raw, build):
    t=perf_counter()
    project,steps=compile_plan(raw)
    m=build(project["model"])
    project["model"]=m["model"]
    return {"project":project,"model":m["model"],"mesh":m["mesh"],"steps":steps,
            "geometryMs":round(1000*(perf_counter()-t),2)}
