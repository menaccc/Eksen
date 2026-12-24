"""Bounded design-table calculations. Explicit dimension references only."""
from copy import deepcopy
from math import isfinite
from time import monotonic

import FreeCAD as App
import parts

LIMIT = 36
COLS = 8


def _dimensions(m, density):
    fields = {}
    def put(key, label, obj, field, unit='mm', special='number'):
        if field not in obj:
            return
        val = obj[field]
        if special == 'off':
            val = int(bool(val.get('off')))
        if special == 'variable':
            val = obj['value']
        if type(val) in (int, float) and isfinite(val):
            fields[key] = (dict(id=key, label=label, value=val, unit=unit, kind=special), obj, field)

    eq = m.get('equations', {})
    locked = {x['target'] for x in eq.get('links', []) if not x.get('off')}
    for var in eq.get('variables', []):
        put('var.'+var['name'], 'Değişken · '+var['name'], var, 'expr', '', 'variable')
    labels = dict(w='Genişlik', h='Yükseklik', t='Kalınlık', r='Yarıçap', d='Çap',
                  x='X', y='Y', z='Z ofseti', depth='Derinlik', angle='Açı', length='Boy',
                  k='K katsayısı', rx='X yarıçapı', ry='Y yarıçapı')
    def dimensions(title, prefix, record, keys, blocked=''):
        for key in keys:
            if blocked and blocked+'.'+key in locked:
                continue
            label = 'Çap' if record.get('type') == 'disc' and key == 'w' else labels[key]
            unit = '°' if key == 'angle' else '' if key == 'k' else 'mm'
            put(prefix+'.'+key, title+' · '+label, record, key, unit)

    def off(name, prefix, obj):
        # Add the temporary annotation only on the detached input model.
        obj.setdefault('node', {})
        put(prefix+'.off', name+' · Bastır', obj, 'node', '', 'off')

    for key, name in [('stock', 'Gövde'), ('member', 'Profil'), ('sheet', 'Sac')]:
        if key in m:
            keys = ('t', 'w') if m[key]['type'] == 'disc' else ('t', 'w', 'h', 'd', 'r', 'length', 'angle', 'k')
            dimensions(name, key, m[key], keys, key)
    for i, obj in enumerate(m.get('features', []), 1):
        name = obj.get('node', {}).get('label') or ('Delik ' if obj['type']=='hole' else 'Cep ') + str(i)
        prefix = 'cut.' + obj['id']
        keys = ['d','w','h','r','x','y']
        if not obj['through']:
            keys.append('depth')
        dimensions(name, prefix, obj, keys, obj['id'])
        off(name, prefix, obj)
    for i, obj in enumerate([m.get('base'), *m.get('operations', [])]):
        if not obj:
            continue
        prefix = 'step.'+str(i)+'.'+obj['kind']
        name = obj.get('node',{}).get('label') or ('Ana eskiz' if not i else 'Eskiz '+str(i))
        if i:
            off(name, prefix, obj)
        if obj['kind'] in ('extrude', 'revolve'):
            dims = ['angle'] if obj['kind']=='revolve' else ['length'] if obj.get('end','blind') in ('blind','mid') else []
            dimensions(name, prefix, obj, dims)
            if not obj.get('relations'):
                dimensions(name, prefix+'.profile', obj['profile'], ['r','rx','ry','w','h','x','y'])
    for i, obj in enumerate(m.get('finishing', []), 1):
        prefix = 'finish.'+str(i)+'.'+obj['type']
        name = obj.get('node',{}).get('label') or 'Son işlem '+str(i)
        off(name, prefix, obj)
        if obj['type'] in ('fillet','chamfer'):
            put(prefix+'.value', name+' · Ölçü', obj, 'value')
    put('density','Yoğunluk',density,'rho','kg/m³')
    return fields


def _num(value, low=-1.e9, high=1.e9):
    if type(value) not in (int,float) or not low <= value <= high:
        raise ValueError('Sayısal değer aralık dışında.')
    return value


def _sample(model, rho, columns, row, settings, models):
    if not isinstance(row, list) or len(row)!=len(columns):
        raise ValueError('Satır uzunluğu hatalı.')
    candidate = deepcopy(model)
    material = {'rho':rho}
    fields = _dimensions(candidate, material)
    for key, value in zip(columns, row):
        if value is None:  # empty cells inherit the source dimension or equation
            continue
        value = _num(value)
        info, obj, name = fields[key]
        if info['kind']=='off':
            if value not in (0,1):
                raise ValueError('Bastırma için 0 veya 1 girin.')
            obj[name]['off'] = bool(value)
        elif info['kind']=='variable':
            obj[name] = str(value)
        else:
            obj[name] = value
    rho = _num(material['rho'], .001, 1e6)
    candidate = parts.validate(candidate)
    doc, obj = parts.build(candidate)
    try:
        shape = obj.Shape
        bbox = shape.optimalBoundingBox(False, False)
        size = [bbox.XLength,bbox.YLength,bbox.ZLength]
        span = max(size)
        mass = shape.Volume * rho * 1e-6  # mm³ * kg/m³ -> g
        failed = []
        if mass < settings['minMass']-1e-7:failed.append('Alt kütle')
        if settings['maxMass'] and mass > settings['maxMass']+1e-7:failed.append('Üst kütle')
        if settings['maxSpan'] and span > settings['maxSpan']+1e-6:failed.append('Dış ölçü')
        out = dict(density=rho,mass=mass,volume=shape.Volume/1000,area=shape.Area/100,
                   size=size,span=span,failed=failed)
        if models:
            out['model'] = candidate
        return out
    finally:
        App.closeDocument(doc.Name)


def run(data):
    if not isinstance(data,dict):
        raise ValueError('Geçersiz tasarım tablosu.')
    model = parts.validate(data.get('model'))
    if 'exchange' in model:
        raise ValueError('Parametrik bir parça açın. İçe alınan gövdede önce unsurları tanıyın.')
    rho = _num(data.get('density',7850), .001, 1e6)
    fields = _dimensions(deepcopy(model),{'rho':rho})
    mode = data.get('mode','schema')
    if mode=='schema':
        return {'fields':[v[0] for v in fields.values()]}
    cols = data.get('columns')
    rows = data.get('rows')
    if mode not in ('evaluate','models') or not isinstance(cols,list) or not 1 <= len(cols) <= COLS or any(
            not isinstance(c,str) or c not in fields for c in cols) or len(set(cols)) != len(cols):
        raise ValueError('Güncel modelden 1–8 farklı sütun seçin.')
    if not isinstance(rows,list) or not 1<=len(rows)<= (19 if mode=='models' else LIMIT):
        raise ValueError('En çok 36 satır veya 19 yeni varyant seçin.')
    settings = {k:_num(data.get(k,0),0,1.e13) for k in ('minMass','maxMass','maxSpan','target')}
    if settings['maxMass'] and settings['maxMass'] < settings['minMass']:
        raise ValueError('Kütle sınırlarını kontrol edin.')
    goals = dict(light=lambda s:s['mass'], heavy=lambda s:-s['mass'], compact=lambda s:s['span'],
                 area=lambda s:s['area'], target=lambda s:abs(s['mass']-settings['target']))
    goal = data.get('goal','light')
    if not isinstance(goal,str) or goal not in goals:
        raise ValueError('Geçersiz hedef.')
    start = monotonic()
    results = []
    for row in rows:
        if monotonic()-start > 65:
            raise ValueError('Hesap süresi aşıldı. Satır sayısını azaltın.')
        try:
            result = _sample(model, rho, cols, row, settings, mode=='models')
        except (ValueError, RuntimeError, ArithmeticError) as e:
            result = {'error':str(e)[:300] or 'Katı hesaplanamadı.'}
        results.append(result)
    valid = [i for i,x in enumerate(results) if not x.get('error') and not x['failed']]
    return dict(rows=results, best=min(valid,key=lambda i:goals[goal](results[i]),default=None))
