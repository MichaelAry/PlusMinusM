#!/usr/bin/env python3
"""Exercise actual PlusMinus limb arithmetic and deep zoom against Decimal.

Small cases deliberately keep interpreted schoolbook arithmetic bounded.
An uncertain result is explicit; it may never be reported as a verified escape.
"""
import json
import math
import pathlib
import subprocess
import sys
import time
import platform
from decimal import Decimal, localcontext

runner=sys.argv[1]
source=(pathlib.Path(__file__).resolve().parents[1]/"examples/mandelbrot_deep_zoom.pm").read_text(encoding="utf-8")
B=10000
records=[]

def digits(x,p):
    with localcontext() as ctx:
        ctx.prec=300
        d=Decimal(x)
        n=int(abs(d)*10**p)
        assert Decimal(n)==abs(d)*10**p
    a=[-1 if d<0 else 1]
    for _ in range(p//4+1):
        a.append(n%B);n//=B
    assert n==0
    return a

def decode(a,p):
    with localcontext() as ctx:
        ctx.prec=300
        n=sum(int(v)*B**i for i,v in enumerate(a[1:]))
        return Decimal(int(a[0])*n)/Decimal(10**p)

def literal(v):
    if isinstance(v,list):return "["+",".join(literal(x) for x in v)+"]"
    if isinstance(v,int):return str(v)
    return format(Decimal(repr(v)),"f")

def run(**params):
    prefix="".join(f"dg_{k}={literal(v)};" for k,v in params.items())
    start=time.perf_counter()
    proc=subprocess.run([runner,"run"],input=prefix+"\n"+source,text=True,capture_output=True,timeout=120)
    elapsed=(time.perf_counter()-start)*1000
    report=json.loads(proc.stdout)
    assert proc.returncode==0 and report["ok"],report.get("error")
    s=report["series"]
    assert s["version"]==1 and report["raster"] is None
    assert all(math.isfinite(v) for v in s["values"])
    record={k:params[k] for k in ("mode","f","limit","width","height","tw","th","direct","series_on","bla_on","local") if k in params}
    record.update(wall_ms=elapsed,vm_ms=report["metrics"]["execute_ms"],compile_ms=report["metrics"]["compile_ms"])
    if params["mode"]==2:
        record.update(explicit_steps=sum(s["values"][2::6]),series_skips=sum(s["values"][3::6]),bla_advances=sum(s["values"][4::6]),uncertain=sum(m==3 for m in s["values"][1::6]))
    records.append(record)
    return s["stride"],s["values"]

def arithmetic(p,a,b,s):
    stride,v=run(mode=3,f=p//4,center_r=digits(a,p),center_i=digits(b,p),scale=digits(s,p))
    n=p//4+2
    assert stride==1 and len(v)==3*n
    with localcontext() as ctx:
        ctx.prec=300
        q=Decimal(10)**-p
        trunc=lambda x: Decimal(int(x/q))*q
        assert decode(v[:n],p)==Decimal(a)+Decimal(b),(p,v)
        assert decode(v[n:2*n],p)==trunc(Decimal(a)*Decimal(b)),(p,v)
        assert decode(v[2*n:],p)==trunc(-Decimal(s)*3/2),(p,v)

arithmetic(32,"-0.12345678901234567890123456789012","0.98765432109876543210987654321098","0.00000000000000000000000000000001")
arithmetic(64,"1.99999999999999999999999999999999999999","-1.99999999999999999999999999999999999999","1e-50")
arithmetic(128,"-2","0.0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000001","1e-100")

def settings(p,c,scale,limit):
    return dict(f=p//4,limit=limit,center_r=digits(c[0],p),center_i=digits(c[1],p),scale=digits(scale,p))

def reference(common):
    stride,v=run(mode=1,**common)
    assert stride==4 and v[:4]==[0,0,0,0]
    assert all(v[i]==i//4 for i in range(0,len(v),4))
    return v

def render(common,w,h,ref,series=1,bla=1,direct=0,local=0,tile=None):
    x,y,tw,th=tile or (0,0,w,h)
    stride,v=run(mode=2,width=w,height=h,tx=x,ty=y,tw=tw,th=th,count=len(ref)//4,
        ref=ref,direct=direct,series_on=series,bla_on=bla,local=local,**common)
    assert stride==6 and len(v)==tw*th*6
    rows=[v[i:i+6] for i in range(0,len(v),6)]
    for e,m,steps,ss,bs,err in rows:
        assert 0<=e<=common["limit"] and e==int(e)
        assert m in (0,1,2,3) and (m!=3 or e==0)
        assert 0<=steps<=2*common["limit"] and 0<=ss<=16 and 0<=bs<=common["limit"] and bs%2==0
        assert -129<=err<=6.01
        if m==0:assert steps+ss+bs==(e or common["limit"])
        if direct:assert m in (2,3) and ss==bs==0
        if not series:assert ss==0
        if not bla:assert bs==0
    return rows

def oracle(c,scale,w,h,limit,p):
    with localcontext() as ctx:
        ctx.prec=300
        q=Decimal(10)**-p
        s=Decimal(scale)
        for y in range(h):
            for x in range(w):
                cr=Decimal(c[0])+Decimal(int(s*(2*x+1-w)/2/q))*q
                ci=Decimal(c[1])+Decimal(int(s*(h-2*y-1)/2/q))*q
                r=i=Decimal(0);escape=0
                for n in range(1,limit+1):
                    r,i=r*r-i*i+cr,2*r*i+ci
                    if r*r+i*i>4:escape=n;break
                yield escape

def compare(rows,expected):
    for row,want in zip(rows,expected):
        assert row[1]!=3 and row[0]==want,(row,want)

# Small bounded orbit: all modes must agree with the independent oracle.
common=settings(32,("0.1","0.2"),"1e-18",24)
ref=reference(common)
expected=list(oracle(("0.1","0.2"),"1e-18",2,1,24,32))
for s,b in [(0,0),(1,0),(0,1),(1,1)]:
    rows=render(common,2,1,ref,series=s,bla=b)
    compare(rows,expected)
    if s:assert any(r[3]>0 for r in rows),rows
    if b:assert any(r[4]>0 for r in rows),rows
compare(render(common,2,1,[0,0,0,0],direct=1),expected)
compare(render(common,2,1,[0,0,0,0],local=1),expected)
assert render(common,2,1,ref,tile=(0,0,1,1))[0][0]==expected[0]

# Escaping reference: preserve the first escape rather than skip its threshold.
common=settings(32,("1.1","0"),"1e-18",16)
ref=reference(common)
compare(render(common,2,1,ref),[2,2])

# Both c values collapse to the SAME binary64 coordinate; fixed-point
# arithmetic must distinguish the two sides of the real boundary.
for p,scale in [(64,"1e-30"),(128,"1e-100")]:
    c=("-2","0")
    common=settings(p,c,scale,16)
    expected=list(oracle(c,scale,2,1,16,p))
    assert expected==[1,0],expected
    ref=reference(common)
    cold=render(common,2,1,[0,0,0,0],direct=1)
    fast=render(common,2,1,ref)
    compare(cold,expected);compare(fast,expected)
    assert any(r[1]==1 for r in fast),fast

# Exact radius-two ambiguity is explicit instead of falsely black/escaped.
common=settings(32,("-2","0"),"1e-18",16)
row=render(common,1,1,[0,0,0,0],direct=1)[0]
assert row[0]==0 and row[1]==3,row
print("Deep zoom: limb arithmetic, perturbation, series, BLA, tile-local reference and 1e-100 boundary oracle passed")

if len(sys.argv)==4 and sys.argv[2]=="--report":
    pathlib.Path(sys.argv[3]).write_text(json.dumps({"host":platform.platform(),"scope":"Small real-runner correctness cases; process wall and VM time, not end-to-end rendering or guaranteed speedup","cases":records},indent=2),encoding="utf-8")
