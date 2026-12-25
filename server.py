"""Eksen: single-user, local-only FreeCAD driver. FreeCAD calls stay on main thread."""
# FreeCAD 26.3 removes imports from __main__ while initializing. Load the
# application under its own module name before importing any native modules.
if __name__ == '__main__':
    from server import main as run_eksen
    raise SystemExit(run_eksen())

import argparse, json, os, queue, secrets, shutil, subprocess
import sys, tempfile, threading, time, traceback, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path as File

ROOT = File(__file__).resolve().parent
UI = ROOT / 'ui'
DLLS = []
def setup_freecad():
    src = os.getenv("EKSEN_FREECAD_BIN")
    bins = ([File(src)] if src else []) + [File(sys.executable).parent, File('/usr/lib/freecad/lib'),
        File('/usr/lib/freecad-python3/lib'), File('/usr/local/lib/freecad/lib')]
    for path in bins:
        if not any(path.glob('FreeCAD.*')): continue
        home = path.parent
        locations = [path,home /'lib',home/'Ext',home/'Mod'/'CAM',home/'Mod'/'Path']
        sys.path[:0]=[str(p) for p in locations if p.is_dir()]
        if hasattr(os,'add_dll_directory'):
            DLLS.append(os.add_dll_directory(str(path)))
        break
    sys.path.insert(0,str(ROOT))
    import FreeCAD, Part
    try:
        import Path as pathlib_fc
        if not hasattr(pathlib_fc,'Path'):raise ImportError
    except (ImportError, AttributeError):
        import PathApp as pathlib_fc
        sys.modules['Path']=pathlib_fc
    return FreeCAD, pathlib_fc

try:
    App, FCPath = setup_freecad()
except ImportError as err:
    print("FreeCAD 1.0+ / CAM bulunamadi. Eksen.cmd veya Eksen.sh kullanin.",file=sys.stderr)
    raise
import cad,cam,parts,exchange,audit,steptransport45
VERSION = '.'.join(App.Version()[:3])
FORMATS = {'fcstd':'FCStd','step':'step','stl':'stl','dxf':'dxf','path':'FCStd'}
def dump(obj):
    return json.dumps(obj,ensure_ascii=False,allow_nan=False,separators=(',',':')).encode('utf-8')

def _cam_solid(model, preview_fallback=False, direction=None):
    """Copy the verified final CAD solid into the planner's G54 frame."""
    import autocam36
    doc,source=parts.build(model)
    try:
        try:
            fit=autocam36.solve(model,source.Shape)
        except ValueError:
            if not preview_fallback:raise
            if direction is None:
                import autopreview36
                fit=autopreview36.placement(model,source.Shape)
            else:
                import complex37
                fit=complex37.placement(model,source.Shape,direction)
        x,y,z=(App.Vector(*v) for v in fit['axes'])
        frame=App.Placement(App.Vector(*fit['zero']),App.Rotation(x,y,z,'ZXY'))
        shape=source.Shape.copy()
        shape.Placement=frame.inverse().multiply(shape.Placement)
        return fit,shape
    finally:
        App.closeDocument(doc.Name)

def compute(endpoint, data, as_object=False, quick=False, transfers=None):
    if endpoint in ('iges','brep','stl','stl-solid'):
        import formats5
        result=formats5.load(data,endpoint,lambda m:compute('mesh',{'model':m},True))
        return result if isinstance(result,bytes) else dump(result)
    if endpoint=='step-part42':
        return dump(exchange.open_part42(data,lambda m:compute('mesh',{'model':m},True)))
    if endpoint in ('step','step-view'):
        result=exchange.open_step(data,lambda m:compute('mesh',{'model':m},True),endpoint=='step-view')
        return result if isinstance(result,bytes) else dump(result)
    if not isinstance(data,dict):raise ValueError('Dosya geçerli değil.')
    if endpoint=='machines38':
        import machines38
        return dump(machines38.handle(data))
    if endpoint=='chat26':
        import chat26
        return dump(chat26.run(data,lambda m,quick:compute("mesh",{"model":m},True,quick)))
    if endpoint=='plan25':
        import plan25
        if data=={"op":"sample"}:
            return dump(plan25.DEMO)
        if set(data)!={"plan"}:
            raise ValueError("Geçerli bir komut planı gönderin.")
        return dump(plan25.preview(data["plan"],lambda m:compute("mesh",{"model":m},True)))
    if endpoint=='spline-check':
        import splinecheck23
        return dump(splinecheck23.measure(data.get('spec')))
    if endpoint=='spline-knot':
        import splinedraft18
        spec=data.get('spec')
        if not isinstance(spec,dict) or not isinstance(spec.get('profile'),dict):
            raise ValueError('Spline profili geçersiz.')
        return dump(dict(profile=splinedraft18.insert(spec,data.get('fraction'))))
    if endpoint=='dxf-profile':
        import dxfprofile
        return dump(dxfprofile.read(data))
    if endpoint=='threads8':
        import threads8
        return dump(threads8.run(data))
    if endpoint=='fea8':
        import fea8
        return dump(fea8.run(data))
    if endpoint=='electrical8':
        import electrical8
        return dump(electrical8.run(data))
    if endpoint=='pmi8':
        import pmi8
        return dump(pmi8.run(data))
    if endpoint=='trial10':
        import trial10
        return dump(trial10.run(data))
    if endpoint=='select10':
        import select10
        return dump(select10.run(data))
    if endpoint=='loops9':
        import loops9
        return dump(loops9.run(data))
    if endpoint=='deps9':
        import dependencies9
        return dump(dependencies9.run(data))
    if endpoint=='prefs9':
        import settings9
        return dump(settings9.category(data))
    if endpoint=='settings9':
        import settings9
        return dump(settings9.handle(data))
    if endpoint=='vault8':
        import vault8
        return dump(vault8.run(data))
    if endpoint=='sheet-flat':
        import sheet
        return dump(sheet.request(data))
    if endpoint=='motion':
        import motion7
        return dump(motion7.run(data))
    if endpoint=='constraints':
        import constraints
        out=constraints.run(data)
        return out if isinstance(out,bytes) else dump(out)
    if endpoint=='framebuilder':
        import framebuilder
        out=framebuilder.run(data)
        return out if isinstance(out,bytes) else dump(out)
    if endpoint=='studies':
        import studies
        out=studies.run(data)
        return out if isinstance(out,bytes) else dump(out)
    if endpoint=='routing':
        import routing
        out=routing.run(data)
        return out if isinstance(out,bytes) else dump(out)
    if endpoint=='mold':
        import mold
        return dump(mold.run(data))
    if endpoint=='costs':
        import costs
        return dump(costs.run(data))
    if endpoint=='bodies':
        import bodies
        return dump(bodies.run(data))
    if endpoint=='curves':
        import curves
        out=curves.run(data)
        return out if isinstance(out,bytes) else dump(out)
    if endpoint=='surfacing':
        import surfacing
        out=surfacing.run(data)
        return out if isinstance(out,bytes) else dump(out)
    if endpoint=='documents':
        import documents
        return dump(documents.handle(data))
    raw=data.get('model')
    multi=isinstance(raw,dict) and 'components' in raw
    if multi:
        import assembly
        model=assembly.validate(raw,parts.validate)
    else:model=parts.validate(raw)
    if endpoint=="export" and data.get("fmt")=="draft-dxf":
        import draftsketch13
        return draftsketch13.export_dxf(model,data.get("sketch"))
    if model.get("sketchOnly"):
        if endpoint != "mesh" and not (endpoint=="export" and data.get("fmt")=="fcstd"):
            raise ValueError("Bu işlem için önce eskizden bir katı oluşturun.")
        doc=parts.sketch_document(model)
        try:
            if endpoint=="mesh":
                result=dict(model=model,mesh=parts.sketch_mesh(doc))
                return result if as_object else dump(result)
            with tempfile.TemporaryDirectory(prefix="eksen-sketch-") as directory:
                path=File(directory)/"Eskiz.FCStd"
                doc.saveAs(str(path))
                return path.read_bytes()
        finally:
            App.closeDocument(doc.Name)
    # Placement is opt-in. Never use client-provided stock, axes or coordinates
    # in place of a fresh geometric verification of the source CAD model.
    auto=endpoint=='autocam' or (data.get('autoCam') is True and
        (endpoint in ('cam','audit','jobs','dfm') or (endpoint=='export' and data.get('fmt')=='path')))
    placed=None
    setup=data.get('cam')
    blank=data.get('blank44')
    complex_op=(auto and endpoint in ('cam','audit','export') and isinstance(setup,dict) and
                setup.get('op') in ('surface37','rough37','contour37','pocket37'))
    ask_complex=endpoint=='autocam' and data.get('complexCam') is True
    direction=data.get('direction37','auto') if complex_op or ask_complex else None
    if (complex_op or ask_complex) and not isinstance(direction,str):
        raise ValueError('Geçersiz işleme yönü.')
    if auto:
        if multi:raise ValueError('CAM için montajdan tek bir parça seçin.')
        if endpoint in ('autocam','export') or complex_op:
            fit,placed=_cam_solid(model,complex_op or ask_complex or
                                  (endpoint=='autocam' and data.get('previewOnlyFallback') is True),direction)
            if complex_op and fit['model'] is not None:
                raise ValueError('Bu parçada standart CAM işlemlerini kullan.')
        else:
            import autocam36
            fit=autocam36.solve(model)
        cam_model=fit['model']
    else:cam_model=parts.cam_model(model)
    needs_cam=endpoint in ('jobs','cam','audit','dfm') or data.get('fmt') in ('path','dxf')
    if needs_cam and cam_model is None and not auto:
        import camfaces
        cam_model=camfaces.verified(model)
    if endpoint=='dfm':
        import machining
        return dump(machining.inspect(cam_model,data.get('rules')))
    if endpoint=='jobs':
        import jobs
        out=jobs.run(cam_model,data)
        if transfers and data.get('action')=='preview':
            transfers.offer(out['preview'])
        if transfers and data.get('action')=='cnc43':
            transfers.offer(out, batch=True)
        return out if isinstance(out,bytes) else dump(out)
    if (endpoint=='cam' or data.get('fmt')=='path') and not cam_model and not complex_op:
        raise ValueError('CAM için delik veya cepli plaka ya da disk seçin.')
    if data.get('fmt')=='dxf' and not cam_model:
        raise ValueError('Üst kontur DXF çıktısı yalnızca plaka ve disklerde kullanılabilir.')
    if endpoint in ('cam','audit'):
        if complex_op:
            import complex37
            result=complex37.checked(placed,setup,data.get('audit'),endpoint=='audit',blank=blank)
            if transfers and endpoint=='cam':transfers.offer(result)
            return dump(result)
        if not isinstance(setup,dict):raise ValueError('İşleme ayarı eksik.')
        if endpoint=='audit':
            path=cam.generate(cam_model,setup,blank)
            return dump(audit.check(data.get('audit'),setup,path,path.get('blank44',cam_model['stock'])))
        result=cam.checked(cam_model,setup,data.get('audit'),blank)
        if transfers:transfers.offer(result)
        return dump(result)
    if endpoint not in ('mesh','autocam','export','drawing','properties','inspect','tangent','recognize','orient'):raise ValueError('İşlem tanımlı değil.')
    if multi and endpoint=='mesh':
        surface=assembly.preview42(model,parts.build,tolerance=.58 if quick else .035)
        if surface.get('mateRepairs'):assembly.restore_mates(model,surface['mateRepairs'])
        surface['camModel']=None
        result=dict(model=model,mesh=surface)
        return result if as_object else dump(result)
    if placed is not None:doc=App.newDocument('EksenCAM')
    elif multi:doc,obj,surface=assembly.build(model,parts.build,tolerance=.58 if quick else .035)
    else:doc,obj=parts.build(model)
    try:
        if placed is not None:
            # Isolate the snapshot so recomputing an export cannot restore
            # the CAD placement or render sketches in the wrong coordinates.
            obj=doc.addObject('Part::Feature','Workpiece')
            obj.Label='İş parçası · G54'
            obj.Shape=placed
            doc.recompute()
            placement={k:fit[k] for k in ('face','zero','axes')}
        if endpoint=='orient':
            import machining
            if multi:raise ValueError('Tek parça seçin.')
            return dump(machining.orient(obj.Shape,data))
        if endpoint=='recognize':
            import recognize
            return dump(recognize.read(obj.Shape,model))
        if endpoint=='inspect':
            import analysis_tools
            return dump(analysis_tools.inspect(obj.Shape,data))
        if endpoint=='tangent':
            import planes
            if multi:raise ValueError('Önce bir montaj parçasını düzenlemek için açın.')
            return dump(planes.tangent(obj.Shape,data.get('point'),data.get('source')))
        if endpoint=='drawing':
            import drawing
            return dump(drawing.project(obj.Shape,data.get('options')))
        if endpoint=='properties':
            import inspectpart
            return dump(inspectpart.properties(obj.Shape))
        if endpoint in ('mesh','autocam'):
            if not multi:
                surface=parts.mesh(obj)
                surface['corners10']=[list(v.Point) for v in obj.Shape.Vertexes]
            if multi and surface.get('mateRepairs'): assembly.restore_mates(model,surface['mateRepairs'])
            if cam_model is None and not multi and placed is None:
                import camfaces
                cam_model=camfaces.verified(model,obj.Shape)
                if cam_model is not None:surface['camFromFaces']=True
            surface['camModel']=cam_model
            if placed is not None:
                if cam_model is None and ask_complex:
                    import complex37
                    placement['complexOps']=complex37.operations(placed)
                    placement['direction']=direction
                elif cam_model is None:placement['previewOnly']=True
                else:surface['camFromFaces']=True
                surface['camPlacement']=placement
            elif not multi and model.get('sheet'):
                import sheet
                modified = model.get('operations') or model.get('finishing')
                surface['sheetTopHoles'] = sheet.top_holes(model['sheet'], obj.Shape if modified else None)
            if surface['volume']>0:
                solids=obj.Shape.Solids
                surface['centroid']=[sum(s.CenterOfMass[i]*s.Volume for s in solids)/surface['volume'] for i in range(3)]
                if multi:surface['massParts']=[dict(volume=s.Volume,center=list(s.CenterOfMass)) for s in solids]
            box=obj.Shape.optimalBoundingBox(False,False)
            surface['bounds']=[[box.XMin,box.YMin,box.ZMin],[box.XMax,box.YMax,box.ZMax]]
            result={'model':model,'mesh':surface}
            return result if as_object else dump(result)
        fmt=data.get('fmt')
        if fmt in ('3mf','obj','brep','iges') or (fmt=='stl' and data.get('print')):
            import formats5
            return formats5.export(obj.Shape,fmt,data.get('print'))
        if fmt not in FORMATS:raise ValueError('Dosya türü desteklenmiyor.')
        if fmt=='path':
            if not isinstance(setup,dict):raise ValueError('İşleme ayarı eksik.')
            if complex_op:
                import complex37
                result=complex37.checked(placed,setup,data.get('audit'),blank=blank)
                setup=complex37.settings(setup)
                placement['direction']=direction
            else:result=cam.checked(cam_model,setup,data.get('audit'),blank)
            tool=doc.addObject('Path::Feature','EksenCAM')
            tool.Label='CAM | '+(complex37.OPS if complex_op else {'pocket':'Cep','profile':'Kontur','drill':'Delik','face':'Alın','spot':'Punta','millbore':'Delik frezeleme','seat':'Silindirik havşa','sink':'Konik havşa','engrave':'Yazı kazıma'})[setup['op']]+' (statik)'
            import posts38
            # Eksen G94 words are mm/min. FreeCAD CAM stores Path feed as
            # mm/s and its posts scale it back by 60. Reading NC text alone
            # does not do this conversion. The FCStd writer keeps 6 decimals.
            from decimal import Decimal, ROUND_FLOOR
            commands=FCPath.Path(posts38.path_text(result)).Commands
            for command in commands:
                params=command.Parameters
                if 'F' in params:
                    rate=Decimal(str(params['F']))/60
                    params['F']=float(rate.quantize(Decimal('0.000001'),rounding=ROUND_FLOOR))
                    if params['F']<=0:raise ValueError('FreeCAD için ilerleme değeri çok küçük.')
                    command.Parameters=params
            tool.Path=FCPath.Path(commands)
            if 'blank44' in result:
                import blank44
                raw_blank=result['blank44']
                if setup['op']=='face':setup=dict(setup,skin=raw_blank['top'])
                tool.addProperty('App::PropertyString','Blank44','Eksen')
                tool.Blank44=json.dumps(raw_blank)
                blank44.add_solid(doc,raw_blank)
            tool.addProperty('App::PropertyString','Setup','Eksen')
            tool.Setup=json.dumps(setup,ensure_ascii=False)
            if placed is not None:
                tool.addProperty('App::PropertyString','G54InCAD','Eksen')
                tool.G54InCAD=json.dumps(placement)
            tool.addProperty('App::PropertyString','Note','Eksen')
            tool.Note='Draft only / '+result.get('post','generic')+'. Static toolpath snapshot. Internal Path feed in mm/s. Regenerate in Eksen after editing geometry. Z0 = top.'
            if 'blank44' in result:
                tool.Note+=' G54 is at the finished part top center. Raw blank is a separate solid.'
            if not tool.Path.Commands:raise ValueError('Takım yolu boş.')
            doc.recompute()
        with tempfile.TemporaryDirectory(prefix='eksen-') as tmp:
            name=File(tmp)/('Model.'+FORMATS[fmt])
            cad.export(doc,obj,'fcstd' if fmt=='path' else fmt,str(name))
            return name.read_bytes()
    finally:
        App.closeDocument(doc.Name)

def samples():
    return [json.loads((ROOT/'samples'/f).read_text(encoding='utf8')) for f in ('Yatak_Plakasi.eksen','Flans.eksen','Kademeli_Mil.eksen','Konsol.eksen','Mil_Flans.eksen','Baglanti_Plakasi.eksen','Olculu_Flans.eksen','Z_Braket.eksen','Havsa_Plaka.eksen','Flans_Hareketi.eksen','Gecis.eksen','Cift_Agiz.eksen','Ankastre_Kiris.eksen','Markali_Plaka.eksen','Flans_Pim_Dizisi.eksen','Kademeli_Kapak.eksen','Yuzey37.eksen','Cep37.eksen','Ham_Kutuk_044.eksen')]

def launch(url):
    # Use an app window where available. No accounts, remote hosting or OS changes.
    candidates=[]
    if os.name=='nt':
        for root in ('ProgramFiles(x86)','ProgramFiles','LOCALAPPDATA'):
            if os.getenv(root):
                for rel in ('Microsoft/Edge/Application/msedge.exe','Google/Chrome/Application/chrome.exe'):
                    candidates.append(str(File(os.environ[root])/rel))
    else: candidates=[shutil.which(n) for n in ('chromium','google-chrome','chromium-browser')]
    for binary in candidates:
        if binary and File(binary).is_file():
            try:
                p=subprocess.Popen([binary,'--app='+url,'--window-size=1460,920'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
                try:
                    if p.wait(timeout=0.35)==0: return
                except subprocess.TimeoutExpired:
                    return
            except OSError: pass
    webbrowser.open(url)

def ui_bundle(assets):
    """Coalesce the original local script and stylesheet lists in document order."""
    import re
    page = assets["index.html"].read_text(encoding="utf-8")
    files = {}
    for url, pattern, tag, mime in [
        ("eksen-ui.js", r'<script src="([a-zA-Z0-9_-]+[.]js)"></script>', '<script src="eksen-ui.js"></script>', "text/javascript"),
        ("eksen-ui.css", r'<link rel="stylesheet" href="([a-zA-Z0-9_-]+[.]css)">', '<link rel="stylesheet" href="eksen-ui.css">', "text/css")
    ]:
        matches = list(re.finditer(pattern, page))
        if not matches or any(page[a.end():b.start()].strip() for a, b in zip(matches, matches[1:])):
            continue
        sep = b"\n;\n" if url.endswith(".js") else b"\n"
        files[url] = (sep.join(assets[m[1]].read_bytes() for m in matches), mime + "; charset=utf-8")
        page = page[:matches[0].start()] + tag + page[matches[-1].end():]
    files["index.html"] = page.encode("utf-8"), "text/html; charset=utf-8"
    return files


class Handler(BaseHTTPRequestHandler):
    def log_message(self,*a):pass
    @staticmethod
    def json_error(message):
        return dump({'error':message})
    def _headers(self, code, length, mime):
        self.send_response(code)
        self.send_header('Content-type',mime)
        self.send_header('Content-Length',str(length))
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Cache-Control','no-store')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
        self.end_headers()
    def send_stream(self, stream, size, mime='application/octet-stream'):
        self._headers(200,size,mime)
        try:steptransport45.copy_exact(stream,self.wfile,size)
        except (OSError,ValueError):self.close_connection=True
    def send(self, code, content, mime='application/json; charset=utf-8'):
        self._headers(code,len(content),mime)
        try:self.wfile.write(content)
        except (BrokenPipeError,ConnectionError):pass
    def endpoint(self):
        if self.headers.get('Host')!=self.server.host or not self.path.startswith(self.server.prefix):return None
        self.server.last=time.monotonic()
        return self.path[len(self.server.prefix):].split('?',1)[0]
    def do_GET(self):
        url=self.endpoint()
        if url=='init':return self.send(200,dump({'version':VERSION,'samples':samples()}))
        if url=='slicer46':
            import slicer46
            return self.send(200,dump(slicer46.status()))
        if url=='ping':return self.send(200,b'{}')
        if url=='':url='index.html'
        if url in self.server.combined:return self.send(200,*self.server.combined[url])
        if url not in self.server.assets:return self.send(404,b'{}')
        path=self.server.assets[url]
        mime={'.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.ttf':'font/ttf','.svg':'image/svg+xml','.png':'image/png'}[path.suffix]
        self.send(200,path.read_bytes(),mime)
    def do_POST(self):
        ep=self.endpoint()
        binary=ep in ('slice46','step','step-view','step-part42','iges','brep','stl','stl-solid')
        required='application/octet-stream' if binary else 'application/json'
        if (ep not in ('slice46','select10','trial10','loops9','deps9','mesh','export','cam','autocam','jobs','step','step-view','step-part42','iges','brep','stl','stl-solid','drawing','properties','inspect','tangent','documents','surfacing','curves','dxf-profile','spline-knot','spline-check','plan25','chat26','recognize','orient','dfm','threads8','fea8','electrical8','pmi8','vault8','settings9','prefs9','files9','sheet-flat','motion','constraints','framebuilder','studies','routing','costs','bodies','mold','audit','machines38','cnc43') or
                self.headers.get('Origin')!='http://'+self.server.host or
                self.headers.get_content_type()!=required):
            return self.send(403,b'{}')
        try:
            if self.headers.get('Transfer-Encoding') or len(self.headers.get_all('Content-Length',[]))!=1:
                raise ValueError()
            n=int(self.headers['Content-Length'])
            step=ep in steptransport45.STEP_ROUTES
            limit=exchange.MAX_BINARY if binary else exchange.MAX_PROJECT
            if ep=='slice46':
                import slicehttp46
                limit=slicehttp46.MAX_BODY
            if n<1 or (not step and n>limit):
                return self.send(413,dump({'error':'Dosya boş veya boyut sınırını aşıyor.'}))
            self.connection.settimeout(60)
            if step and n>=steptransport45.STREAM_AT:
                return steptransport45.serve(self,size=n,route=ep)
            raw=self.rfile.read(n)
            if len(raw)!=n:raise ValueError()
            data=raw if binary else json.loads(raw.decode('utf8'))
        except Exception:return self.send(400,dump({'error':'Geçersiz proje verisi.'}))
        if ep=='slice46':
            return slicehttp46.serve(self,raw,dump)
        if ep=='cnc43':
            try:
                return self.send(200,dump(self.server.transfers.handle(data)))
            except ValueError as e:
                return self.send(422,dump({'error':str(e)[:400]}))
            except Exception:
                return self.send(400,dump({'error':'Aktarım doğrulanamadı. Hedef klasörü kontrol et.'}))
        if ep=='files9':
            import localfiles9
            try:
                if isinstance(data,dict) and data.get('op')=='step':
                    return steptransport45.serve(self,request=data)
                if isinstance(data,dict) and data.get('op')=='bytes':
                    with localfiles9.stream_request(data) as (source,size):
                        return self.send_stream(source,size)
                result=localfiles9.handle(data)
                if isinstance(result,bytes):return self.send(200,result,'application/octet-stream')
                return self.send(200,dump(result))
            except ValueError as e:
                return self.send(422,dump({'error':str(e)[:400]}))
            except Exception:
                return self.send(400,dump({'error':'Yerel dosya okunamadı.'}))
        reply=queue.Queue(maxsize=1)
        try:
            self.server.work.put_nowait((ep,data,reply))
            status,payload=reply.get(timeout=360 if binary else 150)
        except (queue.Full,queue.Empty):
            return self.send(503,dump({'error':'Geometri motoru meşgul. Yeniden deneyin.'}))
        stream=status==200 and (ep=='export' or ep in ('curves','surfacing','routing') and data.get('fmt') or ep=='jobs' and payload.startswith(b'PK') or binary and payload[:4]==b'ES03')
        self.send(status,payload,'application/octet-stream' if stream else 'application/json; charset=utf-8')

def main():
    opts=argparse.ArgumentParser()
    opts.add_argument('--no-browser',action='store_true')
    opts.add_argument('--port',type=int,default=0)
    opts.add_argument('--cnc-catalog',action='store_true')
    opts.add_argument('--edingcnc',action='store_true')
    opts.add_argument('--kutuk',action='store_true')
    opts.add_argument('--dilimle',action='store_true')
    args=opts.parse_args()
    server=ThreadingHTTPServer(('127.0.0.1',args.port),Handler)
    server.host='127.0.0.1:'+str(server.server_port)
    server.prefix='/'+secrets.token_urlsafe(24)+'/'
    server.assets={p.relative_to(UI).as_posix():p for p in UI.rglob('*') if p.is_file() and (p.suffix in ('.js','.css','.html','.ttf','.svg') or p==UI/'mark35.png')}
    server.combined=ui_bundle(server.assets)
    server.work=queue.Queue(maxsize=6)
    import cnc43
    server.transfers=cnc43.Transfers()
    server.last=time.monotonic()
    threading.Thread(target=server.serve_forever,daemon=True).start()
    url='http://'+server.host+server.prefix
    print('Eksen 0.47.1 Beta | FreeCAD '+VERSION+' | Ctrl+C: kapat',flush=True)
    print(url,flush=True)
    if not args.no_browser: launch(url+('#dilimle' if args.dilimle else '#kutuk' if args.kutuk else '#edingcnc' if args.edingcnc else '#cnc-catalog' if args.cnc_catalog else ''))
    try:
        while args.no_browser or time.monotonic()-server.last<600:
            try: ep,data,response=server.work.get(timeout=.2)
            except queue.Empty:continue
            try: response.put((200,compute(ep,data,transfers=server.transfers)))
            except ValueError as e: response.put((422,dump({'error':str(e)[:400]})))
            except Exception:
                traceback.print_exc()
                response.put((400,dump({'error':'İşlem tamamlanamadı. Ölçüleri ve takım ayarlarını kontrol edin.'})))
            finally:
                del data,response
                server.last=time.monotonic()
    except KeyboardInterrupt:pass
    finally:server.shutdown();server.server_close()
