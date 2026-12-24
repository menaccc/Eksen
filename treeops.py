"""Persist annotations on the actual features. Compile an active feature list for CAD and CAM."""
def annotate(raw,clean):
    for group in ('features','operations','finishing'):
        for old,new in zip(raw.get(group) or [],clean.get(group) or []):
            if 'node' not in old:continue
            info=old['node']
            if not isinstance(info,dict):raise ValueError('Geçersiz unsur bilgisi.')
            out={}
            for k in ['label','folder']:
                if not isinstance(info.get(k,''),str):raise ValueError('Unsur adı metin olmalı.')
                text=info.get(k,'').strip()
                if len(text)>64 or (text and not text.isprintable()):raise ValueError('Unsur adı en çok 64 görünür karakter olabilir.')
                if text:out[k]=text
            if type(info.get('off',False)) is not bool:raise ValueError('Bastırma seçimi geçersiz.')
            if info.get('off'):out['off']=True
            if out:new['node']=out
    groups=raw.get('folders9',[])
    if (not isinstance(groups,list) or len(groups)>256 or
        any(not isinstance(g,str) or not g.strip() or not g.isprintable() or len(g)>64 for g in groups)):
        raise ValueError('Klasör listesi geçersiz.')
    groups=[g.strip() for g in groups]
    if len(set(groups))!=len(groups):raise ValueError('Klasör adları benzersiz olmalı.')
    if groups:clean['folders9']=groups
    return clean

def positions(features,total):
    """Only a newly appended, unpositioned last row can inherit its slot."""
    cursor=0
    for i,cut in enumerate(features):
        end=cut.get('after9',cursor if i==len(features)-1 else 0)
        if type(end) is not int or not cursor<=end<=total:
            raise ValueError(f'{i+1}. delik veya cep için işlem sırası geçersiz. '
                             f'Sıra {cursor} ile {total} arasında bir tam sayı olmalı.')
        yield end
        cursor=end


def ordered(model):
    """Yield (group, original index, row) in physical build order.

    finishCount counts finishes before a sketch. after9 counts both sketches
    and finishes before a stock cut. Stock cuts never increment either count.
    """
    finishes=model.get('finishing',[])
    history=[]
    cursor=0
    for i,op in enumerate(model.get('operations',[])):
        end=op.get('finishCount',len(finishes) if 'plane' in op else cursor)
        history.extend(('finishing',j,finishes[j]) for j in range(cursor,end))
        history.append(('operations',i,op))
        cursor=end
    history.extend(('finishing',j,finishes[j]) for j in range(cursor,len(finishes)))
    cursor=0
    features=model.get('features',[])
    for i,end in enumerate(positions(features,len(history))):
        yield from history[cursor:end]
        yield 'features',i,features[i]
        cursor=end
    yield from history[cursor:]


def active(model):
    if model.get('components'):return model
    def on(x):return not x.get('node',{}).get('off')
    if all(on(x) for k in ('features','operations','finishing') for x in model.get(k,[])):
        return model
    ret=dict(model,features=[],operations=[],finishing=[])
    for group,_,row in ordered(model):
        if not on(row):continue
        if group=='operations':
            row=dict(row,finishCount=len(ret['finishing']))
        elif group=='features':
            before=len(ret['operations'])+len(ret['finishing'])
            if before or 'after9' in row:
                row=dict(row,after9=before)
        ret[group].append(row)
    for key in ('operations','finishing'):
        if not ret[key]:ret.pop(key)
    return ret
