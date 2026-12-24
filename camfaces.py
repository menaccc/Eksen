"""Recognise native face sketches for CAM without rewriting the design tree."""
import FreeCAD as App
from Part import OCCError as PartError
import parts
import recognize
import treeops

def verified(model, shape=None):
    if not isinstance(model,dict) or not ('stock' in model or 'base' in model):return None
    model=treeops.active(model)
    base=model.get('base')
    if model.get('finishing') or base and (base['kind']!='extrude' or base.get('length',0)<=0):
        return None
    operations=model.get('operations',[])
    if any(s['kind'] not in ('extrude','revolve') or s['mode']!='cut' for s in operations):
        return None
    # Profile recognition does not change the work coordinate system. Never
    # infer a drill cycle for a side entry or pocket made from the underside.
    for s in operations:
        if s['kind']=='revolve':
            frame=s.get('plane',{})
            if s.get('angle')!=360 or s.get('axis')!='y' or frame.get('v',[0,0,0])[2]>-1+1e-9:return None
            continue
        if 'plane' in s and (s['plane']['normal'][2]<1-1e-9 or abs(s['plane']['origin'][2])>1e-6):
            return None
    doc=None
    try:
        if shape is None:
            doc,obj=parts.build(model)
            shape=obj.Shape
        box=shape.optimalBoundingBox(False,False)
        if max(abs(box.Center.x),abs(box.Center.y),abs(box.ZMax))>1e-6:return None
        if not operations and not base:return None
        result=recognize.reconstruct(shape,drilled=True)
        if result['difference']>1e-5:return None
        target=result['model']
        by_order={f['id']:i for i,f in enumerate(model.get('features',[]))}
        for f in target['features']:
            f['id']='@face'
            for ref in model.get('features',[]):
                if all(ref.get(k)==v for k,v in f.items() if k!='id'):
                    f['id']=ref['id']
                    break
        target['features'].sort(key=lambda f:(by_order.get(f['id'],1000),f['x'],f['y'],f['type']))
        for idx,f in enumerate(target['features']):
            if f['id']=='@face':f['id']='@face'+str(idx)
        return target
    except (ValueError,ArithmeticError,RuntimeError,TypeError,PartError):
        return None
    finally:
        if doc is not None:App.closeDocument(doc.Name)

