"""Editable fastback packaging study. Not validated automotive engineering."""

CAR_DEFAULT=dict(length=4400,width=1840,wheelbase=2700)
FACES={
    "Y":([1,0,0],[0,0,-1],[0,1,0]),
    "X":([0,1,0],[0,0,1],[1,0,0]),
}

def plane(axis,origin):
    u,v,n=FACES[axis]
    return dict(id=0,origin=list(origin),u=u,v=v,normal=n)

def extrusion(profile,length,mode="base",*,axis=None,origin=(0,0,0),z=0,inner=()):
    row=dict(kind="extrude",mode=mode,profile=profile,length=length,z=z)
    if axis:row["plane"]=plane(axis,origin)
    if inner:row["innerProfiles"]=list(inner)
    return row

def disk(r):
    return dict(type="circle",x=0,y=0,r=r)

def side_ell(w,h,z):
    return dict(type="ellipse",x=0,y=z,w=w,h=h)

def loft(x0,x1,sections):
    return dict(kind="loft",mode="base",plane=plane("X",(x0,0,0)),z=0,
        length=x0-x1,blend="smooth",profile=side_ell(*sections[0][1]),
        top=side_ell(*sections[-1][1]),middle=[dict(at=at,profile=side_ell(*p)) for at,p in sections[1:-1]])

def model(d):
    L,W,B=(d[k]/4 for k in ("length","width","wheelbase"))
    if not 900<=L<=1400 or not 395<=W<=590 or not .50<=B/L<=.73:
        raise ValueError("Fastback konsepti: boy 3600–5600 mm, en 1580–2360 mm, aks aralığı boyun %50–73’ü olmalı.")
    b=B/2; half=W/2
    # Main shell, cut with transverse arch tools from the sides. 1:4 study.
    body_pts=[[-L/2,-.74*half],[-.46*L,-.89*half],[-.34*L,-half],[.26*L,-half],
              [.41*L,-.96*half],[L/2,-.76*half],[L/2,.76*half],[.41*L,.96*half],
              [.26*L,half],[-.34*L,half],[-.46*L,.89*half],[-L/2,.74*half]]
    body=extrusion(dict(type="polygon",points=body_pts,r=14),-116,z=82)
    arches=[extrusion(disk(92),W+12,"cut",axis="Y",origin=(x,half+6,82)) for x in (-b,b)]
    canopy=loft(-.435*L,.26*L,[(0,(.49*W,25,181)),(19,(.70*W,81,212)),
       (42,(.79*W,143,245)),(60,(.78*W,150,248)),(78,(.70*W,122,231)),(100,(.56*W,33,183))])
    components=[];paints=[]
    def part(id,name,m,position=(0,0,0),color="#2d7893"):
        components.append(dict(id=id,name=name,model=m,position=list(position),rotation=[0,0,0],fixed=True))
        paints.append(["component:"+id,color])
    part("body","Gövde · 4 teker davlumbazı",dict(base=body,operations=arches),color="#1a8799")
    part("glass","Fastback tavan ve cam hacmi",dict(base=canopy),color="#243446")
    for x,s in [(-b,"Arka"),(b,"Ön")]:
        for sign,side in [(-1,"sağ"),(1,"sol")]:
            k=("r" if x<0 else "f")+("r" if sign<0 else "l")
            y=sign*(half-35)
            tire=extrusion(disk(82),-48,axis="Y",origin=(0,-24,0),inner=(disk(49),))
            rim=extrusion(disk(49),-43,axis="Y",origin=(0,-21.5,0),inner=(disk(12),))
            hub=extrusion(disk(12),-47,axis="Y",origin=(0,-23.5,0))
            part("tire_"+k,s+" "+side+" lastik",dict(base=tire),(x,y,82),"#202327")
            part("rim_"+k,s+" "+side+" jant",dict(base=rim),(x,y,82),"#aab7c1")
            part("hub_"+k,s+" "+side+" göbek",dict(base=hub),(x,y,82),"#303a41")
    # V silhouette and engine bay envelope: neither is an engine or clearance proof.
    v_profile=dict(type="polygon",points=[[-55,-10],[-75,40],[-47,53],[0,5],[47,53],[75,40],[55,-10],[28,-35],[-28,-35]],r=3)
    power=extrusion(v_profile,-128,axis="X",origin=(-64,0,0))
    part("engine","V6 yerleşim maketi · işlevsiz",dict(base=power),(.34*L,0,139),"#be9261")
    for sign,k,color in [(-1,"rear","#dc334d"),(1,"front","#e3f1ff")]:
        lamp=dict(type="polygon",points=[[-.33*W,-5],[.33*W,-5],[.33*W,5],[-.33*W,5]],r=2)
        m=dict(base=extrusion(lamp,-3,axis="X",origin=(0,0,0)))
        part(k+"_lamp","Arka ışık şeridi" if sign<0 else "Ön ışık şeridi",m,
             ((-L/2-3) if sign<0 else L/2,0,163),color)
    return dict(version=8,name="V6 Fastback · 1:4 Konsept",model=dict(components=components),
                display={"look":{"paints":paints,"style":"shade"}})
