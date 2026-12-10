"""Run the canonical .pm with the real C++ runner."""
import base64
import json
import pathlib
import struct
import subprocess
import sys
runner = sys.argv[1]
source = (pathlib.Path(__file__).resolve().parents[1] / 'examples/mandelbrot_interactive.pm').read_text()
def run(code, mode='run', ok=True):
    p = subprocess.run([runner, mode], input=code, text=True, capture_output=True, timeout=120)
    report = json.loads(p.stdout)
    assert report['ok'] == ok, report['error']
    assert p.returncode == (0 if ok else 1)
    return report
for c, expected, last in [(0, 0, 0), (1, 3, 5), (2, 2, 6), (-1, 0, 0), (-2, 0, 2)]:
    result = run(f'mb_mode=2; mb_selected_re={c}; mb_selected_im=0; mb_max_iter=4;\n'+source)
    rows = result['series']['values']
    assert len(rows) == 5 * ((expected or 4) + 1)
    assert rows[-4] == last and rows[-1] == bool(expected)
    assert rows[:5] == [0]*5
    assert result['raster'] is None
r = run('mb_mode=1; mb_width=1; mb_height=1; mb_center_re=1; mb_center_im=0; mb_pixel_scale=1; mb_max_iter=3;\n'+source)
assert struct.unpack('<H', base64.b64decode(r['raster']['data'])) == (3,)
r = run('a=[1,256,65535]; emit_frame(3,1,a); point(1,2);')
assert struct.unpack('<3H', base64.b64decode(r['raster']['data'])) == (1,256,65535)
assert len(r['plot']['events']) == 1
for code in ['a=[1]; emit_frame(0,1,a);','a=[1]; emit_frame(1.5,1,a);','a=[1]; emit_frame(2,1,a);','a=[65536]; emit_frame(1,1,a);','a=[1]; emit_frame(1,1,a); emit_frame(1,1,a);','emit_frame(1,1,1);','emit_frame(1);']:
    run(code, ok=False)
for mode in ['compile','profile','trace']:
    r=run('a=[1]; emit_frame(1,1,a);', mode)
    assert (r['raster'] is None) == (mode=='compile')
print('Mandelbrot runner smoke passed')

# Compare the optimized and resumed PM kernel against an independent scalar
# oracle. Test different tiles on odd/even grids, non-zero offsets and c=-2.
def reference(cr, ci, limit):
    zr = zi = 0.0
    for n in range(1, limit + 1):
        next_re = zr * zr - zi * zi + cr
        zi = 2 * zr * zi + ci
        zr = next_re
        if zr * zr + zi * zi > 4:
            return n
    return 0

def tile(w, h, x, y, tw, th, limit, center=(-0.5, 0), scale=0.1,
         analytic=1, periodic=1, prior=None, old=0):
    prefix = (f'mb_mode=3;mb_width={w};mb_height={h};mb_tile_x={x};mb_tile_y={y};'
              f'mb_tile_width={tw};mb_tile_height={th};mb_max_iter={limit};'
              f'mb_center_re={center[0]:.17f};mb_center_im={center[1]:.17f};'
              f'mb_pixel_scale={scale:.17f};mb_analytic={analytic};mb_periodic={periodic};'
              f'mb_previous_limit={old};')
    if prior is not None:
        # Fixed decimal rather than scientific notation: scanner contract.
        from decimal import Decimal
        prefix += 'mb_previous=[' + ','.join(format(Decimal(repr(v)), 'f') for v in prior) + '];'
    r = run(prefix + '\n' + source)
    assert r['raster'] is None
    s = r['series']
    assert s['version'] == 1 and s['stride'] == 5
    assert len(s['values']) == 5 * tw * th
    return s['values']

for w, h, x, y, tw, th, center, scale in [
    (17, 15, 3, 5, 9, 7, (-0.5, 0), 0.125),
    (20, 16, 5, 3, 12, 10, (-0.75, 0.125), 0.0625),
    (1, 1, 0, 0, 1, 1, (-2, 0), 0.125),
    (1, 1, 0, 0, 1, 1, (0, 0), 0.125),
    (1, 1, 0, 0, 1, 1, (1, 0), 0.125),
]:
    a = tile(w,h,x,y,tw,th,16,center,scale)
    b = tile(w,h,x,y,tw,th,64,center,scale,prior=a,old=16)
    c = tile(w,h,x,y,tw,th,64,center,scale,analytic=0,periodic=0)
    expected = [reference(center[0]+(xx+0.5-w/2)*scale,
                          center[1]-(yy+0.5-h/2)*scale,64)
                for yy in range(y,y+th) for xx in range(x,x+tw)]
    assert b[::5] == c[::5] == expected, (center, b[::5], expected)
    for i in range(0,len(a),5):
        if a[i+3] != 0:
            assert b[i:i+4] == a[i:i+4] and b[i+4] == 0
        else:
            assert 0 < b[i+4] <= 48
    assert all(0 <= n <= 64 for n in c[4::5])
# Isolate exact-cycle handling by disabling analytic test.
periodic = tile(1,1,0,0,1,1,64,(0,0),0.125,analytic=0)
assert periodic == [0,0,0,3,1], periodic
boundary = tile(1,1,0,0,1,1,64,(-2,0),0.125,analytic=0)
assert boundary[0] == 0 and boundary[3] == 3
print('Optimized/resumable Mandelbrot PM differential tests passed')
