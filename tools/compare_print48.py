"""Read-only kinematics of the two slicers' part moves. Not a firmware emulator."""
from collections import Counter, namedtuple
from pathlib import Path
from math import hypot, atan2, sqrt, sin, cos, tau
import json
import sys

Move = namedtuple('Move', 'length vmax accel entry exit kind role')


def commands(source):
    # XYZ absolute, E relative. Prime moves only initialize the planner state.
    pos = (0.,0.,0.)
    accel = 5000.
    feed = 0.
    role = 'layer'
    body = False
    for raw in source.splitlines():
        if raw.startswith(';LAYER_CHANGE'):
            body = True
        if raw.startswith(';TYPE:') and body:
            role = raw[6:].strip()
            if role == 'Custom':
                break
        tokens = raw.partition(';')[0].split()
        if not tokens:
            continue
        cmd = tokens[0]
        if cmd == 'SET_VELOCITY_LIMIT':
            for token in tokens[1:]:
                if token.startswith('ACCEL='):
                    accel = float(token.split('=')[1])
            continue
        if cmd in ('M82','G91','G18','G19') and body:
            raise ValueError('Unexpected coordinate mode: '+raw)
        if cmd not in ('G0','G1','G2','G3','M204','G92','G4','M400'):
            continue
        p = {k[0]:float(k[1:]) for k in tokens[1:]}
        if cmd == 'M204':
            accel = p['S'] if 'S' in p else min(p['P'],p['T'])
            continue
        if cmd in ('G4', 'M400'):
            if body:
                yield Move(p.get('S',0.)+p.get('P',0.)/1000., 0., 0., None,None,'wait',role)
            continue
        old = pos
        pos = tuple(p.get(k, v) for k,v in zip('XYZ',old))
        if 'F' in p:
            feed = p['F']/60.
        if not body or cmd=='G92':
            continue
        x,y,z = (b-a for a,b in zip(old,pos))
        e = p.get('E',0.)
        a, v = min(20000.,accel), min(500.,feed)
        arc = cmd in ('G2','G3')
        if arc:
            i,j = p.get('I',0.),p.get('J',0.)
            radius = hypot(i,j)
            assert radius>0 and 'R' not in p and p.get('P',1.)==1.
            sign = 1 if cmd=='G3' else -1
            d1,d2 = atan2(-j,-i),atan2(y-j,x-i)
            sweep = (sign*(d2-d1))%tau if (x or y) else tau
            planar = radius*sweep
            length = hypot(planar,z)
            u = sign*planar/length
            t1,t2 = [(-sin(r)*u,cos(r)*u,z/length) for r in (d1,d2)]
            v = min(v,sqrt(a*radius)/abs(u))
        else:
            planar = hypot(x,y)
            length = hypot(planar,z)
            if length:
                t1=t2=(x/length,y/length,z/length)
        if not length:
            if e:
                yield Move(abs(e),min(30.,v),min(a,5000.),None,None,'retract',role)
            continue
        if z:
            v = min(v,20.*length/abs(z))
            a = min(a,500.*length/abs(z))
        if e:
            v = min(v,30.*length/abs(e))
            a = min(a,5000.*length/abs(e))
        assert v>0 and a>0
        kind = 'deposition' if e>0 else 'wipe' if e<0 else 'z' if not planar else 'travel'
        yield Move(length,v,a,t1,t2,kind,role)


def estimate(seq,scv):
    # Lookahead: node speed bounds, backward brake pass, forward acceleration
    # pass, then minimum-time trapezoid/triangle integration. v2 means v^2.
    n=len(seq)
    v2=[0.]*(n+1)
    for i in range(1,n):
        p,m=seq[i-1],seq[i]
        if p.exit is None or m.entry is None:
            continue
        x,y,z=p.exit
        a,b,c=m.entry
        s=sqrt(max(0.,min(1.,.5*(1.+x*a+y*b+z*c))))
        limit=min(p.vmax,m.vmax)**2
        if s<.999999999:
            corner=(sqrt(2.)-1.) * scv**2*s/(1.-s)
            radius=.5*s/sqrt(1.-s*s)
            limit=min(limit,corner,radius*min(p.accel*p.length,m.accel*m.length))
        v2[i]=limit
    for i in range(n-1,-1,-1):
        m=seq[i]
        v2[i]=min(v2[i],v2[i+1]+2.*m.accel*m.length)
    by_kind,by_role=Counter(),Counter()
    for i,m in enumerate(seq):
        if m.kind=='wait':
            by_kind['wait']+=m.length
            continue
        v2[i+1]=min(v2[i+1],v2[i]+2.*m.accel*m.length)
        start,end=sqrt(v2[i]),sqrt(v2[i+1])
        peak=min(m.vmax,sqrt(m.accel*m.length+.5*(v2[i]+v2[i+1])))
        cruise=max(0.,m.length-(2.*peak**2-v2[i]-v2[i+1])/(2.*m.accel))
        t=(2.*peak-start-end)/m.accel + cruise/peak
        by_kind[m.kind]+=t
        if m.kind=='deposition':
            by_role[m.role]+=t
    return sum(by_kind.values()), {k:round(v,1) for k,v in by_kind.items()}, {k:round(v,1) for k,v in by_role.items()}



def main():
    import argparse
    cli=argparse.ArgumentParser(description='Compare motion estimates for two Centauri Carbon G-code files, before uploading.')
    cli.add_argument('orca', type=Path)
    cli.add_argument('eksen', type=Path)
    args=cli.parse_args()
    data={}
    for label,path in [('Orca',args.orca),('Eksen',args.eksen)]:
        if path.stat().st_size > 120*1024*1024:
            cli.error('Maximum size 120 MiB')
        text=path.read_text('utf-8-sig')
        if ';LAYER_CHANGE' not in text or 'M83' not in text or ';TYPE:Custom' not in text.split(';LAYER_CHANGE',1)[1]:
            cli.error('Requires layer markers, absolute XYZ, relative E and a final Custom section')
        moves=list(commands(text))
        if not any(step.kind=='deposition' for step in moves):
            cli.error('No part extrusion moves')
        sec,types,roles=estimate(moves,5.)
        data[label]=dict(body=round(sec,2),types=types,extruding=roles,
                         scv3=round(estimate(moves,3.)[0],2),scv9=round(estimate(moves,9.)[0],2))
    data['EksenPercentDelta']=round(100*(data['Eksen']['body']/data['Orca']['body']-1),1)
    print(json.dumps(data,indent=2))

if __name__=='__main__':
    main()
