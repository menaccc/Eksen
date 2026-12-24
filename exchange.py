"""STEP ingress and standalone Open CASCADE solids stored in Eksen projects."""
import math
import tempfile
from pathlib import Path

import FreeCAD as App
import Part

# IGES, BREP and STL are buffered. STEP uses a separate streaming transport.
MAX_BINARY=128*1024*1024
MAX_PROJECT=32*1024*1024
# Regular CAD carries precise, portable B-reps. Bigger scenes use the GPU reader.
MAX_BREP=8*1024*1024
MAX_EDGES=3200
MAX_TRIANGLES=120000

def _label(name):
    if not isinstance(name,str):return 'STEP'
    return ''.join(c for c in name if c.isprintable()).strip()[:90] or 'STEP'

def validate(data):
    if not isinstance(data,dict):raise ValueError('STEP parça verisi bulunamadı.')
    b=data.get('brep')
    if (not isinstance(b,str) or len(b)>MAX_BREP or not b.lstrip().startswith('CASCADE Topology V')
            or '\0' in b or 'TShapes ' not in b):
        raise ValueError('Kayıtlı STEP gövdesi eksik veya bozuk.')
    result={'label':_label(data.get('label')),'brep':b}
    if data.get('source') in ('iges','brep','stl'):result['source']=data['source']
    if 'route' in data:
        import routing
        result['route']=routing.validate(data['route'])
    return result

def add_shape(doc,data):
    try:
        shape=Part.Shape()
        shape.importBrepFromString(data['brep'])
        if (shape.isNull() or shape.ShapeType!='Solid' or not shape.isValid()
                or shape.Volume<=0 or not math.isfinite(shape.Volume)):
            raise ValueError
    except Exception:
        raise ValueError('Kaydedilen STEP katısı okunamadı.') from None
    obj=doc.addObject('Part::Feature','ImportedSTEP')
    obj.Label=data['label']
    obj.Shape=shape
    doc.recompute()
    return obj

def _within_edge_budget(parts):
    """Count every occurrence. Small planar polyhedra need no curve sampling.

    Limit those to twice the regular aggregate budget, without discounts for
    curved bodies, large single solids or mixed surface models.
    """
    if len(parts)>MAX_EDGES*2:return False
    total=0
    for part in parts:
        shape=part.shape
        if shape.ShapeType!='Solid':return False
        count=len(shape.Edges)
        if not 0<count<=MAX_EDGES:return False
        total+=count
        if total>MAX_EDGES*2:return False
    if total<=MAX_EDGES:return True
    budget=MAX_EDGES*2
    for part in parts:
        s=part.shape
        edges=s.Edges
        simple=(len(edges)<=24 and len(s.Faces)<=12
                and all(isinstance(e.Curve, Part.Line) for e in edges)
                and all(isinstance(f.Surface, Part.Plane) for f in s.Faces))
        budget-=len(edges)*(1 if simple else 2)
        if budget<0:return False
    return True

def as_model(scene):
    """Basic bodies open directly in the design or assembly workbench."""
    if not scene.parts:return None
    if not _within_edge_budget(scene.parts):return None
    rows=[]
    total=0
    for number,part in enumerate(scene.parts,1):
        s=part.shape
        if s.ShapeType!='Solid' or not s.isValid() or s.Volume<=0:return None
        name=_label(part.name)
        pos=[0.,0.,0.]
        rot=[0.,0.,0.]
        if len(scene.parts)>1:
            # Preserve absolute world location while keeping placements editable.
            placement=s.Placement
            pos=list(placement.Base)
            rot=list(reversed(placement.Rotation.getYawPitchRoll()))
            s=s.copy()
            s.Placement=App.Placement()
        brep=s.exportBrepToString()
        total+=len(brep)
        if total>MAX_BREP:return None
        data=validate(dict(label=name,brep=brep))
        solid={'exchange':data,'features':[]}
        if len(scene.parts)==1:return solid
        rows.append(dict(id='step'+str(number),name=name,model=solid,position=pos,
                         rotation=rot,fixed=(number==1),mate=None))
    return {'components':rows}

def open_part42(payload,compute_mesh):
    """Little-endian ES03 part index, then the original STEP bytes."""
    if not isinstance(payload,bytes) or len(payload)<=4:
        raise ValueError('STEP dosyası boş veya parça numarası eksik.')
    return open_step(payload[4:],compute_mesh,selected=int.from_bytes(payload[:4],'little'))

def open_step(raw,compute_mesh,view_only=False,selected=None):
    if not isinstance(raw,bytes) or not raw:
        raise ValueError('STEP dosyası boş.')
    with tempfile.TemporaryDirectory(prefix='eksen-step-') as folder:
        path=Path(folder)/'source.step'
        path.write_bytes(raw)
        return open_step_file(path,compute_mesh,view_only,selected)

def open_step_file(path,compute_mesh,view_only=False,selected=None):
    """Read a private, complete on-disk source without a second in-memory copy."""
    import stepio
    try:
        scene=stepio.load(path)
    except ValueError:raise
    except Exception:
        raise ValueError('STEP dosyası okunamadı. Geçerli bir STEP veya STP dosyası seç.') from None
    if selected is not None:
        if type(selected) is not int or not 0<=selected<len(scene.parts):
            raise ValueError('Seçilen STEP parçası bulunamadı. Dosyayı tekrar aç.')
        part=scene.parts[selected]
        if part.shape.ShapeType!='Solid':
            raise ValueError('Seçilen yüzey kapalı bir katı değil.')
        # Use the placed source, never ES03 vertices or the exploded view.
        scene=stepio.Scene(part.shape,[part])
    if not view_only:
        try:
            model=as_model(scene)
            if model:
                result=compute_mesh(model)
                if len(result['mesh']['faces'])<=MAX_TRIANGLES:
                    return result
        except Exception:
            # Imported faces that cannot be rebuilt exactly are still viewable.
            pass
    if selected is not None:
        raise ValueError('Seçilen katı düzenleme için fazla karmaşık veya geçersiz. Başka bir katı seç.')
    return stepio.pack(scene)
