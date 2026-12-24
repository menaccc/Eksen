"""Batch cost worksheet. Rates, process times and impact factors are explicit inputs."""
import math

import FreeCAD as App
import parts

METHODS=('mill','sheet','print','mold','cast','weld','assembly')


def _number(v,label,lo=0,hi=1e8):
    if type(v) not in (int,float) or not lo<=v<=hi:
        raise ValueError(f'{label} için {lo:g}–{hi:g} arasında bir sayı girin.')
    return v


def _measures(model,rho):
    doc,obj=parts.build(model)
    try:
        s=obj.Shape
        box=s.optimalBoundingBox(False,False)
        return s.Volume*rho*1e-9,[box.XLength,box.YLength,box.ZLength]
    finally:
        App.closeDocument(doc.Name)


def _sheet(s,rho):
    import sheet
    w,_,centers=sheet.flat(s)
    # Buy the enclosing blank but price the net cutting path, inner loops included.
    if any(s.get(key) for key in ('outline','holes','corner','vmark','relief')):
        # s has already been resolved against its source. This standalone
        # pricing copy does not carry the project's sketch collection.
        snapshot={k:v for k,v in s.items() if k not in ('sourceDraft','linkedDraft')}
        length=sheet.request(dict(model=dict(sheet=snapshot)))['cutLength']
    else:
        length=2*(w+s['length'])
    return dict(stockKg=w*s['length']*s['t']*rho*1e-9,
                stock=[w,s['length'],s['t']],bends=len(centers),cutM=length/1000)


def run(data):
    if not isinstance(data,dict) or not isinstance(data.get('model'),dict):
        raise ValueError('Parça verisi eksik.')
    raw=data['model']
    spec=data.get('costs')
    if not isinstance(spec,dict) or spec.get('method') not in METHODS:
        raise ValueError('İmalat yöntemi seçin.')
    def num(k,label,low=0,high=1e8):
        return _number(spec.get(k,0),label,low,high)
    method=spec['method']
    multi='components' in raw
    if multi and method not in ('weld','assembly') or not multi and method=='assembly':
        raise ValueError('Montaj için montaj veya kaynaklı imalat seçin.')
    qty=num('qty','Adet',1,1000000)
    if int(qty)!=qty:raise ValueError('Adet tam sayı olmalı.')
    price=num('price','Malzeme fiyatı')
    extra=num('extra','Malzeme payı',0,1000)
    rho=_number(data.get('density',7850),'Yoğunluk',.001,1e6)
    details={}
    if multi:
        import assembly
        model=assembly.validate(raw,parts.validate)
        rows=model['components']
        densities=data.get('densities',[rho]*len(rows))
        prices=spec.get('prices',[])
        if (not isinstance(densities,list) or len(densities)!=len(rows) or not isinstance(prices,list)
                or prices and len(prices)!=len(rows)):
            raise ValueError('Bileşen satırları değişmiş. Maliyeti tekrar oluşturun.')
        breakdown=[]
        for i,row in enumerate(rows):
            density=_number(densities[i],'Bileşen yoğunluğu',.001,1e6)
            kg,_=_measures(row['model'],density)
            unit=price
            if prices:
                rec=prices[i]
                if not isinstance(rec,dict) or rec.get('id')!=row['id']:
                    raise ValueError('Bileşen fiyatlarını kontrol edin.')
                if rec.get('price') is not None:unit=_number(rec['price'],'Bileşen fiyatı')
            breakdown.append(dict(id=row['id'],name=row['name'],kg=kg,price=unit,amount=unit*kg))
        net=stock=sum(r['kg'] for r in breakdown)
        base=sum(r['amount'] for r in breakdown)
        details['parts']=breakdown
    else:
        model=parts.validate(raw)
        net,dims=_measures(model,rho)
        stock=net
        if method=='mill':
            pad=num('pad','Yüz başına pay',0,10000)
            stockSpec=model.get('stock',{})
            dimensions=[x+2*pad for x in dims]
            if stockSpec.get('type')=='disc' and not model.get('operations') and not model.get('finishing'):
                w=stockSpec['w']+2*pad
                dimensions=[w,w,stockSpec['t']+2*pad]
                volume=math.pi*(w/2)**2*dimensions[2]
                details['round']=True
            else:
                volume=math.prod(dimensions)
            stock=volume*rho*1e-9
            details['stock']=dimensions
        elif method=='sheet':
            if 'sheet' not in model or model.get('operations') or model.get('finishing'):
                raise ValueError('Sac maliyeti için ek işlemi olmayan bir Sac levha modeli seçin.')
            details.update(_sheet(model['sheet'],rho))
            stock=details['stockKg']
        elif method=='print':
            stock=num('grams','Dilimleyici ağırlığı',.001)/1000
        base=price*stock

    cycle=num('minutes','Çevrim süresi',0,1e6)
    if spec.get('auto') and method=='mill':
        import jobs
        report=jobs.run(parts.cam_model(model),{'jobs':data.get('jobs'),'action':'check'})
        cycle+=report['seconds']/60
        details.update(camSeconds=report['seconds'],warnings=report['warnings'])
    if method=='mold':
        cavities=num('cavities','Kalıp göz sayısı',1,1000)
        if int(cavities)!=cavities:raise ValueError('Göz sayısı tam sayı olmalı.')
        cycles=math.ceil(qty/cavities)
    else:cycles=qty
    hours=cycle*cycles/60
    kg=stock*(1+extra/100)*qty
    material=base*(1+extra/100)*qty
    setup=num('setup','Hazırlık süresi')/60*num('setupRate','Hazırlık ücreti')+num('fixed','Parti sabit gideri')
    machine=hours*num('rate','Tezgâh ücreti')
    operation=0
    if method=='sheet':
        operation=qty*(details['bends']*num('bend','Büküm bedeli')+details['cutM']*num('cut','Kesim ücreti'))
    elif method=='weld':
        operation=qty*num('weldM','Kaynak uzunluğu')*num('weldRate','Kaynak ücreti')
    energy=hours*num('kw','Güç',0,1e6)
    tariff=energy*num('tariff','Enerji birim fiyatı')
    carbon=energy*num('co2','Enerji katsayısı')+kg*num('co2kg','Malzeme katsayısı')
    operations=spec.get('extras',[])
    if not isinstance(operations,list) or len(operations)>12:
        raise ValueError('En fazla 12 özel işlem girin.')
    special=[]
    for item in operations:
        label=item.get('name') if isinstance(item,dict) else None
        if not isinstance(label,str) or not label.strip() or not label.isprintable() or len(label)>60 or item.get('basis') not in ('one','all'):
            raise ValueError('Özel işlem için bir ad ve birim seçin.')
        amount=_number(item.get('value'),'Özel işlem bedeli')*(qty if item['basis']=='one' else 1)
        special.append(dict(name=label.strip(),amount=amount))
    total=material+machine+setup+tariff+operation+sum(i['amount'] for i in special)
    quote=total*(1+num('markup','Maliyete ek oran',0,10000)/100)
    return dict(qty=qty,cycles=cycles,netKg=net,stockKg=stock,kg=kg,hours=hours,kwh=energy,co2=carbon,
                material=material,machine=machine,setup=setup,tariff=tariff,operation=operation,extras=special,
                cost=total,unitCost=total/qty,quote=quote,unitQuote=quote/qty,details=details)
