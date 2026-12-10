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
