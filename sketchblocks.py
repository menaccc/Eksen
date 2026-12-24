"""Named sets of sketch contours. Profiles hold geometry, blocks hold membership and local origin."""
import unicodedata

def validate(raw, spec, number):
    count=1+len(spec.get('innerProfiles', []))
    if not isinstance(raw, list) or len(raw)>count or raw and spec.get('open'):
        raise ValueError('Bloklar yalnız kapalı profillerde tanımlanabilir.')
    names,claimed,rows=set(),set(),[]
    for block in raw:
        if not isinstance(block,dict):
            raise ValueError('Blok verisi geçersiz.')
        name=block.get('name')
        if (not isinstance(name,str) or not 1<=len(name.strip())<=48
                or any(unicodedata.category(c).startswith('C') or c in '<>:/\\|?*"'
                       for c in name)):
            raise ValueError('Blok adı için en fazla 48 yazılabilir karakter girin.')
        name=name.strip()
        if name in names:
            raise ValueError('Blok adları farklı olmalı.')
        names.add(name)
        at=block.get('origin')
        if not isinstance(at,list) or len(at)!=2:
            raise ValueError('Blok ekleme noktasının iki koordinatı olmalı.')
        origin=[number(v,'Blok ekleme noktası') for v in at]
        indices=block.get('members')
        if not isinstance(indices,list) or not 1<=len(indices)<=count:
            raise ValueError('Blok için en az bir kapalı profil seçin.')
        for i in indices:
            if type(i) is not int or not 0<=i<count or i in claimed:
                raise ValueError('Her profil tek bir blokta yer alabilir.')
            claimed.add(i)
        rows.append(dict(name=name,members=sorted(indices),origin=origin))
    return rows
