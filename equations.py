"""Bounded dimension expressions for Eksen plates, discs, holes and pockets."""
import math
import re


MAX_VARIABLES, MAX_LINKS, MAX_LENGTH = 32, 128, 192
_NAME = r"[A-Za-zÇĞİÖŞÜçğıöşü][A-Za-z0-9_ÇĞİÖŞÜçğıöşü]*"
_TOKEN = re.compile(r"(?P<num>(?:[0-9]+(?:[.,][0-9]*)?|[.,][0-9]+)(?:[eE][+-]?[0-9]+)?)"
                    + r"|(?P<name>" + _NAME + r")|<=|>=|!=|==|[();+*/<>-]|\s+")
_UNITS = {'mm':1., 'cm':10., 'm':1000., 'in':25.4, 'deg':1., 'rad':180/math.pi}
_ARITY = {'sqrt':1,'kök':1,'mutlak':1,'sin':1,'cos':1,'tan':1,'round':1,
          'min':2,'max':2,'pow':2,'if':3,'eğer':3}


def _bounded(value):
    if not math.isfinite(value) or abs(value) > 1.e9:
        raise ValueError("Değer ±1 milyar sınırını aşıyor.")
    return value


def _parse(raw):
    """Parse a small numeric language. Semicolons separate arguments, commas may be decimals."""
    if type(raw) in (int, float):
        if not -1.e9 <= raw <= 1.e9:
            raise ValueError("Sayı aralık dışında.")
        raw = str(raw)
    if not isinstance(raw, str) or len(raw) > MAX_LENGTH:
        raise ValueError(f"İfade en fazla {MAX_LENGTH} karakter olabilir.")
    text = raw.strip().removeprefix("=").strip()
    text = text.replace("−", "-").replace("×", "*").replace("÷", "/")
    tokens = []
    index = 0
    while index < len(text):
        m = _TOKEN.match(text,index)
        if not m:
            raise ValueError("Denklemde geçersiz işaret var.")
        index = m.end()
        if not m.group().isspace():
            tokens.append((m.lastgroup,m.group()))
    tokens.append((None,''))
    pos = 0

    def peek():
        return tokens[pos][1]

    def take():
        nonlocal pos
        if not peek():
            raise ValueError("Denklem eksik.")
        pos += 1
        return tokens[pos-1]

    def expect(t):
        if peek()!=t:
            raise ValueError(f"Beklenen işaret · {t}")
        take()

    def atom(depth):
        if depth > 16:
            raise ValueError('İç içe en fazla 16 parantez kullanılabilir.')
        kind,t = take()
        if t in ('-','+'):
            return ('sign',t,atom(depth))
        if t == '(':
            v = expr(depth+1)
            expect(')')
            return v
        if kind == 'num':
            num = _bounded(float(t.replace(',','.')))
            if peek() in _UNITS:
                num = _bounded(num * _UNITS[take()[1]])
            return ('num',num)
        if kind == 'name':
            if peek() != '(':
                return ('name',t)
            fn = t.lower()
            if fn not in _ARITY:
                raise ValueError(f'İşlev tanınmıyor · {t}')
            take()
            args = [expr(depth+1)]
            for _ in range(_ARITY[fn]-1):
                expect(';')
                args.append(expr(depth+1))
            expect(')')
            return ('fn',fn,args)
        raise ValueError('Değer veya değişken bekleniyor.')

    def product(depth):
        node = atom(depth)
        while peek() in ('*','/'):
            node = ('op',take()[1],node,atom(depth))
        return node

    def addition(depth):
        node = product(depth)
        while peek() in ('+','-'):
            node = ('op',take()[1],node,product(depth))
        return node

    def expr(depth):
        node = addition(depth)
        if peek() in ('<','>','<=','>=','==','!='):
            node = ('op',take()[1],node,addition(depth))
        return node

    root = expr(0)
    if peek():
        raise ValueError('İfade sonunu, birimleri ve işaretleri kontrol edin.')
    return text, root


def _calculate(root, lookup):
    def calc(node):
        kind, op = node[:2]
        if kind == 'num':
            return op
        if kind == 'name':
            return lookup(op)
        if kind == 'sign':
            return (-1 if op=='-' else 1) * calc(node[2])
        if kind == 'fn':
            args = node[2]
            a = calc(args[0])
            if op in ('if','eğer'):
                return calc(args[1] if a else args[2])
            try:
                if op in ('sqrt','kök'): result = math.sqrt(a)
                elif op == 'mutlak': result = abs(a)
                elif op == 'round': result = round(a)
                elif op == 'sin': result = math.sin(math.radians(a))
                elif op == 'cos': result = math.cos(math.radians(a))
                elif op == 'tan':
                    if abs(math.cos(math.radians(a)))<1e-12:
                        raise ValueError
                    result = math.tan(math.radians(a))
                elif op == 'max': result = max(a,calc(args[1]))
                elif op == 'min': result = min(a,calc(args[1]))
                else: result = math.pow(a,calc(args[1]))
            except (ArithmeticError,ValueError) as e:
                if isinstance(e,ValueError) and str(e) and str(e)!='math domain error':
                    raise
                raise ValueError(f'{op} işlevi için geçersiz değer.') from None
            return _bounded(result)
        a,b = calc(node[2]),calc(node[3])
        if op == '+': return _bounded(a+b)
        if op == '-': return _bounded(a-b)
        if op == '*': return _bounded(a*b)
        if op == '/':
            if b == 0:
                raise ValueError('Sıfıra bölme yapılamaz.')
            return _bounded(a/b)
        return float({'<':a<b,'>':a>b,'<=':a<=b,'>=':a>=b,'==':a==b,'!=':a!=b}[op])
    try:
        return calc(root)
    except RecursionError:
        raise ValueError('Denklemleri daha kısa ifadelere ayırın.') from None


def _targets(model):
    """Copy only the editable records. A user string never indexes an arbitrary field."""
    stock, features = model.get("stock"), model.get("features", [])
    if (not isinstance(stock, dict) or stock.get("type") not in ("rect", "disc")
            or any(k in model for k in ("base", "member", "sheet", "exchange", "components"))):
        raise ValueError("Denklemler yalnızca plaka ve disk parçalarında kullanılabilir.")
    if not isinstance(features, list) or len(features) > 64:
        raise ValueError("Delik ve cep listesi geçersiz.")
    model["stock"] = stock.copy()
    fields = ("w", "h", "t", "r") if stock["type"] == "rect" else ("w", "t")
    result = {"stock." + k: (model["stock"], k) for k in fields}
    model["features"] = []
    ids = {"stock"}
    for feature in features:
        key = feature.get("id") if isinstance(feature, dict) else None
        if (not isinstance(key, str) or not key or len(key) > 96 or key in ids
                or feature.get("type") not in ("hole", "pocket")):
            raise ValueError("Delik veya cep kimliği geçersiz.")
        ids.add(key)
        item = feature.copy()
        model["features"].append(item)
        hole = item["type"] == "hole"
        fields = ("x", "y", "d") if hole else ("x", "y", "w", "h", "r")
        if not item.get("through", hole):
            fields += ("depth",)
        result.update({key + "." + k: (item, k) for k in fields})
    return result


def resolve(model):
    """Return a dimensioned input model plus persistent settings, before CAD validation."""
    if not isinstance(model, dict):
        raise ValueError("Parça modeli geçersiz.")
    if "equations" not in model:
        return model, None
    updated = model.copy()
    settings = updated.pop("equations")
    if settings is None:
        return updated, None
    if not isinstance(settings, dict) or set(settings) - {"variables", "links"}:
        raise ValueError("Denklem ayarları geçersiz.")
    variables, links = settings.get("variables", []), settings.get("links", [])
    if (not isinstance(variables, list) or len(variables) > MAX_VARIABLES
            or not isinstance(links, list) or len(links) > MAX_LINKS):
        raise ValueError(f"En fazla {MAX_VARIABLES} değişken ve {MAX_LINKS} ölçü bağlantısı ekleyin.")
    if not variables and not links:
        return updated, None
    targets = _targets(updated)
    definitions, values, pending = {}, {}, set()
    normalized = {"variables": [], "links": []}
    for i, row in enumerate(variables, 1):
        name = row.get("name") if isinstance(row, dict) else None
        if (not isinstance(name, str) or len(name) > 32 or not re.fullmatch(_NAME, name)
                or name in definitions):
            raise ValueError(f"{i}. değişken adı geçersiz veya yineleniyor. Harfle başlayın.")
        try:
            expr, definitions[name] = _parse(row.get("expr"))
        except ValueError as error:
            raise ValueError(f"{name} · {error}") from None
        normalized["variables"].append(dict(name=name, expr=expr))

    def lookup(name):
        if name not in definitions:
            raise ValueError(f"Tanımsız değişken · {name}")
        if name in pending:
            raise ValueError(f"Döngüsel bağlantı · {name}")
        if name not in values:
            pending.add(name)
            values[name] = _calculate(definitions[name], lookup)
            pending.remove(name)
        return values[name]

    for row in normalized["variables"]:
        row["value"] = lookup(row["name"])
    seen = set()
    for i, row in enumerate(links, 1):
        target = row.get("target") if isinstance(row, dict) else None
        if not isinstance(target, str) or target not in targets:
            raise ValueError(f"{i}. ölçü artık geçerli değil. Önce Denklemler'den bağlantıyı kaldırın.")
        if target in seen:
            raise ValueError(f"{i}. ölçü zaten bağlı. Her ölçüye tek denklem girin.")
        seen.add(target)
        record, key = targets[target]
        try:
            expr, tokens = _parse(row.get("expr"))
            if type(row.get("off",False)) is not bool:
                raise ValueError('Bastırma durumu geçersiz.')
            if not row.get("off"):
                record[key] = _calculate(tokens, lookup)
        except ValueError as error:
            raise ValueError(f"{i}. ölçü · {error}") from None
        normalized["links"].append(dict(target=target, expr=expr, **({"off":True} if row.get("off") else {})))
    return updated, normalized
