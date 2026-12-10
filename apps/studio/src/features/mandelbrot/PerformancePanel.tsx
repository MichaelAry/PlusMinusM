import type { RenderStats } from "../../api/visualization";
import { avoidedIterations, type DiagnosticLayer } from "./performance";
import type { Settings } from "./store";

type Props={
  settings:Settings & {update:(change:Partial<Settings>)=>void};
  stats:RenderStats|null;
  limit:number;
  layer:DiagnosticLayer;
  legend:string;
  paintMs:number;
  onClearCache:()=>void;
};
const fmt=(n:number)=>n.toLocaleString();
export function PerformancePanel({settings:s,stats,limit,layer,legend,paintMs,onClearCache}:Props){
  const flags:[keyof Pick<Settings,"analytic"|"periodic"|"symmetry"|"cache"|"resume"|"adaptive"|"preview"|"snapPan">,string,string][]=[
    ["analytic","Interior tests","Conservative cardioid and period-2 disk tests"],
    ["periodic","Brent cycles","Exact finite-machine recurrence only"],
    ["symmetry","Real-axis symmetry","Only when the viewport center has Im=0"],
    ["cache","Tile cache","32 MiB bounded LRU"],
    ["resume","Continue iterations","Reuse exact prior states at a higher iteration limit"],
    ["adaptive","Adaptive budget","Base + 16 iterations per doubling of zoom, max 1024"],
    ["preview","Cold preview","Low-resolution preview on initial load only"],
    ["snapPan","Snap pan to tiles","Align pan to tile increments; cache still requires bitwise coordinate identity"]
  ];
  return <details className="mb-performance">
    <summary>PERFORMANCE {stats? " · "+stats.tiles_done+"/"+stats.tiles_total+" tiles · "+fmt(stats.iterations)+" iterations":""}</summary>
    <div className="mb-performance-inner">
      <div className="mb-performance-controls">
        <label>Workers <select aria-label="Mandelbrot workers" value={s.workers} onChange={e=>s.update({workers:Number(e.target.value)})}>{Array.from({length:8},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></label>
        <label>Tile <select aria-label="Mandelbrot tile size" value={s.tileSize} onChange={e=>s.update({tileSize:Number(e.target.value)})}>{[16,24,32,40].map(n=><option key={n} value={n}>{n}×{n}</option>)}</select></label>
        {flags.map(([key,label,title])=><label key={key} title={title}><input type="checkbox" checked={s[key]} disabled={key==="resume"&&!s.cache} onChange={e=>s.update({[key]:e.target.checked})}/>{label}</label>)}
        <button onClick={onClearCache}>Clear cache</button>
        <button title="Sequential scalar reference, no analytic or periodic shortcuts or cache" onClick={()=>s.update({workers:1,analytic:false,periodic:false,symmetry:false,cache:false,resume:false,adaptive:false,preview:false,snapPan:false})}>Reference</button>
        <button onClick={()=>s.update({workers:4,tileSize:40,analytic:true,periodic:true,symmetry:true,cache:true,resume:true,adaptive:false,preview:true,snapPan:false})}>Optimized</button>
        <span>Effective maxIter {limit}</span>
      </div>
      {stats&&<>
        <progress aria-label="Completed Mandelbrot tiles" max={stats.tiles_total} value={stats.tiles_done}/>
        <div className="mb-performance-grid">
          {[
            ["Tiles",fmt(stats.tiles_done)+"/"+fmt(stats.tiles_total)],
            ["Worker cap",fmt(stats.worker_limit)],
            ["Fresh pixels",fmt(stats.pixels_computed)],
            ["Resumed pixels",fmt(stats.pixels_resumed)],
            ["Reused pixels",fmt(stats.pixels_reused)],
            ["Mirrored pixels",fmt(stats.pixels_mirrored)],
            ["Escaped",fmt(stats.escaped)],
            ["Unresolved",fmt(stats.unresolved)],
            ["Analytic interior",fmt(stats.analytic)],
            ["Exact machine cycles",fmt(stats.periodic)],
            ["New iterations",fmt(stats.iterations)],
            ["Baseline iterations avoided*",fmt(avoidedIterations(stats))],
            ["Wall time",stats.wall_ms.toFixed(1)+" ms"],
            ["Sum of VM times",stats.vm_ms_sum.toFixed(1)+" ms"],
            ["Sum of compile times",stats.compile_ms_sum.toFixed(1)+" ms"],
            ["Iterations / wall sec",stats.wall_ms>0?fmt(Math.round(stats.iterations/(stats.wall_ms/1000))):"—"],
            ["Cached state memory",(stats.cache_bytes/1048576).toFixed(2)+" MiB"],
            ["Canvas paint / recolor sum",paintMs.toFixed(1)+" ms"]
          ].map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}
        </div>
        <small>*Baseline is finite escape-time work for the current classified pixel map without shortcuts or reuse; not a measured runtime speedup. Worker times sum across parallel jobs.</small>
      </>}
      <small><strong>{layer==="escape"?"Escape map":"Diagnostic map"}: </strong>{legend}</small>
    </div>
  </details>;
}
