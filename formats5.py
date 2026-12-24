"""Additional neutral and print formats. Geometry stays in mm."""
import io,zipfile,struct,math,tempfile
from pathlib import Path
import FreeCAD as App
import Part
import exchange,stepio

V=App.Vector
ROT={'top':('X',0),'bottom':('X',180),'front':('X',-90),'back':('X',90),'right':('Y',-90),'left':('Y',90)}
def for_print(shape,opts):
    if not opts:return shape
    if not isinstance(opts,dict) or opts.get('axis','top') not in ROT:raise ValueError('Taban yönünü seçin.')
    k=opts.get('scale',1)
    if type(k) not in (int,float) or not .001<=k<=1000:raise ValueError('Ölçek 0,001 ile 1000 arasında olmalı.')
    axis,deg=ROT[opts.get('axis','top')]
    s=shape.copy()
    if deg:s.rotate(V(),V(1,0,0) if axis=='X' else V(0,1,0),deg)
    if k!=1:s.scale(k)
    if opts.get('center'):
        b=s.optimalBoundingBox(False,False)
        s.translate(V(-b.Center.x,-b.Center.y,-b.ZMin))
    return s

def to_mesh(shape,kind,opts):
    shape=for_print(shape,opts)
    # Indexed millimetre mesh with shared seam vertices and correct winding.
    vertices=[];triangles=[]
    for solid in shape.Solids:
        coords,faces=solid.tessellate(.03)
        seen={};remap=[]
        for p in coords:
            key=tuple(round(v,8) for v in p)
            if key not in seen:
                seen[key]=len(vertices);vertices.append(key)
            remap.append(seen[key])
        for face in faces:
            ids=tuple(remap[n] for n in face)
            if len(set(ids))==3:triangles.append(ids)
    if not triangles:raise ValueError('Dışa aktarılacak katı yok.')
    if kind=='obj':
        return ('# Eksen 0.9 mm\n'+''.join('v %.12g %.12g %.12g\n'%p for p in vertices)+''.join('f %d %d %d\n'%(a+1,b+1,c+1) for a,b,c in triangles)).encode()
    if kind=='stl':
        out=io.BytesIO();out.write(struct.pack('<80sI',b'Eksen 0.9 mm',len(triangles)))
        for ids in triangles:
            a,b,c=[V(*vertices[i]) for i in ids]
            n=(b-a).cross(c-a)
            if n.Length>0:n.normalize()
            out.write(struct.pack('<12fH',*n,*a,*b,*c,0))
        return out.getvalue()
    out=io.BytesIO()
    with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>')
        z.writestr('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>')
        with z.open('3D/3dmodel.model','w') as f:
            f.write(b'<model unit="millimeter" xml:lang="tr-TR" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model"><mesh><vertices>')
            for v in vertices:f.write(b'<vertex x="%.12g" y="%.12g" z="%.12g"/>'%v)
            f.write(b'</vertices><triangles>')
            for face in triangles:f.write(b'<triangle v1="%d" v2="%d" v3="%d"/>'%face)
            f.write(b'</triangles></mesh></object></resources><build><item objectid="1"/></build></model>')
    return out.getvalue()

def export(shape,kind,opts=None):
    if kind in ('3mf','obj','stl'):
        return to_mesh(shape,kind,opts)
    if kind=='brep':return shape.exportBrepToString().encode()
    if kind=='iges':
        with tempfile.TemporaryDirectory(prefix='eksen-cad-') as folder:
            name=Path(folder)/'part.iges'
            shape.exportIges(str(name))
            return name.read_bytes()
    raise ValueError('Dosya biçimi tanınmadı.')

def _read(raw,kind):
    if kind not in ('iges','brep') or not isinstance(raw,bytes) or not 0<len(raw)<=exchange.MAX_BINARY:raise ValueError('Dosya geçersiz.')
    if kind=='brep':
        data=raw.decode('ascii').lstrip()
        if not data.startswith(('DBRep_DrawableShape','CASCADE Topology V')) or 'TShapes ' not in data or '\x00' in data:raise ValueError('BREP başlığı geçersiz.')
        shape=Part.Shape();shape.importBrepFromString(data)
        return shape
    with tempfile.TemporaryDirectory(prefix='eksen-read-') as folder:
        name=Path(folder)/('import.'+kind)
        name.write_bytes(raw)
        if len(raw)<80 or b'\x00' in raw or raw[72:73] not in (b'S',b'F'):raise ValueError('IGES başlığı geçersiz.')
        shape=Part.read(str(name))
        if shape.isNull():raise ValueError('IGES geometrisi bulunamadı.')
        if not shape.Solids:shape.sewShape()
        return shape

def load(raw,kind,compute_mesh):
    if kind in ('stl','stl-solid'):
        import stl26
        return stl26.load(raw,compute_mesh,kind=='stl-solid')
    try:
        shape=_read(raw,kind)
        if shape.isNull() or not shape.Faces:raise ValueError('Dosyada geometri yok.')
        solids=shape.Solids
        if not solids and shape.Shells and all(s.isClosed() for s in shape.Shells):
            closed=[]
            for shell in shape.Shells:
                solid=Part.makeSolid(shell)
                if solid.Volume<0:solid.reverse()
                if not solid.isValid() or solid.Volume<=0:break
                closed.append(solid)
            if len(closed)==len(shape.Shells) and sum(len(s.Faces) for s in shape.Shells)==len(shape.Faces):
                if len(closed)==1:shape=closed[0]
                # Multiple disjoint or nested shells cannot be inferred as voids.
        bodies=list(stepio._leaves(shape))
        if not bodies or len(bodies)>stepio.MAX_PARTS:raise ValueError('Dosyadaki şekiller görüntülenemedi.')
        scene=stepio.Scene(shape,[stepio.Component('Parça '+str(i+1),'',item) for i,item in enumerate(bodies)])
        try:
            model=exchange.as_model(scene)
            if model:
                for m in [model]+[c['model'] for c in model.get('components',[])]:
                    if 'exchange' in m:m['exchange']['source']=kind
                m=compute_mesh(model)
                if len(m['mesh']['faces'])<=exchange.MAX_TRIANGLES:return m
        except Exception:pass
        return stepio.pack(scene)
    except ValueError:raise
    except Exception as exc:raise ValueError(kind.upper()+' geometrisi açılamadı.') from exc
