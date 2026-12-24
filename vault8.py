"""Single-user local revision archive with immutable snapshots and optimistic checkout."""
import hashlib
import json
import secrets
import sqlite3
import time
from pathlib import Path
from contextlib import closing

ROOT=Path.home()/'.eksen'
MAX_PROJECT=32*1024**2
MAX_TOTAL=512*1024**2
STATES={'draft':['review'],'review':['draft','approved'],'approved':['draft']}
SCHEMA="""
CREATE TABLE IF NOT EXISTS vaults(id INTEGER PRIMARY KEY,name TEXT UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY,vault INTEGER NOT NULL,title TEXT NOT NULL,
    head INTEGER NOT NULL,stage TEXT NOT NULL,lock TEXT,UNIQUE(vault,title));
CREATE TABLE IF NOT EXISTS versions(item INTEGER NOT NULL,seq INTEGER NOT NULL,rev TEXT NOT NULL,
    edited INTEGER NOT NULL,note TEXT NOT NULL,digest TEXT NOT NULL,summary TEXT NOT NULL,payload BLOB NOT NULL,
    PRIMARY KEY(item,seq), UNIQUE(item,rev));
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,item INTEGER NOT NULL,seq INTEGER NOT NULL,
    edited INTEGER NOT NULL,action TEXT NOT NULL,info TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS tasks(id INTEGER PRIMARY KEY,item INTEGER NOT NULL,seq INTEGER NOT NULL,
    kind TEXT NOT NULL,text TEXT NOT NULL,done INTEGER NOT NULL DEFAULT 0);
"""
def _title(value,maxlen=80,empty=False):
    if not isinstance(value,str) or (not empty and not value.strip()) or len(value)>maxlen or not value.isprintable():
        if not (empty and value==''):raise ValueError(f'1–{maxlen} karakterlik metin girin.')
    return value.strip()
def _number(n):
    if type(n) is not int or not 1<=n<2**31:raise ValueError('Kayıt numarası geçersiz.')
    return n
def _one(db,sql,*args):
    r=db.execute(sql,args).fetchone()
    if not r:raise ValueError('Kayıt bulunamadı. Listeyi yenileyin.')
    return dict(r)
def _rows(db,sql,*args):
    return list(map(dict,db.execute(sql,args)))
def _dump(obj):
    return json.dumps(obj,ensure_ascii=False,allow_nan=False,separators=(',',':'),sort_keys=True).encode('utf8')
def _fingerprint(obj):
    return hashlib.sha256(_dump(obj)).hexdigest()
def _report(p):
    import parts,assembly
    m=p['model']
    multi='components' in m
    if multi:
        m=assembly.validate(m,parts.validate)
        doc,obj,_=assembly.build(m,parts.build)
    else:
        m=parts.validate(m)
        doc,obj=parts.build(m)
    try:
        bill=[]
        for rec in m.get('components',[]):
            bill.append(dict(name=rec['name'],key=rec['id'],hash=_fingerprint(rec['model'])))
        dims=obj.Shape.optimalBoundingBox(False,False)
        features={}
        for key in ('stock','base','exchange','member','sheet'):
            if key in m:features[key]=_fingerprint(m[key])
        for group in ('features','operations','finishing','components','refs','groups'):
            rows=m.get(group,[])
            if not isinstance(rows,list):continue
            for i,r in enumerate(rows,1):
                name=str(r.get('id',i)) if isinstance(r,dict) else str(i)
                features[f'{group}/{name}']=_fingerprint(r)
        return dict(modelHash=_fingerprint(m),kind='Montaj' if multi else 'Parça',
            volume=round(obj.Shape.Volume,6),size=[round(d,5) for d in (dims.XLength,dims.YLength,dims.ZLength)],
            bom=bill,features=features,metadata={k:_title(p.get('metadata',{}).get(k,''),1000,True)
                for k in ('number','author','revision','description') if isinstance(p.get('metadata'),dict)})
    finally:parts.App.closeDocument(doc.Name)

def _compare(a,b):
    def changes(old,new):
        return {key:('Yeni' if key not in old else 'Kaldırıldı' if key not in new else 'Değişti')
                for key in sorted(old.keys()|new.keys()) if old.get(key)!=new.get(key)}
    return dict(volume=round(b['volume']-a['volume'],6),size=[round(v-u,6) for u,v in zip(a['size'],b['size'])],
                features=changes(a['features'],b['features']),metadata=changes(a['metadata'],b['metadata']),
                bom=changes({x['key']:x for x in a['bom']},{x['key']:x for x in b['bom']}))
def _write(db,item,seq,data):
    p=data.get('project')
    if not isinstance(p,dict) or type(p.get('version'))!=int or not 1<=p['version']<=8 or not isinstance(p.get('model'),dict):
        raise ValueError('Geçerli bir .eksen projesi gerekli.')
    rev=_title(data.get('rev'),32)
    note=_title(data.get('note',''),320,True)
    body=_dump(p)
    if len(body)>MAX_PROJECT:raise ValueError('Proje 32 MB sınırını aşıyor.')
    if db.execute('select coalesce(sum(length(payload)),0) from versions').fetchone()[0]+len(body)>MAX_TOTAL:
        raise ValueError('Yerel kasaların toplam 512 MB sınırı doldu. Önceki sürümler korundu.')
    summary=_dump(_report(p)).decode('utf8')
    db.execute('insert into versions values(?,?,?,?,?,?,?,?)',(item,seq,rev,int(time.time()),note,_fingerprint(p),summary,body))
    db.execute("update items set head=?,stage='draft',lock=null where id=?",(seq,item))
    return rev
def _get(db,i,n):
    row=_one(db,'select summary from versions where item=? and seq=?',i,_number(n))
    return json.loads(row['summary'])
def _activity(db,i,n,action,info=''):
    db.execute('insert into events(item,seq,edited,action,info) values(?,?,?,?,?)',(i,n,int(time.time()),action,info))
def _commit(db,d):
    op=d.get('op')
    if op=='uses9':
        return dict(items=_rows(db,'''select a.name,i.id,i.title,v.seq,v.rev from vaults a join items i on i.vault=a.id join versions v on v.item=i.id order by a.name,i.title,v.seq desc'''))
    if op=='list':
        vaults=_rows(db,'select * from vaults order by name')
        items=_rows(db,"""select i.id,vault,title,head,stage,lock is not null as locked,rev,edited,note,
        (select count(*) from tasks where item=i.id and done=0) as pending,summary,length(payload) as size
        from items i join versions v on i.id=v.item and i.head=v.seq order by edited desc,i.id desc""")
        for it in items:
            s=json.loads(it.pop('summary'))
            it.update(kind=s['kind'],meta=s['metadata'],parts=len(s['bom']),volume=s['volume'])
        return dict(vaults=vaults,items=items,used=db.execute('select coalesce(sum(length(payload)),0) from versions').fetchone()[0])
    if op=='create':
        return dict(id=db.execute('insert into vaults(name) values(?)',(_title(d.get('name')),)).lastrowid)
    if op=='add':
        v=_number(d.get('vault'))
        _one(db,'select id from vaults where id=?',v)
        title=_title(d.get('title'))
        i=db.execute("insert into items(vault,title,head,stage) values(?,?,0,'draft')",(v,title)).lastrowid
        rev=_write(db,i,1,d)
        _activity(db,i,1,'Eklendi',rev)
        return dict(id=i,head=1)
    i=_number(d.get('id'))
    it=_one(db,'select * from items where id=?',i)
    n=it['head']
    if op=='detail':
        seq=_number(d.get('seq',n))
        info=_get(db,i,seq)
        rows=_rows(db,'select seq,rev,edited,note,length(payload) as size,digest from versions where item=? order by seq desc',i)
        uses=[]
        for r in db.execute('select i.title,i.id,v.summary from items i join versions v on i.id=v.item and i.head=v.seq where i.vault=?',(it['vault'],)):
            if i==r['id']:continue
            k=sum(c['hash']==info['modelHash'] for c in json.loads(r['summary'])['bom'])
            if k:uses.append(dict(id=r['id'],title=r['title'],count=k))
        return dict(summary=info,history=rows,uses=uses,events=_rows(db,'select * from events where item=? order by id desc limit 80',i),
                    tasks=_rows(db,'select * from tasks where item=? order by done,id desc',i))
    if op=='compare':return _compare(_get(db,i,d.get('a')),_get(db,i,d.get('b')))
    if op in ('get','checkout'):
        seq=_number(d.get('seq',n))
        v=_one(db,'select payload,digest from versions where item=? and seq=?',i,seq)
        if hashlib.sha256(v['payload']).hexdigest()!=v['digest']:raise ValueError('Sürüm özeti eşleşmiyor.')
        p=json.loads(v['payload'])
        if op=='get':return dict(project=p)
        if it['stage']!='draft' or it['lock'] or seq!=n:raise ValueError('Yalnız kilitsiz güncel taslak teslim alınabilir.')
        token=secrets.token_hex(16)
        db.execute('update items set lock=? where id=?',(token,i))
        _activity(db,i,n,'Teslim alındı')
        return dict(project=p,token=token)
    if d.get('head')!=n:raise ValueError('Güncel sürüm değişti. Listeyi yenileyin.')
    if op in ('cancel','checkin'):
        if not it['lock']:raise ValueError('Önce teslim alın.')
        if d.get('token')!=it['lock'] and not (op=='cancel' and d.get('recover') is True):
            raise ValueError('Kilit başka bir oturuma ait.')
        if op=='cancel':
            db.execute('update items set lock=null where id=?',(i,))
            _activity(db,i,n,'Kilit kaldırıldı')
        else:
            n+=1
            rev=_write(db,i,n,d)
            _activity(db,i,n,'Yeni sürüm',rev)
    elif op=='stage':
        nxt=d.get('stage')
        if nxt not in STATES[it['stage']] or it['lock']:raise ValueError('Geçersiz geçiş. Kilidi ve durumu kontrol edin.')
        if nxt=='approved' and db.execute('select count(*) from tasks where item=? and done=0',(i,)).fetchone()[0]:
            raise ValueError('Açık işleri sonuçlandırın.')
        db.execute('update items set stage=? where id=?',(nxt,i))
        _activity(db,i,n,dict(draft='Taslak',review='İncelemede',approved='Onaylandı')[nxt],_title(d.get('note',''),320,True))
    elif op=='task':
        kind=d.get('kind')
        if kind not in ('Görev','Sorun','Değişiklik'):raise ValueError('İş türü seçin.')
        desc=_title(d.get('text'),320)
        db.execute('insert into tasks(item,seq,kind,text) values(?,?,?,?)',(i,n,kind,desc))
        _activity(db,i,n,kind,desc)
    elif op=='done':
        row=_one(db,'select * from tasks where id=? and item=?',_number(d.get('task')),i)
        if row['done']:raise ValueError('Bu iş zaten kapatıldı.')
        db.execute('update tasks set done=1 where id=?',(row['id'],))
        _activity(db,i,n,'Kapatıldı',row['text'])
    else:raise ValueError('Kasa işlemi geçersiz.')
    return dict(id=i,head=n)
def run(data):
    path=ROOT/'versions.sqlite3'
    if ROOT.is_symlink() or path.is_symlink() or (path.exists() and not path.is_file()):raise ValueError('Yerel kasa klasörü geçersiz.')
    if data.get('op')=='uses9' and not path.exists():return dict(items=[])
    if data.get('op')=='list' and not path.exists():return dict(vaults=[],items=[],used=0)
    ROOT.mkdir(mode=0o700,exist_ok=True)
    path.touch(mode=0o600,exist_ok=True)
    try:
        with closing(sqlite3.connect(path,timeout=5)) as db,db:
            db.row_factory=sqlite3.Row
            db.executescript(SCHEMA)
            db.execute("BEGIN IMMEDIATE")
            return _commit(db,data)
    except sqlite3.IntegrityError as e:raise ValueError('Bu ad veya revizyon zaten kayıtlı.') from e
    except (sqlite3.Error,OSError) as e:raise ValueError('Yerel kasa okunamadı. Önceki sürümler korundu.') from e
