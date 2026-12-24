"""Orient an independent CAM copy. Never re-label an incomplete fit as a part."""
import math
import FreeCAD as App
import Part
import parts,planes,recognize,cad
V=App.Vector

def editable(out):
    model=out['model']
    ops=[]
    for f in model['features']:
        x,y=f['x'],f['y']
        for s in f.pop('steps',[]):
            ops.append(dict(kind='extrude',mode='cut',length=s['depth'],profile=dict(type='circle',x=x,y=y,r=s['d']/2)))
        if 'sink' in f:
            s=f.pop('sink')
            ops.append(dict(kind='revolve',mode='cut',axis='y',angle=360,length=1,
                plane=dict(id=0,origin=[x,y,0],u=[1,0,0],v=[0,0,-1],normal=[0,1,0]),
                profile=dict(type='polygon',points=[[0,0],[s['d']/2,0],[f['d']/2,s['depth']],[0,s['depth']]])))
    if ops:
        model['operations']=ops
        out['model']=parts.validate(model)
    return out

def orient(shape,data):
    i=data.get('face')
    if type(i)!=int or not 1<=i<=len(shape.Faces):raise ValueError('Üstte kalacak düz yüzü seçin.')
    frame=planes.describe(shape.Faces[i-1],i)
    if not frame:raise ValueError('Düz bir yüz seçin.')
    face=shape.Faces[i-1]
    n=V(*frame['normal'])
    u=V(*frame['u'])
    # On a rotated STEP use the edge nearest the local X direction, with stable sign.
    edges=[e for e in face.OuterWire.Edges if e.Length>.001 and isinstance(e.Curve,Part.Line)]
    if edges:
        direction=max((e.tangentAt(e.FirstParameter) for e in edges),key=lambda d:abs(d.dot(u)))
        u=direction if direction.dot(u)>=0 else direction*(-1)
    angle=data.get('angle',0)
    if type(angle)!=int or angle not in (0,90,180,270):raise ValueError('Yön 90° adımlarla seçilir.')
    u=App.Rotation(n,angle).multVec(u)
    rot=App.Rotation(u,n.cross(u),n,'ZXY').inverted()
    aligned=shape.copy()
    aligned.Placement=App.Placement(V(),rot).multiply(shape.Placement)
    top=rot.multVec(face.CenterOfMass)
    if abs(aligned.optimalBoundingBox(False,False).ZMax-top.z)>.00001:
        raise ValueError('İçte kalan bir yüz seçildi. En üstte kalacak dış yüzü seçin.')
    fit=recognize.reconstruct(aligned,drilled=True)
    if fit['difference']>1e-5:raise ValueError('Kesimlerin tamamı doğrulanamadı.')
    fit['zero']=[round(x,9) for x in rot.inverted().multVec(-V(*fit['shift']))]
    fit['axes']=[list(u),list(n.cross(u)),list(n)]
    editable(fit)
    # The editable version, including revolved countersinks, must match too.
    doc,obj=parts.build(fit['model'])
    try:
        aligned.translate(V(*fit['shift']))
        delta=aligned.Volume+obj.Shape.Volume-2*aligned.common(obj.Shape).Volume
        if abs(delta)>1e-5 or abs(aligned.Volume-obj.Shape.Volume)>1e-5:
            raise ValueError('İşleme kopyası katıyla eşleşmedi.')
        fit['difference']=abs(delta)
        return fit
    finally:App.closeDocument(doc.Name)

def inspect(model,cfg):
    if not model:raise ValueError('Önce uygun bir işleme yönü seçin.')
    if not isinstance(cfg,dict):raise ValueError('Kural ölçülerini girin.')
    wall,tool,ratio,reach=[cad._num(cfg.get(k),label,.001,10000) for k,label in (
        ('wall','En az et'),('tool','Freze çapı'),('ratio','Derinlik / çap'),('reach','Erişim'))]
    rows=[]
    checked=0
    def test(label,rule,value,limit,high=False):
        nonlocal checked
        checked+=1
        if (value>limit+1e-6 if high else value<limit-1e-6):
            rows.append(dict(name=label,rule=rule,value=round(value,6),limit=limit,high=high))
    before=[]
    stock=model['stock']
    for i,f in enumerate(model['features'],1):
        hole=f['type']=='hole'
        item=dict(f)
        if hole:
            item['d']=f.get('sink',f.get('steps',[f])[0])['d']
        name=('Delik ' if hole else 'Cep ')+str(i)
        test(name,'Kenar eti',cad._margin(stock,item),wall)
        if not f['through']:test(name,'Taban eti',stock['t']-f['depth'],wall)
        for j,p in enumerate(before,1):
            test(name+' / '+str(j),'Ara et',cad._gap(p,item),wall)
        if hole:test(name,'Derinlik / çap',f['depth']/f['d'],ratio,True)
        else:test(name,'Köşe yarıçapı',f['r'],tool/2)
        test(name,'Erişim',f['depth'],reach,True)
        before.append(item)
    return dict(issues=rows,checked=checked)
