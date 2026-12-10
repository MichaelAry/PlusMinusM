#!/usr/bin/env python3
"""Paired Release runner benchmark, not an automated correctness-test suite.

Compare existing language workloads; keep outputs, timing distributions and
profile metrics separate. No minimum speedup threshold or fabricated numbers.
"""
import argparse
import json
import pathlib
import platform
import statistics
import subprocess
import time

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("baseline",type=pathlib.Path)
parser.add_argument("candidate",type=pathlib.Path)
parser.add_argument("--repeats",type=int,default=5)
parser.add_argument("--timeout",type=float,default=60)
parser.add_argument("--output",type=pathlib.Path,default=pathlib.Path("vm-benchmark.json"))
args=parser.parse_args()
if not 1<=args.repeats<=30 or args.timeout<=0:parser.error("Invalid benchmark budget")
root=pathlib.Path(__file__).resolve().parents[1]
cases={
    "scalar_loop":"""i=0; acc=0; while(i<250000){ acc=acc+(i%17)*2; i=i+1; } print(acc);""",
    "function_calls":"""func calc(x,y){ local=x*x+y; return local%127; }
        i=0; acc=0; while(i<100000){ acc=acc+calc(i,3); i=i+1; } print(acc);""",
    "recursion":"""func fib(n){ if(n<2){return n;} return fib(n-1)+fib(n-2); } result=fib(23); print(result);""",
    "array_access":"""a[4096]; i=0; acc=0; while(i<150000){ j=i%4096; a[j]=j*2; acc=acc+a[j]; i=i+1; } print(acc);""",
    "math_builtins":"""i=0; acc=0; while(i<100000){ x=i/1000; acc=acc+sin(x)*sin(x)+cos(x)*cos(x); i=i+1; } print(acc);""",
    "complex_math":"""i=0; acc=0; while(i<80000){ z=complex(i%17,2); w=z*conj(z); acc=acc+re(w); i=i+1; } print(acc);""",
    "dynamic_scope":"""func inner(x){ v=v+x; return v; } func outer(n){ v=0; k=0;
        while(k<n){ inner(k%5); k=k+1; } return v; } result=outer(100000); print(result);""",
    "parallel":"""acc=0; func worker(n){ local=0; k=0; while(k<n){ local=local+k%11; k=k+1; }
        lock(acc); acc=acc+local; unlock(acc); } go worker(80000); go worker(80000); go worker(80000); go worker(80000); sync; print(acc);""",
    "mandelbrot":"""mb_mode=1;mb_width=120;mb_height=90;mb_center_re=-0.5;mb_center_im=0;mb_pixel_scale=3.5/120;mb_max_iter=64;\n"""+(root/"examples/mandelbrot_interactive.pm").read_text(encoding="utf-8"),
    "deep_zoom_reference":"""dg_mode=1;dg_f=16;dg_limit=128;dg_center_r=[-1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,7500,0];dg_center_i=[1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1000,0];\n"""+(root/"examples/mandelbrot_deep_zoom.pm").read_text(encoding="utf-8"),
}
def invoke(path,source,mode):
    start=time.perf_counter()
    p=subprocess.run([str(path.resolve()),mode],input=source.encode(),capture_output=True,timeout=args.timeout)
    wall=(time.perf_counter()-start)*1000
    report=json.loads(p.stdout)
    if p.returncode or not report["ok"]:raise RuntimeError(report["error"])
    metrics=report["metrics"]
    # Deterministic outputs only. No thread-order-sensitive drawing events.
    signature={k:report[k] for k in ("result","output","variables","raster","series")}
    return signature,{"wall_ms":wall,"execute_ms":metrics["execute_ms"],"compile_ms":metrics["compile_ms"],
        "program_instructions":metrics["program_instructions"],"executed_instructions":metrics["executed_instructions"],
        "opcode_hits":metrics["opcode_hits"]}
def summarize(samples):
    return {k:{"median":statistics.median(s[k] for s in samples),
               "min":min(s[k] for s in samples),"max":max(s[k] for s in samples)}
            for k in ("wall_ms","execute_ms","compile_ms")}
report={"scope":"Paired real Release runner invocations; run timings exclude profile mode; execute_ms includes VM preparation",
        "host":{"platform":platform.platform(),"machine":platform.machine(),"processor":platform.processor()},
        "baseline":str(args.baseline),"candidate":str(args.candidate),"repeats":args.repeats,"cases":{}}
paths={"baseline":args.baseline,"candidate":args.candidate}
for name,source in cases.items():
    record={}
    try:
        # Warm both versions once, alternate AB/BA to reduce ordering bias.
        signatures={}
        samples={k:[] for k in paths}
        for k,path in paths.items():signatures[k],_=invoke(path,source,"run")
        matches=signatures["baseline"]==signatures["candidate"]
        for n in range(args.repeats):
            for k in (("baseline","candidate") if n%2==0 else ("candidate","baseline")):
                signature,metrics=invoke(paths[k],source,"run")
                matches=matches and signature==signatures[k]
                samples[k].append(metrics)
        record["outputs_match"]=matches
        for k,path in paths.items():
            signature,profile=invoke(path,source,"profile")
            record[k]={"timing":summarize(samples[k]),"samples":samples[k],"profile":profile,
                       "profile_matches_run":signature==signatures[k]}
        a=record["baseline"]["timing"]["execute_ms"]["median"]
        b=record["candidate"]["timing"]["execute_ms"]["median"]
        record["execute_speedup"]=a/b if b>0 and matches else None
        a=record["baseline"]["timing"]["wall_ms"]["median"]
        b=record["candidate"]["timing"]["wall_ms"]["median"]
        record["wall_speedup"]=a/b if b>0 and matches else None
    except (OSError,ValueError,RuntimeError,subprocess.TimeoutExpired,KeyError) as e:
        record={"error":str(e)}
    report["cases"][name]=record
    print(name+": "+(record.get("error") or ("matching outputs, speedup="+str(record.get("execute_speedup")) if record.get("outputs_match") else "output disagreement")),flush=True)
args.output.write_text(json.dumps(report,indent=2,allow_nan=False),encoding="utf-8")
