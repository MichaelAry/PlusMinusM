#!/usr/bin/env python3
"""Exercise the actual advanced PlusMinus source using the C++ runner."""
import json
import math
import pathlib
import subprocess
import sys
from decimal import Decimal

runner = sys.argv[1]
source = (pathlib.Path(__file__).resolve().parents[1] /
          "examples/mandelbrot_advanced.pm").read_text(encoding="utf-8")

def dec(x):
    return format(Decimal(repr(x)), "f")

def render(w=1,h=1,samples=1,center=(1,0),scale=0.125,limit=64,
           tile=None,kind=1,trap=(0,0),radius=1):
    x,y,tw,th = tile or (0,0,w*samples,h*samples)
    params = dict(width=w,height=h,center_re=center[0],center_im=center[1],
        scale=scale,samples=samples,limit=limit,x=x,y=y,tw=tw,th=th,
        trap_kind=kind,trap_re=trap[0],trap_im=trap[1],trap_radius=radius)
    code = "".join(f"mba_{k}={dec(v)};" for k,v in params.items())+"\n"+source
    proc = subprocess.run([runner,"run"],input=code,text=True,capture_output=True,timeout=60)
    report = json.loads(proc.stdout)
    assert proc.returncode==0 and report["ok"],report["error"]
    assert report["raster"] is None
    s=report["series"]
    assert s["version"]==1 and s["stride"]==5
    assert len(s["values"])==5*tw*th
    assert all(math.isfinite(v) for v in s["values"])
    return [s["values"][i:i+5] for i in range(0,len(s["values"]),5)]

def reference(c,scale,limit,kind,trap,radius):
    z=d=0j
    td=float("inf")
    for n in range(1,limit+1):
        d=2*z*d+1
        z=z*z+c
        delta=z-trap
        t=abs(delta)
        if kind==2: t=abs(t-radius)
        if kind==3: t=min(abs(delta.real),abs(delta.imag))
        td=min(td,t)
        if z.real*z.real+z.imag*z.imag>4:
            log_z=math.log(abs(z))
            return n,n+1-math.log(log_z)/math.log(2),log_z+math.log(log_z)-math.log(abs(d))-math.log(scale),td
    return 0,0,-1_000_000,td

def close(a,b):
    return math.isclose(a,b,abs_tol=1e-10,rel_tol=1e-10)

for c,escape,period in [(1,3,0),(2,2,0),(0,0,1),(-1,0,2),(-2,0,1)]:
    for kind in (1,2,3):
        row=render(center=(c,0),kind=kind,trap=(0.25,0.5),radius=0.75)[0]
        expected=reference(complex(c,0),0.125,64,kind,complex(.25,.5),.75)
        assert row[0]==escape and row[4]==period,(c,row)
        assert all(close(a,b) for a,b in zip(row[:4],expected)),(row,expected)

# Compare noncentral tiles with the same global subpixel lattice. No
# independent coordinate rounding is permitted at boundaries.
for samples in (1,2,3,4):
    w,h=7,5
    center=(-0.75,0.125)
    scale=.0625
    full=render(w,h,samples,center,scale,64,kind=3)
    split_x=3*samples
    left=render(w,h,samples,center,scale,64,(0,0,split_x,h*samples),kind=3)
    right=render(w,h,samples,center,scale,64,(split_x,0,w*samples-split_x,h*samples),kind=3)
    for y in range(h*samples):
        row=left[y*split_x:(y+1)*split_x]+right[y*(w*samples-split_x):(y+1)*(w*samples-split_x)]
        assert row==full[y*w*samples:(y+1)*w*samples],"tile seam"
        for x,data in enumerate(row):
            cr=center[0]+((x+.5)/samples-w/2)*scale
            ci=center[1]-((y+.5)/samples-h/2)*scale
            expected=reference(complex(cr,ci),scale,64,3,0j,1)
            assert data[0]==expected[0],(x,y,data,expected)
            assert all(close(a,b) for a,b in zip(data[:4],expected)),(x,y,data,expected)

# Long bounded/boundary orbit and a distant escaping point stay finite.
for c in [(-0.743643887037151,0.13182590420533),(0.25001,0),(1000000,1000000)]:
    row=render(center=c,limit=1024,scale=.0001)[0]
    assert all(math.isfinite(v) for v in row)
print("Advanced Mandelbrot real-PM field, period, trap, distance and supersampling tests passed")
