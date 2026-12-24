"""Part model and native feature order for the Eksen editor."""
from itertools import groupby

import FreeCAD as App
import cad, treeops, draftlinks26

def validate(model):
    if not isinstance(model,dict) or 'components' in model:
        raise ValueError('Tek bir parça seçin. İç içe montaj desteklenmiyor.')
    if "sketchOnly" in model:
        if (model["sketchOnly"] is not True or model.get("features", []) != []
                or set(model)-{"sketchOnly","draftSketches","refs","features"}):
            raise ValueError("Boş eskiz belgesi katı işlem, montaj veya gövde içeremez.")
        import draftsketch13
        import refs
        cleaned=dict(sketchOnly=True,features=[])
        rows=draftsketch13.validate(model.get("draftSketches",[]))
        if any("stockFace" in row["spec"].get("plane",{}) for row in rows):
            raise ValueError("Boş belgede bağlı bir gövde yüzü kullanılamaz.")
        if rows:cleaned["draftSketches"]=rows
        if model.get("refs"):
            cleaned["refs"]=refs.validate(model["refs"])
        return cleaned
    settings=None
    if 'equations' in model:
        import equations
        model,settings=equations.resolve(model)
    drafts=[]
    if 'draftSketches' in model:
        import draftsketch13
        drafts=draftsketch13.validate(model['draftSketches'])
    by_id={row["id"]:row for row in drafts}

    def remember_source(raw, clean):
        # Old projects used sourceDraft as provenance only. Never implicitly
        # convert a historical snapshot to a live link when reading a file.
        if raw.get("linkedDraft"):
            clean.update(sourceDraft=raw["sourceDraft"],linkedDraft=True)
            if "axisSource" in raw and clean.get("kind")=="revolve":
                clean["axisSource"]=raw["axisSource"].copy()
            if "baseFace" in raw.get("plane",{}) and "plane" in clean:
                clean["plane"]["baseFace"]=raw["plane"]["baseFace"]
            return clean
        key=raw.get("sourceDraft") if isinstance(raw,dict) else None
        row=by_id.get(key) if isinstance(key,str) else None
        if row and row["spec"].get("plane",{}).get("stockFace")==clean.get("plane",{}).get("stockFace"):
            clean["sourceDraft"]=key
        return clean

    def validate_step(raw):
        import profiles
        source=draftlinks26.linked_source(raw,by_id)
        if source:
            raw=draftlinks26.feature(raw,source)
        if isinstance(raw,dict) and "pathDraft" in raw:
            ref=raw["pathDraft"]
            key=ref.get("id") if isinstance(ref,dict) else ref
            row=by_id.get(key) if isinstance(key,str) else None
            if not row or not row["spec"].get("open"):
                raise ValueError("Süpürmenin bağlı olduğu açık eskiz bulunamadı.")
            # Always take the geometry from the live source, never from the snapshot.
            raw=dict(raw,pathDraft=row)
        step=profiles.validate(raw)
        return remember_source(raw,step) if step["kind"] in ("extrude","revolve") else step

    if 'member' in model:
        import member
        if any(x in model for x in ('base','exchange','stock','sheet')) or model.get('features'):
            raise ValueError('Profil için tek bir başlangıç gövdesi seçin.')
        result={'member':member.validate(model['member']),'features':[]}
    elif 'sheet' in model:
        import sheet
        if any(x in model for x in ('base','exchange','stock')) or model.get('features'):
            raise ValueError('Sac levha için tek bir başlangıç gövdesi seçin.')
        raw_sheet=model["sheet"]
        source=draftlinks26.linked_source(raw_sheet,by_id)
        if source:
            raw_sheet=draftlinks26.flat_sheet(raw_sheet,source)
        result={'sheet':remember_source(raw_sheet,sheet.validate(raw_sheet)),'features':[]}
    elif 'exchange' in model:
        import exchange
        if 'base' in model or 'stock' in model or model.get('features'):
            raise ValueError('İçe aktarılan parçada bir başlangıç gövdesi kullanılabilir.')
        result={'exchange':exchange.validate(model['exchange']),'features':[]}
    elif 'base' in model:
        import profiles
        if model.get('stock') or model.get('features'):
            raise ValueError('Başlangıç gövdesi olarak tek bir eskiz veya hazır gövde kullanın.')
        spec=validate_step(model['base'])
        if spec['mode']!='base': raise ValueError('İlk eskiz bir katı oluşturmalı.')
        result={'base':spec,'features':[]}
    else:
        result=cad.validate(model)
        if any(f['id'].startswith('@') for f in result['features']):
            raise ValueError('Parça işlemi kimliği geçersiz.')
    if 'refs' in model:
        import refs
        checked=refs.validate(model['refs'])
        if checked:result['refs']=checked
    if drafts:result['draftSketches']=drafts
    if settings is not None:
        result['equations']=settings
    operations=model.get('operations',[])
    if not isinstance(operations,list) or len(operations)>32:
        raise ValueError('Tek parçada en fazla 32 ek eskiz işlemi kullanılabilir.')
    draftlinks26.resolve_caps(result.get("base"),model.get("draftSketches",[]),drafts,operations)
    if operations:
        import profiles
        result['operations']=[validate_step(s) for s in operations]
        if any(s['mode'] not in ('add','cut') for s in result['operations']):
            raise ValueError('Ek eskizler için ekle veya kes seçin.')
    if model.get('finishing')!=None:
        import finishes
        items=finishes.validate(model['finishing'])
        if items: result['finishing']=items
    # Each sketch remembers how far the edge history had advanced when
    # it was created. Old files keep their original sketch-first ordering.
    cursor=0
    maximum=len(result.get('finishing',[]))
    for raw,step in zip(operations,result.get('operations',[])):
        count=raw.get('finishCount',maximum if 'plane' in step else cursor)
        if type(count) is not int or not cursor<=count<=maximum:
            raise ValueError('Eskiz ve kenar işlemlerinin sırası geçersiz.')
        if count or 'finishCount' in raw or 'plane' in step:
            step['finishCount']=count
        cursor=count
    if 'stock' in result:
        raw_features=model.get('features',[])
        for i,count in enumerate(treeops.positions(raw_features,len(operations)+maximum)):
            if count or 'after9' in raw_features[i]:
                result['features'][i]['after9']=count
    return treeops.annotate(model,result)

def sketch_document(model):
    import draftsketch13
    doc=App.newDocument("EksenSketch")
    try:
        draftsketch13.build(doc,None,model.get("draftSketches",[]))
        for obj in doc.Objects:
            if getattr(obj,"EksenSketchId",None):
                obj.Visibility=True
        return doc
    except BaseException:
        App.closeDocument(doc.Name)
        raise


def sketch_mesh(doc):
    import draftsketch13
    paths=draftsketch13.paths(doc)
    lo,hi=[-20.,-20.,0.],[20.,20.,0.]
    points=[p for sketch in paths.values() for chain in sketch for p in chain]
    if points:
        lo=[min(values) for values in zip(*points)]
        hi=[max(values) for values in zip(*points)]
    return dict(sketchOnly=True,bounds=[lo,hi],vertices=[],faces=[],edges=[],planes=[],
                corners10=[],draftSketchPaths=paths,volume=0.,area=0.,camModel=None)


def build(model):
    if model.get("sketchOnly"):
        raise ValueError("Bu işlem için önce eskizden bir katı oluşturun.")
    model=treeops.active(model)
    # Model normalized on ingress. All operations live in one native document.
    doc=None
    try:
        history=list(treeops.ordered(model))
        first=0
        if 'stock' in model:
            # Retain the original compound cut for the initial, disjoint group.
            while first<len(history) and history[first][0]=='features':
                first+=1
            doc,obj=cad.build(dict(stock=model['stock'],features=model.get('features',[])[:first]))
        elif 'member' in model:
            import member
            doc,obj=member.build(model['member'])
        elif 'sheet' in model:
            import sheet
            doc,obj=sheet.build(model['sheet'])
        elif 'exchange' in model:
            import exchange
            doc=App.newDocument('Eksen')
            obj=exchange.add_shape(doc,model['exchange'])
        else:
            import profiles
            doc=App.newDocument('Eksen')
            obj=profiles.make(doc,model['base'])
        anchored={row["id"]:row for row in model.get("draftSketches",[])
                  if "stockFace" in row["spec"].get("plane",{})}
        for group,batch in groupby(history[first:],key=lambda row:row[0]):
            if group=='finishing':
                import finishes
                obj=finishes.make(doc,obj,[step for _,_,step in batch])
            elif group=='operations':
                import profiles
                for _,i,spec in batch:
                    try:
                        # Cutting or adding material can remove the picked point
                        # from the final solid. Resolve its source on the same
                        # input body as this operation, before the boolean.
                        row=anchored.get(spec.get("sourceDraft"))
                        if row and row["spec"]["plane"]["stockFace"]==spec.get("plane",{}).get("stockFace"):
                            import draftsketch13
                            draftsketch13.build(doc,obj,[row])
                        obj=profiles.make(doc,spec,obj)
                    except ValueError as e: raise ValueError(f'{i+1}. eskiz işlemi · {e}') from None
            else:
                for _,i,feature in batch:
                    obj=cad.append_cut(doc,obj,feature,i+1)
        doc.recompute()
        for item in doc.Objects:
            if hasattr(item,'Shape'):item.Visibility=item.Name==obj.Name
        solid=obj.Shape
        if solid.isNull() or len(solid.Solids)!=1 or not solid.isValid() or solid.Volume<=0:
            raise ValueError('İşlemler tek bir geçerli katı oluşturmadı.')
        if model.get('draftSketches'):
            import draftsketch13
            draftsketch13.build(doc,obj,model['draftSketches'])
        return doc,obj
    except BaseException:
        if doc:App.closeDocument(doc.Name)
        raise

def mesh(obj):
    import finishes,planes,dimension34
    data=cad.mesh(obj)
    data.update(planes.guide_paths(obj.Document))
    import draftsketch13
    paths=draftsketch13.paths(obj.Document)
    if paths:data['draftSketchPaths']=paths
    data['edgeIds']=finishes.edge_ids(obj,data)
    planes.attach(obj,data)
    try:
        data['measure34']=dimension34.measure(obj.Shape,data)
    except Exception:
        # Measurement metadata is optional on unsupported imported topology.
        data['measure34']=dict(edges=[None]*len(data['edges']),faces={})
    return data

def cam_model(model):
    """Return only geometry representable exactly by the existing CAM planner."""
    model=treeops.active(model)
    if model.get('sketchOnly') or model.get('member') or model.get('sheet') or model.get('components') or model.get('finishing') or 'exchange' in model:
        return None
    for spec in [model.get('base',{}),*model.get('operations',[])]:
        if (spec.get('kind') in ('loft','sweep') or 'plane' in spec or 'pattern' in spec
                or spec.get('end','blind')!='blind' or spec.get('innerProfiles')
                or spec.get('start') or spec.get('thin') or spec.get('taper')
                or (spec.get('profile',{}).get('type')=='polygon' and
                    (spec['profile'].get('r') or spec['profile'].get('radii') or spec['profile'].get('bulges')))
                or spec.get('profile',{}).get('type') in ('slot','ellipse')):
            return None
    features=[]
    stock=model.get('stock')
    if stock is None:
        base=model.get('base',{})
        if base.get('kind')!='extrude' or base['length']<=0 or base['z']!=0:return None
        profile=base['profile']
        if profile['type']=='circle':
            if profile['x']!=0 or profile['y']!=0:return None
            stock=dict(type='disc',t=base['length'],w=2*profile['r'])
        else:
            pts=profile['points']
            x,y=map(abs,pts[0])
            if len(pts)!=4 or set(map(tuple,pts))!={(i*x,j*y) for i in (-1,1) for j in (-1,1)}:return None
            stock=dict(type='rect',w=2*x,h=2*y,t=base['length'],r=0)
    for group,i,step in treeops.ordered(model):
        if group=='features':
            features.append(step)
            continue
        if (step['kind']!='extrude' or step['mode']!='cut' or step['z']!=0 or
                step['length']<=0 or step['profile']['type']!='circle'):
            return None
        p=step['profile']
        features.append(dict(type='hole',id=f'@bore{i}',x=p['x'],y=p['y'],d=2*p['r'],
            through=step['length']>=stock['t'],depth=step['length']))
    try:
        return cad.validate(dict(stock=stock,features=features))
    except ValueError:
        return None
