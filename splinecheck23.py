"""Read-only curvature measurements from the exact planar spline."""
import math
import Part
import splinedraft18

SAMPLES=41

def measure(raw):
    if not isinstance(raw,dict) or not isinstance(raw.get("profile"),dict):
        raise ValueError("Geçerli bir spline eskizi seçin.")
    spec=splinedraft18.validate(raw)
    g=splinedraft18.curve(spec["profile"])
    a,b=g.FirstParameter,g.LastParameter
    out=[]
    for i in range(SAMPLES):
        f=i/(SAMPLES-1)
        u=a+(b-a)*f
        p=g.value(u)
        k=None
        nx=ny=0.
        try:
            tangent=g.tangent(u)
            if tangent and tangent[0].Length>1e-9:
                v=g.curvature(u)
                if math.isfinite(v):
                    if abs(v)>1e-12:
                        n=g.normal(u)
                        if not all(math.isfinite(x) for x in (n.x,n.y)) or n.Length<.5:
                            raise ValueError("Eğrilik yönü tanımsız.")
                        nx,ny=n.x,n.y
                        k=abs(v)
                    else:
                        k=0.
        except (RuntimeError,ValueError,Part.OCCError):
            pass
        out.append(dict(t=f,x=p.x,y=p.y,k=k,nx=nx,ny=ny))
    peak=max((r for r in out if r["k"] is not None),key=lambda r:r["k"],default=None)
    return dict(samples=out,peak=peak)
