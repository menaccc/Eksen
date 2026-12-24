"""Persist named construction frames independently of transient face IDs."""
import planes


def validate(rows):
    if not isinstance(rows, list) or len(rows) > 64:
        raise ValueError('Bir parçada en fazla 64 referans düzlemi olabilir.')
    clean, names = [], set()
    for i, item in enumerate(rows, 1):
        if not isinstance(item, dict) or not isinstance(item.get('name'), str):
            raise ValueError(f'{i}. referans düzleminin adı eksik.')
        name = item['name'].strip()
        if not name or len(name) > 60 or not name.isprintable():
            raise ValueError('Düzlem adı 1–60 görünür karakter içermeli.')
        key = name.casefold()
        if key in names:
            raise ValueError('Her referans düzlemine farklı bir ad verin.')
        names.add(key)
        frame = planes.validate(item.get('plane'))
        if frame['id'] != 0:
            raise ValueError('Referans düzlemi kalıcı bir yerel çerçeve olmalı.')
        clean.append({'name': name, 'plane': frame})
    return clean
