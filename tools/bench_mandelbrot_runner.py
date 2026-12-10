#!/usr/bin/env python3
"""Measure the actual Release runner; never replace the PM algorithm."""
import argparse, base64, json, os, platform, statistics, subprocess, time
from pathlib import Path
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('runner',type=Path)
p.add_argument('--repeats',type=int,default=3)
p.add_argument('--timeout',type=int,default=120)
args=p.parse_args()
if args.repeats<1 or args.timeout<1: p.error('positive repeats and timeout required')
source=(Path(__file__).resolve().parents[1]/'examples/mandelbrot_interactive.pm').read_text(encoding='utf-8')
def summary(a): return {'median':statistics.median(a),'min':min(a),'max':max(a)}
def measure(w,h,it,mode=1):
    prefix=f'mb_mode={mode};mb_width={w};mb_height={h};mb_center_re=-0.5;mb_center_im=0;mb_pixel_scale=3.5/{w};mb_max_iter={it};mb_selected_re=1;mb_selected_im=0;\n'
    values={k:[] for k in ('compile_ms','execute_ms','wall_ms','stdout_bytes','decoded_bytes','python_decode_ms')}
    for _ in range(args.repeats):
        start=time.perf_counter()
        proc=subprocess.run([str(args.runner.resolve()),'run'],input=(prefix+source).encode(),capture_output=True,timeout=args.timeout)
        wall=(time.perf_counter()-start)*1000
        data=json.loads(proc.stdout)
        if proc.returncode or not data['ok']: raise RuntimeError(data['error'])
        start=time.perf_counter()
        raw=base64.b64decode(data['raster']['data'],validate=True) if mode==1 else b''
        decode=(time.perf_counter()-start)*1000
        if mode==1 and len(raw)!=2*w*h: raise RuntimeError('invalid decoded length')
        for k,v in zip(values,(data['metrics']['compile_ms'],data['metrics']['execute_ms'],wall,len(proc.stdout),len(raw),decode)): values[k].append(v)
    return {k:summary(v) for k,v in values.items()}
cases=[]
for w,h,i,mode in [(240,180,64,1),(480,360,64,1),(480,360,128,1),(480,360,256,1),(900,600,128,1),(900,600,512,1),(1,1,64,2)]:
    result={'scenario':'raster' if mode==1 else 'orbit c=1','width':w,'height':h,'maxIter':i}
    try: result.update(measure(w,h,i,mode))
    except (subprocess.TimeoutExpired,RuntimeError,ValueError) as e: result['error']=str(e)
    cases.append(result)
    print(json.dumps(result),file=__import__('sys').stderr,flush=True)
try: ram=os.sysconf('SC_PAGE_SIZE')*os.sysconf('SC_PHYS_PAGES')
except (AttributeError,ValueError,OSError): ram=None
cpu=platform.processor()
if not cpu and Path('/proc/cpuinfo').exists():
    cpu=next((x.split(':',1)[1].strip() for x in Path('/proc/cpuinfo').read_text().splitlines() if x.startswith('model name')),platform.machine())
print(json.dumps({'host':{'os':platform.platform(),'cpu':cpu,'logical_cores':os.cpu_count(),'ram_bytes':ram},'repeats':args.repeats,'runner':str(args.runner),'note':'Use Release; Python decode timing is not GUI timing.','cases':cases},indent=2))
