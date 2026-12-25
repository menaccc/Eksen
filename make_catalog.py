"""Build the bundled reference from the source list & tracked capabilities."""
import re
import json
from pathlib import Path
ROOT=Path(__file__).resolve().parent
def build(status,changes=()):
    sections={}
    rows=[]
    for line in (ROOT/'KAPSAM.md').read_text(encoding='utf8').splitlines():
        h=re.fullmatch('## ([A-Z]{3}) · (.+)',line)
        if h:
            section=h[1]
            sections[section]=dict(title=h[2],sources=[])
        m=re.fullmatch(r'\| ([A-Z]{3}-\d{3}) \| ([^|]+) \| ([^|]+) \|',line)
        if m:
            assert section==m[1][:3]
            state,note=status.get(m[1],('Bekliyor',''))
            rows.append([m[1],m[2],m[3],state,note])
        elif sections and line.startswith('['):
            sections[section]['sources']+=re.findall(r'\[([^\]]+)\]\((https://[^)]+)\)',line)
    assert len(rows)==len({r[0] for r in rows})==1429
    assert len(sections)==35
    assert not (set(status)-{r[0] for r in rows})
    assert all(r[3] in ('Var','Kısmi','Bekliyor') for r in rows)
    data='window.EksenList='+json.dumps({'rows':rows,'sections':sections,'changes':sorted(changes)},separators=(',',':'),ensure_ascii=False).replace('</','<\\/')+';'
    u=ROOT/'ui'
    (u/'catalog-data.js').write_text(data,encoding='utf-8')
    script=(u/'catalog.js').read_text(encoding='utf-8')
    styles=(u/'catalog.css').read_text(encoding='utf-8')
    html='''<!doctype html><html lang="tr"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Eksen 0.48.1 Beta · Deneme listesi</title>
<style>body{margin:0;background:#f2f5f9;color:#193149}'''+styles+'''</style></head>
<body><main class="catalog" id="standalone"></main><script>'''+data+'\n'+script+'''</script></body></html>'''
    (ROOT/'Eksen_0.45_Deneme_Listesi.html').write_text(html,encoding='utf8')
    print({s:sum(r[3]==s for r in rows) for s in ('Var','Kısmi','Bekliyor')})
if __name__=='__main__':
    from status import status
    from importlib import import_module
    changed=set()
    for f in sorted(ROOT.glob("status_*.py")):
        rows=import_module(f.stem).status
        if f.stem.startswith("status_zzzzzzzzzzzz"):changed.update(rows)
        status.update(rows)
    build(status,changed)
