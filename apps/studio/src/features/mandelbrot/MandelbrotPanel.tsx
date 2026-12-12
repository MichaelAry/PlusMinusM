import { lazy, Suspense, useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type KeyboardEvent } from "react";
import { native } from "../../api/native";
import type { VisualizationRequest, RenderStats } from "../../api/visualization";
import { monaco } from "../editor/monaco";
import { paletteNames, type Palette } from "./palettes";
import { useTiledLane } from "./tileJobs";
import { adaptiveLimit, workerColors, diagnosticLayers, layerLabels, layerLegends, TileSurface, type DiagnosticLayer } from "./performance";
import { PerformancePanel } from "./PerformancePanel";
import { AdvancedRenderingPanel } from "./AdvancedRenderingPanel";
import { ResearchLab } from "./ResearchLab";
import { DeepZoomPanel } from "./DeepZoomPanel";
import { pan, resetView, resizeRaster, toComplex, toRaster, zoomAt, type ComplexPoint, type Viewport } from "./viewport";
import { useJobLane } from "./jobs";
import { drawOrbit, OrbitPanel, orbitRows, type OrbitRow } from "./OrbitPanel";
import { qualities, useMandelbrotSettings, type Quality } from "./store";
import "./mandelbrot.css";

const VolumePanel = lazy(() => import("./VolumePanel"));
const emptyOrbit: OrbitRow[] = [];
function request(mode: "raster"|"orbit",v:Viewport,limit:number,c?:ComplexPoint): Omit<VisualizationRequest,"job_id"> {
  return {mode,width:v.width,height:v.height,center_re:v.centerRe,center_im:v.centerIm,pixel_scale:v.pixelScale,
    max_iter:limit,selected_re:c?.re??0,selected_im:c?.im??0};
}
function fit(w:number,h:number,v:Viewport){const k=Math.min(w/v.width,h/v.height);return {x:(w-v.width*k)/2,y:(h-v.height*k)/2,k};}
function SourceViewer({ onClose }: {onClose:()=>void}) {
  const host=useRef<HTMLDivElement>(null);const [error,setError]=useState("");
  useEffect(()=>{
    if(!host.current)return;
    const model=monaco.editor.createModel("// Loading canonical PlusMinus source...", "plusminus");
    const editor=monaco.editor.create(host.current,{model,theme:"plusminus-graphite",readOnly:true,automaticLayout:true,minimap:{enabled:false}});
    let live=true;void native.mandelbrotSource().then(s=>{if(live)model.setValue(s);}).catch(e=>{if(live)setError(String(e));});
    return()=>{live=false;editor.dispose();model.dispose();};
  },[]);
  return <div className="mb-source" role="dialog" aria-label="Canonical Mandelbrot PlusMinus source">
    <header>examples/mandelbrot_interactive.pm <button onClick={onClose}>Close</button></header>
    {error&&<div role="alert">{error}</div>}<div className="mb-source-editor" ref={host}/>
  </div>;
}

export function MandelbrotPanel() {
  const [volume,setVolume]=useState(false);
  const settings=useMandelbrotSettings();
  const {palette,maxIter:baseLimit,quality,overlay,workers,tileSize,analytic,periodic,symmetry,cache,resume,adaptive,preview,snapPan,update}=settings;
  const [view,setView]=useState(()=>resetView(qualities[quality][0],qualities[quality][1]));
  const limit=adaptiveLimit(view,baseLimit,adaptive);
  const [frame,setFrame]=useState<TileSurface|null>(null),[partial,setPartial]=useState<TileSurface|null>(null);
  const frameRef=useRef<TileSurface|null>(null),partialRef=useRef<TileSurface|null>(null);
  const [status,setStatus]=useState("Rendering"),[orbitStatus,setOrbitStatus]=useState("");
  const [progress,setProgress]=useState<RenderStats|null>(null),[drawRevision,setDrawRevision]=useState(0);
  const [layer,setLayer]=useState<DiagnosticLayer>("escape");
  const visual=useRef({palette,layer});visual.current={palette,layer};
  const focus=useRef({x:.5,y:.5});
  const [selected,setSelected]=useState<ComplexPoint|null>(null),[cursor,setCursor]=useState<ComplexPoint|null>(null),[rows,setRows]=useState<OrbitRow[]>(emptyOrbit),[index,setIndex]=useState(-1),[count,setCount]=useState(0),[playing,setPlaying]=useState(false);
  const [advanced,setAdvanced]=useState(false),[research,setResearch]=useState(false),[deep,setDeep]=useState(false);
  const [sidebar,setSidebar]=useState(true),[source,setSource]=useState(false),[revision,setRevision]=useState(0);
  const [dragView,setDragView]=useState<Viewport|null>(null);
  const rasterLane=useTiledLane(),orbitLane=useJobLane();
  const rasterSubmit=rasterLane.submit,rasterCancel=rasterLane.cancel,orbitSubmit=orbitLane.submit,orbitCancel=orbitLane.cancel;
  const canvas=useRef<HTMLCanvasElement>(null);
  const freshRevision=useRef(-1);
  const pendingRaster=useRef<ReturnType<typeof setTimeout>|null>(null);
  const renderGeneration=useRef(0);
  const drag=useRef<{id:number;x:number;y:number;view:Viewport}|null>(null);
  const display=dragView??view;

  useEffect(()=>{
    if(advanced||research||deep||volume)return;
    const generation=++renderGeneration.current;
    let raf:number|null=null;
    let latest:RenderStats|null=null;
    setStatus("Queued");setProgress(null);
    partialRef.current=null;setPartial(null);
    const queueDraw=(stats:RenderStats|null)=>{
      latest=stats;
      if(raf!==null)return;
      raf=requestAnimationFrame(()=>{
        raf=null;
        if(generation!==renderGeneration.current)return;
        setProgress(latest);
        setDrawRevision(n=>n+1);
      });
    };
    const error=(message:string)=>{
      if(generation===renderGeneration.current){
        partialRef.current=null;setPartial(null);setStatus("Error: "+message);
      }
    };
    const pass=async(v:Viewport,budget:number,final:boolean)=>{
      if(generation!==renderGeneration.current)return false;
      const surface=new TileSurface(v,budget,visual.current.palette,visual.current.layer);
      partialRef.current=surface;setPartial(surface);setProgress(null);
      setStatus(final?"Rendering tiles":"Rendering initial preview");
      return rasterSubmit({
        viewport:request("raster",v,budget),
        workers,tile_size:tileSize,analytic,periodic,symmetry,cache:cache && !bypassCache,resume,
        focus_x:focus.current.x,focus_y:focus.current.y
      },tile=>{
        if(generation!==renderGeneration.current)return;
        if(surface.add(tile,visual.current.palette,visual.current.layer))queueDraw(surface.stats);
      },stats=>{
        if(generation!==renderGeneration.current)return;
        surface.finish(stats);
        if(raf!==null){cancelAnimationFrame(raf);raf=null;}
        frameRef.current=surface;setFrame(surface);
        partialRef.current=null;setPartial(null);
        setProgress(stats);setDrawRevision(n=>n+1);
        setStatus(final?"Ready":"Preview ready");
      },error);
    };
    const bypassCache=freshRevision.current===revision;
    const render=async()=>{
      try{
        // During navigation, reuse the previous visible frame; do not render
        // a second full preview every time. Only cold-starts need a coarse pass.
        if(preview&&!frameRef.current&&view.width>240){
          const coarse=resizeRaster(view,120,90);
          if(coarse.width!==view.width){
            const ok=await pass(coarse,Math.min(32,limit),false);
            if(!ok||generation!==renderGeneration.current)return;
          }
        }
        if(generation===renderGeneration.current)await pass(view,limit,true);
      }catch(e){error(String(e));}
    };
    pendingRaster.current=setTimeout(()=>{pendingRaster.current=null;freshRevision.current=-1;void render();},120);
    return()=>{
      ++renderGeneration.current;
      if(pendingRaster.current!==null){clearTimeout(pendingRaster.current);pendingRaster.current=null;}
      if(raf!==null)cancelAnimationFrame(raf);
      rasterCancel();
    };
  },[advanced,research,deep,volume,view,limit,revision,workers,tileSize,analytic,periodic,symmetry,cache,resume,preview,rasterSubmit,rasterCancel]);

  // Palette and diagnostic changes touch only completed tile buffers.
  useEffect(()=>{
    frameRef.current?.recolor(palette,layer);
    if(partialRef.current!==frameRef.current)partialRef.current?.recolor(palette,layer);
    setDrawRevision(n=>n+1);
  },[palette,layer]);
  useEffect(()=>{
    setPlaying(false);setRows(emptyOrbit);setCount(0);setIndex(-1);
    if(advanced||research||deep||volume||!selected){setOrbitStatus("");return;}
    setOrbitStatus("Computing orbit");
    // Orbit depends only on c and maxIter, not on camera or quality.
    void orbitSubmit(request("orbit",resetView(480,360),limit,selected),response=>{
      if(!response.report.series)throw Error("Runner returned no orbit");
      const data=orbitRows(response.report.series,limit);setRows(data);setCount(data.length);setOrbitStatus("Ready");
    },message=>setOrbitStatus("Error: "+message));
    return orbitCancel;
  },[advanced,research,deep,volume,selected,limit,orbitSubmit,orbitCancel]);
  useEffect(()=>{
    if(!playing)return;const timer=setInterval(()=>setCount(n=>Math.min(n+1,rows.length)),100);
    return()=>clearInterval(timer);
  },[playing,rows.length]);
  useEffect(()=>{if(playing&&count>=rows.length)setPlaying(false);},[count,rows.length,playing]);
  const draw=useCallback(()=>{
    const el=canvas.current;if(!el)return;const ctx=el.getContext("2d");if(!ctx)return;
    const rect=el.getBoundingClientRect(),w=rect.width,h=rect.height,dpr=el.ownerDocument.defaultView?.devicePixelRatio??1;
    if(w<1||h<1)return;
    const dw=Math.round(w*dpr),dh=Math.round(h*dpr);
    if(el.width!==dw)el.width=dw;if(el.height!==dh)el.height=dh;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.fillStyle="#0b0c0e";ctx.fillRect(0,0,w,h);
    const v=display,f=fit(w,h,v);ctx.imageSmoothingEnabled=false;
    const map=(c:ComplexPoint)=>{const p=toRaster(v,c);return{x:f.x+p.x*f.k,y:f.y+p.y*f.k};};
    ctx.save();ctx.beginPath();ctx.rect(f.x,f.y,v.width*f.k,v.height*f.k);ctx.clip();
    // Old image is a placeholder, not a numerically exact new grid.
    // Diagnostic modes suppress stale pixels entirely.
    const drawSurface=(surface:TileSurface|null)=>{
      if(!surface)return;
      const origin=map(toComplex(surface.view,0,0));
      const scale=surface.view.pixelScale/v.pixelScale*f.k;
      ctx.drawImage(surface.canvas,origin.x,origin.y,surface.view.width*scale,surface.view.height*scale);
    };
    if(layer==="escape"||(!partial&&frame?.view===view))drawSurface(frame);
    drawSurface(partial);
    if(overlay&&rows.length){
      const zero=map({re:0,im:0}),radius=2*f.k/v.pixelScale;
      // Avoid drawing astronomically large paths outside the visible viewport.
      if(radius<1e7){ctx.strokeStyle="#a7a9ad";ctx.beginPath();ctx.arc(zero.x,zero.y,radius,0,Math.PI*2);ctx.stroke();}
      drawOrbit(ctx,rows,count,map,index);
    }
    if(selected){const p=map(selected);ctx.strokeStyle="#fff";ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(p.x-6,p.y);ctx.lineTo(p.x+6,p.y);ctx.moveTo(p.x,p.y-6);ctx.lineTo(p.x,p.y+6);ctx.stroke();}
    ctx.restore();
  },[frame,partial,display,view,layer,overlay,rows,count,index,selected]);
  const drawRef=useRef(draw);drawRef.current=draw;
  useEffect(()=>{draw();},[draw,drawRevision]);
  useEffect(()=>{
    const el=canvas.current;if(!el)return;
    const ro=new ResizeObserver(()=>drawRef.current());ro.observe(el);return()=>ro.disconnect();
  },[advanced,research,deep]);
  const relative=useCallback((clientX:number,clientY:number,v:Viewport)=>{
    const rect=canvas.current?.getBoundingClientRect();if(!rect||rect.width<=0||rect.height<=0)return null;
    const f=fit(rect.width,rect.height,v);const x=(clientX-rect.left-f.x)/f.k,y=(clientY-rect.top-f.y)/f.k;
    return x>=0&&y>=0&&x<=v.width&&y<=v.height?{x,y}:null;
  },[]);
  useEffect(()=>{
    const el=canvas.current;if(!el)return;
    const wheel=(e:WheelEvent)=>{if(drag.current)return;
      const p=relative(e.clientX,e.clientY,view);if(!p)return;
      e.preventDefault();focus.current={x:p.x/view.width,y:p.y/view.height};const factor=e.deltaY<0?.8:1.25;setView(v=>zoomAt(v,factor,p.x/view.width*v.width,p.y/view.height*v.height));};
    el.addEventListener("wheel",wheel,{passive:false});return()=>el.removeEventListener("wheel",wheel);
  },[advanced,research,deep,volume,view,relative]);
  function zoom(factor:number){setView(v=>zoomAt(v,factor,v.width/2,v.height/2));}
  function reset(){setView(resetView(qualities[quality][0],qualities[quality][1]));}
  function releaseDrag(){const d=drag.current;drag.current=null;setDragView(null);if(d&&canvas.current?.hasPointerCapture(d.id))canvas.current.releasePointerCapture(d.id);}
  function cancel(){++renderGeneration.current;if(pendingRaster.current!==null){clearTimeout(pendingRaster.current);pendingRaster.current=null;}rasterCancel();orbitCancel();partialRef.current=null;setPartial(null);setStatus("Cancelled");setOrbitStatus("Cancelled");setPlaying(false);releaseDrag();}
  function cycle(){update({palette:paletteNames[(paletteNames.indexOf(palette)+1)%paletteNames.length]});}
  function keys(e:KeyboardEvent<HTMLCanvasElement>){if(e.ctrlKey||e.altKey||e.metaKey)return;
    switch(e.key.toLowerCase()){case "+":case "=":zoom(.8);break;case "-":zoom(1.25);break;case "0":reset();break;case "c":cycle();break;case "escape":cancel();break;default:return;}
    e.preventDefault();e.stopPropagation();}
  function dragPan(v:Viewport,dx:number,dy:number){
    const shift=(n:number)=>snapPan?Math.round(n/tileSize)*tileSize:n;
    return pan(v,shift(dx),shift(dy));
  }
  function down(e:ReactPointerEvent<HTMLCanvasElement>){if(e.button!==0||!relative(e.clientX,e.clientY,view))return;e.currentTarget.focus();drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,view};e.currentTarget.setPointerCapture(e.pointerId);}
  function move(e:ReactPointerEvent<HTMLCanvasElement>){
    const d=drag.current;
    if(d&&d.id===e.pointerId){
      const dx=e.clientX-d.x,dy=e.clientY-d.y;
      if(Math.hypot(dx,dy)>4||dragView){const r=e.currentTarget.getBoundingClientRect(),f=fit(r.width,r.height,d.view);setDragView(dragPan(d.view,dx/f.k,dy/f.k));}
    }
    const p=relative(e.clientX,e.clientY,display);if(p)focus.current={x:p.x/display.width,y:p.y/display.height};setCursor(p?toComplex(display,p.x,p.y):null);
  }
  function up(e:ReactPointerEvent<HTMLCanvasElement>){const d=drag.current;if(!d||d.id!==e.pointerId)return;releaseDrag();
    const dx=e.clientX-d.x,dy=e.clientY-d.y;
    if(Math.hypot(dx,dy)>4){const r=e.currentTarget.getBoundingClientRect();const f=fit(r.width,r.height,d.view);setView(dragPan(d.view,dx/f.k,dy/f.k));}
    else{const p=relative(e.clientX,e.clientY,d.view);if(p)setSelected(toComplex(d.view,p.x,p.y));}}
  if(volume)return <Suspense fallback={<div className="mb-panel">Loading 3D Fractal Explorer…</div>}>
    <VolumePanel onClose={()=>setVolume(false)}/>
  </Suspense>;
  if(deep)return <DeepZoomPanel selected={selected} initialWorkers={workers} onClose={()=>setDeep(false)}/>;
  if(research)return <ResearchLab initialC={selected??{re:-0.75,im:0.1}} initialWorkers={workers} onClose={()=>setResearch(false)} onLocate={c=>{setSelected(c);setView(v=>({...v,centerRe:c.re,centerIm:c.im,pixelScale:Math.min(v.pixelScale,0.5/v.width)}));setResearch(false);}}/>;
  if(advanced)return <AdvancedRenderingPanel initialView={view} initialLimit={limit} initialWorkers={workers} onClose={()=>setAdvanced(false)}/>;
  return <div className="mb-panel">
    <header className="mb-toolbar"><strong>MANDELBROT EXPLORER</strong>
      <label>Palette <select aria-label="Palette" value={palette} onChange={e=>update({palette:e.target.value as Palette})}>{paletteNames.map(p=><option key={p}>{p}</option>)}</select></label>
      <button onClick={()=>zoom(1.25)}>−</button><button onClick={()=>zoom(.8)}>+</button><button onClick={reset}>Reset View</button>
      <label>Iterations <input aria-label="Maximum iterations" type="number" min={32} max={1024} step={1} key={baseLimit} defaultValue={baseLimit} onBlur={e=>{const n=e.target.valueAsNumber;if(Number.isInteger(n)&&n>=32&&n<=1024)update({maxIter:n});else e.target.value=String(baseLimit);}} onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur();}}/></label>
      <select aria-label="Quality" value={quality} onChange={e=>{const q=e.target.value as Quality;const next=resizeRaster(view,qualities[q][0],qualities[q][1]);if(next.width===qualities[q][0]){update({quality:q});setView(next);}}}>{Object.entries(qualities).map(([q,[w,h]])=><option key={q} value={q}>{q} {w}×{h}</option>)}</select>
      <label>Layer <select aria-label="Diagnostic layer" value={layer} onChange={e=>setLayer(e.target.value as DiagnosticLayer)}>{diagnosticLayers.map(l=><option key={l} value={l}>{layerLabels[l]}</option>)}</select></label>
      <button aria-pressed={layer==="worker"} onClick={()=>setLayer(layer==="worker"?"escape":"worker")}>Worker map</button>
      <button onClick={()=>{cancel();setVolume(true);}}>3D Fractal Explorer</button>
      <button onClick={()=>setRevision(n=>n+1)}>Render</button><button onClick={cancel}>Cancel</button><button onClick={()=>setSource(true)}>Source</button><button onClick={()=>{cancel();setAdvanced(true);}}>Advanced rendering</button><button onClick={()=>{cancel();setResearch(true);}}>Research lab</button><button onClick={()=>{cancel();setDeep(true);}}>Deep zoom</button><button onClick={()=>setSidebar(s=>!s)}>{sidebar?"Hide orbit":"Show orbit"}</button>
    </header>
    <PerformancePanel settings={settings} limit={limit} stats={progress} layer={layer} legend={layerLegends[layer]}
      paintMs={(partial??frame)?.paintMs??0} onClearCache={()=>{void native.clearMandelbrotCache().then(()=>setRevision(n=>n+1)).catch(e=>setStatus("Error: "+String(e)));}}/>
    {layer==="worker" && <div className="mb-controls">
      {workerColors.slice(0,workers).map((rgb,i)=>
        <span key={i} style={{color:"rgb("+rgb.join(",")+")"}}>■ Worker {i+1} · {(partial??frame)?.workerTiles[i]??0}</span>)}
      <span style={{color:"#499e6f"}}>■ Cached · {(partial??frame)?.cacheHits??0}</span>
      <span style={{color:"#79a7dd"}}>■ Mirrored</span>
      <button onClick={()=>{freshRevision.current=revision+1;setRevision(revision+1);}}>Render without cache</button>
    </div>}
    <div className="mb-content"><div className="mb-stage"><canvas ref={canvas} tabIndex={0} aria-label="Mandelbrot complex plane" onKeyDown={keys} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={()=>setCursor(null)} onPointerCancel={releaseDrag} onLostPointerCapture={()=>{drag.current=null;setDragView(null);}}/>
      {!frame&&(!partial||!partial.pixels)&&<div className="mb-overlay">{status}</div>}</div>
      {sidebar&&<aside className="mb-sidebar"><strong>SELECTED POINT</strong><span>{selected?selected.re.toPrecision(10)+" "+(selected.im<0?"−":"+")+" "+Math.abs(selected.im).toPrecision(10)+"i":"Click a point on the plane"}</span>
      <div className="mb-controls"><label><input type="checkbox" checked={overlay} onChange={e=>update({overlay:e.target.checked})}/> Overlay</label><button onClick={()=>setSelected(null)}>Clear</button></div>
      <div role="status">{orbitStatus}</div><OrbitPanel rows={rows} count={count} selected={index} onSelect={n=>{setPlaying(false);setIndex(n);setCount(n+1);}}/>
      <div className="mb-controls"><button disabled={!rows.length} onClick={()=>{setCount(1);setIndex(-1);setPlaying(true);}}>Play</button><button disabled={!playing} onClick={()=>setPlaying(false)}>Pause</button><button disabled={!rows.length||count>=rows.length} onClick={()=>{setPlaying(false);setCount(n=>Math.min(n+1,rows.length));}}>Step</button><span>{count}/{rows.length}</span></div></aside>}
    </div>
    <footer className="mb-footer"><span role="status">{status}</span><span>{view.width}×{view.height} · scale {view.pixelScale.toExponential(3)}</span><span>maxIter {limit}{adaptive?" (adaptive)":""}</span><span>{cursor?"c = "+cursor.re.toPrecision(7)+", "+cursor.im.toPrecision(7)+"i":"Cursor —"}</span>{progress&&<span>Tiles {progress.tiles_done}/{progress.tiles_total} · wall {progress.wall_ms.toFixed(1)} ms · work {progress.iterations.toLocaleString()}</span>}</footer>
    {source&&<SourceViewer onClose={()=>setSource(false)}/>}
  </div>;
}
