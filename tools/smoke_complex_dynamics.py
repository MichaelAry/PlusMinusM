#!/usr/bin/env python3
"""Run real research .pm and compare each experiment to independent oracles."""
import base64
import cmath
import json
import math
import pathlib
import struct
import subprocess
import sys
from decimal import Decimal
runner=sys.argv[1]
source=(pathlib.Path(__file__).resolve().parents[1]/"examples/complex_dynamics_research.pm").read_text(encoding="utf-8")
NA=-1000000
def run(**params):
    prefix="".join(f"cdr_{k}={format(Decimal(repr(v)), 'f')};" for k,v in params.items())
    p=subprocess.run([runner,"run"],input=prefix+"\n"+source,text=True,capture_output=True,timeout=60)
    r=json.loads(p.stdout)
    assert p.returncode==0 and r["ok"],r["error"]
    return r
def series(r,stride):
    s=r["series"]
    assert s["version"]==1 and s["stride"]==stride and r["raster"] is None
    v=s["values"]
    assert len(v)%stride==0 and all(math.isfinite(x) for x in v)
    return [v[i:i+stride] for i in range(0,len(v),stride)]
def close(a,b,tol=1e-9):
    return math.isclose(a,b,abs_tol=tol,rel_tol=tol)

def orbit(c,z0=0j,limit=64,p=2):
    rows=series(run(mode=1,cr=c.real,ci=c.imag,zr=z0.real,zi=z0.imag,limit=limit,period=p),10)
    z=z0;d=0j;history=[];total=0;zero=False;step=0
    radius=2 if z0==0 else max(2,abs(c))
    expected=[]
    for n in range(limit+1):
        history.append(z)
        if n>0:
            if z==0: zero=True
            else: total+=math.log(2*abs(z))
        escaped=int(z.real*z.real+z.imag*z.imag>radius*radius)
        expected.append([n,z.real,z.imag,abs(z),cmath.phase(z) if z else 0,step,
                         math.log(abs(d)) if d else NA,total/n if n and not zero else NA,
                         abs(z-history[n-p]) if n>=p else -1,escaped])
        if escaped:break
        d=2*z*d+1
        new=z*z+c
        step=abs(new-z)
        z=new
    assert len(rows)==len(expected),(c,z0,len(rows),len(expected))
    for got,want in zip(rows,expected):
        assert all(close(a,b) for a,b in zip(got,want)),(c,z0,got,want)
    return rows

assert orbit(1+0j)[-1][0]==3
assert orbit(0j)[-1][7]==NA
assert orbit(-1+0j)[-1][8]==0
assert orbit(-2+0j)[-1][9]==0
assert orbit(-.75+.1j)[-1][9]==1
assert orbit(3+0j,3+0j)[-1][0]==1
assert orbit(0j,3+0j)[-1][0]==0
orbit(-.12+.74j,.25+.3j,32,3)
# Long finite orbit: scaled sensitivity must stay finite (not overflow).
assert all(math.isfinite(v) for row in series(run(mode=1,cr=-2,ci=0,zr=0,zi=0,limit=512,period=1),10) for v in row)

def julia(c,view=(0,0),w=7,h=5,scale=.5,limit=32,tile=None):
    x,y,tw,th=tile or (0,0,w,h)
    r=run(mode=2,cr=c.real,ci=c.imag,center_re=view[0],center_im=view[1],
          width=w,height=h,scale=scale,limit=limit,x=x,y=y,tw=tw,th=th)
    assert r["series"] is None
    f=r["raster"]
    assert f["width"]==tw and f["height"]==th and f["format"]=="u16-le"
    v=list(struct.unpack("<"+"H"*(tw*th),base64.b64decode(f["data"],validate=True)))
    def ref(xx,yy):
        z=complex(view[0]+(xx+.5-w/2)*scale,view[1]-(yy+.5-h/2)*scale)
        radius=max(2,abs(c))
        for n in range(limit+1):
            if z.real*z.real+z.imag*z.imag>radius*radius:return n+1
            if n<limit:z=z*z+c
        return 0
    expected=[ref(xx,yy) for yy in range(y,y+th) for xx in range(x,x+tw)]
    assert v==expected,(v,expected)
    return v
for c in [0j,-1+0j,-.75+.1j,3+0j]:
    full=julia(c)
    assert julia(c,tile=(2,1,3,2))==full[9:12]+full[16:19]
assert julia(0j,view=(3,0),w=1,h=1)==[1]
assert julia(0j,view=(1,0),w=1,h=1)==[0]

def bif(first,count,columns=9,burn=8,keep=8):
    a=series(run(mode=3,min=-2,max=.25,columns=columns,burn=burn,keep=keep,first=first,count=count),4)
    assert len(a)==count*keep
    for j in range(count):
        c=-2+(first+j)*2.25/(columns-1)
        z=0;total=0;zero=False;valid=True
        for n in range(burn+keep):
            if valid:
                z=z*z+c
                if abs(z)>2:valid=False;z=0
            if n>=burn:
                k=n-burn
                if valid:
                    if z:total+=math.log(abs(2*z))
                    else:zero=True
                expected=[c,z,int(valid),total/(k+1) if valid and not zero else NA]
                assert all(close(x,y) for x,y in zip(a[j*keep+k],expected))
    return a
assert bif(0,9)==bif(0,4)+bif(4,5)

def newton(mode,c,seed,p,steps=32):
    return series(run(mode=mode,cr=c.real,ci=c.imag,seed_re=seed.real,seed_im=seed.imag,period=p,newton=steps),12)[0]
for c,seed,p,period,mult,stability in [
    (0j,0j,1,1,0,1),(0j,1+0j,2,1,2,4),(-1+0j,0j,2,2,0,1),(.25+0j,.5+0j,1,1,1,3),
    (0j,.9+0j,1,1,2,4),
]:
    a=newton(4,c,seed,p)
    assert a[0]==1 and a[3]<1e-12 and a[9]==period and a[11]==stability,a
    assert close(a[8],mult),a
    z=complex(a[1],a[2]);root=z;m=1+0j
    for _ in range(period):m=2*z*m;z=z*z+c
    assert abs(z-root)<1e-8 and close(abs(m),a[8]),a
for guess,p,root in [(-.1+0j,1,0),(-.95+0j,2,-1),(-1.75+0j,3,-1.754877666246693)]:
    a=newton(5,0j,guess,p)
    assert a[0]==1 and a[9]==p and close(a[1],root),a
    c=complex(a[1],a[2]);z=0j
    for _ in range(p):z=z*z+c
    assert abs(z)<1e-12,a
# A request for p=2 can converge to primitive period 1; do not hide it.
assert newton(5,0j,0j,2)[9]==1
assert newton(4,0j,3+0j,32)[0]==3
print("Complex dynamics research: orbit, sensitivity, Lyapunov, Julia, bifurcation and Newton reference tests passed")
