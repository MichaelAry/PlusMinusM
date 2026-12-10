#!/usr/bin/env python3
"""Compare real PM tile kernels in Release runner processes.

This models the Studio 5 scheduler using a bounded Python worker pool. It is
not an end-to-end Tauri/Canvas benchmark. Run with the same viewport and build.
"""
import argparse
import concurrent.futures
import json
import os
import pathlib
import platform
import statistics
import subprocess
import time
from decimal import Decimal

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("runner", type=pathlib.Path)
parser.add_argument("--width", type=int, default=240)
parser.add_argument("--height", type=int, default=180)
parser.add_argument("--tile", type=int, default=40)
parser.add_argument("--iterations", type=int, default=128)
parser.add_argument("--workers", type=int, default=min(4, os.cpu_count() or 1))
parser.add_argument("--repeats", type=int, default=3)
parser.add_argument("--timeout", type=int, default=120)
parser.add_argument("--center-re", type=float, default=-0.5)
parser.add_argument("--center-im", type=float, default=0.0)
parser.add_argument("--span", type=float, default=3.5)
args = parser.parse_args()
if not (1 <= args.width <= 4096 and 1 <= args.height <= 4096 and
        args.width * args.height <= 540000 and 16 <= args.tile <= 40 and
        64 <= args.iterations <= 1024 and 1 <= args.workers <= 8 and
        args.repeats > 0 and args.timeout > 0 and 0 < args.span <= args.width):
    parser.error("invalid geometry or budget")
if args.center_im != 0:
    parser.error("comparison includes a symmetric viewport; use --center-im 0")
source = (pathlib.Path(__file__).resolve().parents[1] /
          "examples/mandelbrot_interactive.pm").read_text(encoding="utf-8")
scale = args.span / args.width

def dec(v):
    return format(Decimal(repr(v)), "f")

def tiles(mirror):
    h = (args.height + 1) // 2 if mirror else args.height
    return [(x,y,min(args.tile,args.width-x),min(args.tile,h-y))
            for y in range(0,h,args.tile) for x in range(0,args.width,args.tile)]

def run_tile(tile, limit, analytic, periodic, old_limit=0, previous=None):
    x,y,w,h = tile
    prefix = (f"mb_mode=3;mb_width={args.width};mb_height={args.height};"
              f"mb_center_re={dec(args.center_re)};mb_center_im={dec(args.center_im)};"
              f"mb_pixel_scale={dec(scale)};mb_max_iter={limit};"
              f"mb_tile_x={x};mb_tile_y={y};mb_tile_width={w};mb_tile_height={h};"
              f"mb_analytic={int(analytic)};mb_periodic={int(periodic)};")
    if previous is not None and any(0 < abs(v) < 1e-290
        for row in range(0,len(previous),5) for v in previous[row+1:row+3]):
        old_limit,previous=0,None
    state = "" if previous is None else "mb_previous=[" + ",".join(dec(v) for v in previous) + "];"
    if len(state)>850000:
        old_limit,previous,state=0,None,""
    prefix += f"mb_previous_limit={old_limit};" + state
    start=time.perf_counter()
    p=subprocess.run([str(args.runner.resolve()),"run"],
        input=(prefix+"\n"+source).encode(),capture_output=True,timeout=args.timeout)
    wall=(time.perf_counter()-start)*1000
    report=json.loads(p.stdout)
    if p.returncode or not report["ok"]:
        raise RuntimeError(report["error"])
    series=report["series"]
    assert series["stride"]==5 and len(series["values"])==5*w*h
    assert report["raster"] is None
    return tile,series["values"],wall,len(p.stdout),report["metrics"]

def run_phase(limit,workers,analytic,periodic,mirror,prior=None,old_limit=0):
    plan=tiles(mirror)
    start=time.perf_counter()
    states={}
    work=compile_ms=vm_ms=stdout=0
    escaped=[None]*(args.width*args.height)
    classifications=[0,0,0,0]
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
        futures=[pool.submit(run_tile,t,limit,analytic,periodic,old_limit,
                 None if prior is None else prior[t]) for t in plan]
        for future in concurrent.futures.as_completed(futures):
            t,rows,_,size,metrics=future.result()
            states[t]=rows
            work+=sum(rows[4::5])
            compile_ms+=metrics["compile_ms"]
            vm_ms+=metrics["execute_ms"]
            stdout+=size
            x,y,w,h=t
            for yy in range(h):
                for xx in range(w):
                    i=(yy*w+xx)*5
                    n,c=int(rows[i]),int(rows[i+3])
                    gy=y+yy
                    positions=[gy]
                    if mirror and args.height-1-gy!=gy:
                        positions.append(args.height-1-gy)
                    for pos in positions:
                        idx=pos*args.width+x+xx
                        assert escaped[idx] is None
                        escaped[idx]=n
                        classifications[c]+=1
    assert all(v is not None for v in escaped)
    return escaped,states,{"wall_ms":(time.perf_counter()-start)*1000,
        "vm_ms_sum":vm_ms,"compile_ms_sum":compile_ms,"stdout_bytes":stdout,
        "iterations":work,"baseline_iterations":sum(n or limit for n in escaped),
        "children":len(plan),"classification_counts":classifications,
        "workers":workers,"mirror":mirror,"analytic":analytic,"periodic":periodic,
        "max_iter":limit}

cases={}
for repeat in range(args.repeats):
    baseline,_,m=run_phase(args.iterations,1,False,False,False)
    cases.setdefault("reference",[]).append(m)
    for name,w,a,p,s in [
        ("cached_squares_and_analytic",1,True,False,False),
        ("brent_and_analytic",1,True,True,False),
        ("parallel",args.workers,True,True,False),
        ("parallel_symmetric",args.workers,True,True,True),
    ]:
        raster,_,m=run_phase(args.iterations,w,a,p,s)
        assert raster==baseline, f"{name}: raster differs from reference"
        cases.setdefault(name,[]).append(m)
    old=args.iterations//2
    _,state,m=run_phase(old,args.workers,True,True,True)
    cases.setdefault("initial_lower_limit",[]).append(m)
    raster,_,m=run_phase(args.iterations,args.workers,True,True,True,state,old)
    assert raster==baseline, "continued raster differs from reference"
    cases.setdefault("continuation_only",[]).append(m)
    print(f"completed comparison {repeat+1}/{args.repeats}",file=__import__("sys").stderr,flush=True)
summary={}
for name,rows in cases.items():
    summary[name]={"samples":rows,
        "wall_ms_median":statistics.median(r["wall_ms"] for r in rows),
        "iterations_median":statistics.median(r["iterations"] for r in rows)}
print(json.dumps({"host":{"os":platform.platform(),"machine":platform.machine(),
    "logical_cores":os.cpu_count()},"viewport":{"width":args.width,"height":args.height,
    "center_re":args.center_re,"center_im":args.center_im,"span":args.span},
    "tile":args.tile,"repeats":args.repeats,
    "scope":"Real .pm runner, Python scheduling; all final rasters compared with scalar finite reference",
    "cases":summary},indent=2))
