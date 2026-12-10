import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type KeyboardEvent } from "react";
import { native } from "../../api/native";
import type { VisualizationRequest } from "../../api/visualization";
import { monaco } from "../editor/monaco";
import { decodeRaster } from "./raster";
import { makeLut, paletteNames, recolor, type Palette } from "./palettes";
import { pan, resetView, resizeRaster, toComplex, toRaster, zoomAt, type ComplexPoint, type Viewport } from "./viewport";
import { useJobLane } from "./jobs";
import { drawOrbit, OrbitPanel, orbitRows, type OrbitRow } from "./OrbitPanel";
import { qualities, useMandelbrotSettings, type Quality } from "./store";
import "./mandelbrot.css";

interface Frame { view: Viewport; limit: number; values: Uint16Array; wall: number; vm: number | null; decode: number }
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
  const palette=useMandelbrotSettings(s=>s.palette),limit=useMandelbrotSettings(s=>s.maxIter),quality=useMandelbrotSettings(s=>s.quality),overlay=useMandelbrotSettings(s=>s.overlay),update=useMandelbrotSettings(s=>s.update);
  const [view,setView]=useState(()=>resetView(qualities[quality][0],qualities[quality][1]));
  const [frame,setFrame]=useState<Frame|null>(null),[status,setStatus]=useState("Rendering"),[orbitStatus,setOrbitStatus]=useState("");
  const [selected,setSelected]=useState<ComplexPoint|null>(null),[cursor,setCursor]=useState<ComplexPoint|null>(null),[rows,setRows]=useState<OrbitRow[]>(emptyOrbit),[index,setIndex]=useState(-1),[count,setCount]=useState(0),[playing,setPlaying]=useState(false);
  const [sidebar,setSidebar]=useState(true),[source,setSource]=useState(false),[revision,setRevision]=useState(0);
  const [dragView,setDragView]=useState<Viewport|null>(null);
  const rasterLane=useJobLane(),orbitLane=useJobLane();
  const rasterSubmit=rasterLane.submit,rasterCancel=rasterLane.cancel,orbitSubmit=orbitLane.submit,orbitCancel=orbitLane.cancel;
  const canvas=useRef<HTMLCanvasElement>(null);
  const pendingRaster=useRef<ReturnType<typeof setTimeout>|null>(null);
  const renderGeneration=useRef(0);
  const drag=useRef<{id:number;x:number;y:number;view:Viewport}|null>(null);
  const display=dragView??view;

  useEffect(()=>{
    const generation=++renderGeneration.current;
    setStatus("Rendering");
    const render=async()=>{
      const receive=(v:Viewport,final:boolean)=> (response:Awaited<ReturnType<typeof native.renderMandelbrot>>)=>{
        if(!response.report.raster)throw Error("Runner returned no raster");
        const start=performance.now();const values=decodeRaster(response.report.raster,limit);
        if(generation!==renderGeneration.current)return;
        setFrame({view:v,limit,values,wall:response.wall_ms,vm:response.report.metrics.execute_ms,decode:performance.now()-start});
        setStatus(final?"Ready":"Preview ready; rendering final");
      };
      const error=(message:string)=>{if(generation===renderGeneration.current)setStatus("Error: "+message);};
      if(view.width>240){
        const preview=resizeRaster(view,240,180);
        if(preview.width!==view.width){
          const ok=await rasterSubmit(request("raster",preview,limit),receive(preview,false),error);
          if(!ok||generation!==renderGeneration.current)return;
        }
      }
      if(generation===renderGeneration.current)await rasterSubmit(request("raster",view,limit),receive(view,true),error);
    };
    pendingRaster.current=setTimeout(()=>{pendingRaster.current=null;void render();},150);
    return()=>{++renderGeneration.current;if(pendingRaster.current!==null){clearTimeout(pendingRaster.current);pendingRaster.current=null;}rasterCancel();};
  },[view,limit,revision,rasterSubmit,rasterCancel]);
  useEffect(()=>{
    setPlaying(false);setRows(emptyOrbit);setCount(0);setIndex(-1);
    if(!selected){setOrbitStatus("");return;}
    setOrbitStatus("Computing orbit");
    // Orbit depends only on c and maxIter, not on camera or quality.
    void orbitSubmit(request("orbit",resetView(480,360),limit,selected),response=>{
      if(!response.report.series)throw Error("Runner returned no orbit");
      const data=orbitRows(response.report.series,limit);setRows(data);setCount(data.length);setOrbitStatus("Ready");
    },message=>setOrbitStatus("Error: "+message));
    return orbitCancel;
  },[selected,limit,orbitSubmit,orbitCancel]);
  useEffect(()=>{
    if(!playing)return;const timer=setInterval(()=>setCount(n=>Math.min(n+1,rows.length)),100);
    return()=>clearInterval(timer);
  },[playing,rows.length]);
  useEffect(()=>{if(playing&&count>=rows.length)setPlaying(false);},[count,rows.length,playing]);
  const colored=useMemo(()=>{
    if(!frame)return null;const start=performance.now();const rgba=recolor(frame.values,makeLut(palette,frame.limit));
    return {rgba,ms:performance.now()-start};
  },[frame,palette]);
  // The colored buffer is reused by camera/overlay redraws.
  const buffer=useMemo(()=>{
    if(!frame||!colored)return null;
    const el=document.createElement("canvas");
    el.width=frame.view.width;el.height=frame.view.height;
    el.getContext("2d")?.putImageData(new ImageData(new Uint8ClampedArray(colored.rgba),el.width,el.height),0,0);
    return el;
  },[frame,colored]);
  useEffect(()=>{
    const el=canvas.current;if(!el)return;const ctx=el.getContext("2d");if(!ctx)return;
    const draw=()=>{
      const rect=el.getBoundingClientRect(),w=rect.width,h=rect.height,dpr=el.ownerDocument.defaultView?.devicePixelRatio??1;
      if(w<1||h<1)return;el.width=Math.round(w*dpr);el.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
      ctx.fillStyle="#0b0c0e";ctx.fillRect(0,0,w,h);
      const v=display,f=fit(w,h,v);ctx.imageSmoothingEnabled=false;
      const map=(c:ComplexPoint)=>{const p=toRaster(v,c);return{x:f.x+p.x*f.k,y:f.y+p.y*f.k};};
      ctx.save();ctx.beginPath();ctx.rect(f.x,f.y,v.width*f.k,v.height*f.k);ctx.clip();
      // Reproject old raster into the current viewport during pan/zoom.
      if(frame&&buffer){
        const origin=map(toComplex(frame.view,0,0));
        const scale=frame.view.pixelScale/v.pixelScale*f.k;
        ctx.drawImage(buffer,origin.x,origin.y,frame.view.width*scale,frame.view.height*scale);
      }
      if(overlay&&rows.length){const zero=map({re:0,im:0});ctx.strokeStyle="#a7a9ad";ctx.beginPath();ctx.arc(zero.x,zero.y,2*f.k/v.pixelScale,0,Math.PI*2);ctx.stroke();drawOrbit(ctx,rows,count,map,index);}
      if(selected){const p=map(selected);ctx.strokeStyle="#fff";ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(p.x-6,p.y);ctx.lineTo(p.x+6,p.y);ctx.moveTo(p.x,p.y-6);ctx.lineTo(p.x,p.y+6);ctx.stroke();}
      ctx.restore();
    };draw();const ro=new ResizeObserver(draw);ro.observe(el);return()=>ro.disconnect();
  },[frame,buffer,display,overlay,rows,count,index,selected]);
  const relative=useCallback((clientX:number,clientY:number,v:Viewport)=>{
    const rect=canvas.current?.getBoundingClientRect();if(!rect||rect.width<=0||rect.height<=0)return null;
    const f=fit(rect.width,rect.height,v);const x=(clientX-rect.left-f.x)/f.k,y=(clientY-rect.top-f.y)/f.k;
    return x>=0&&y>=0&&x<=v.width&&y<=v.height?{x,y}:null;
  },[]);
  useEffect(()=>{
    const el=canvas.current;if(!el)return;
    const wheel=(e:WheelEvent)=>{if(drag.current)return;
      const p=relative(e.clientX,e.clientY,view);if(!p)return;
      e.preventDefault();const factor=e.deltaY<0?.8:1.25;setView(v=>zoomAt(v,factor,p.x/view.width*v.width,p.y/view.height*v.height));};
    el.addEventListener("wheel",wheel,{passive:false});return()=>el.removeEventListener("wheel",wheel);
  },[view,relative]);
  function zoom(factor:number){setView(v=>zoomAt(v,factor,v.width/2,v.height/2));}
  function reset(){setView(resetView(qualities[quality][0],qualities[quality][1]));}
  function releaseDrag(){const d=drag.current;drag.current=null;setDragView(null);if(d&&canvas.current?.hasPointerCapture(d.id))canvas.current.releasePointerCapture(d.id);}
  function cancel(){++renderGeneration.current;if(pendingRaster.current!==null){clearTimeout(pendingRaster.current);pendingRaster.current=null;}rasterCancel();orbitCancel();setStatus("Cancelled");setOrbitStatus("Cancelled");setPlaying(false);releaseDrag();}
  function cycle(){update({palette:paletteNames[(paletteNames.indexOf(palette)+1)%paletteNames.length]});}
  function keys(e:KeyboardEvent<HTMLCanvasElement>){if(e.ctrlKey||e.altKey||e.metaKey)return;
    switch(e.key.toLowerCase()){case "+":case "=":zoom(.8);break;case "-":zoom(1.25);break;case "0":reset();break;case "c":cycle();break;case "escape":cancel();break;default:return;}
    e.preventDefault();e.stopPropagation();}
  function down(e:ReactPointerEvent<HTMLCanvasElement>){if(e.button!==0||!relative(e.clientX,e.clientY,view))return;e.currentTarget.focus();drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,view};e.currentTarget.setPointerCapture(e.pointerId);}
  function move(e:ReactPointerEvent<HTMLCanvasElement>){
    const d=drag.current;
    if(d&&d.id===e.pointerId){
      const dx=e.clientX-d.x,dy=e.clientY-d.y;
      if(Math.hypot(dx,dy)>4||dragView){const r=e.currentTarget.getBoundingClientRect(),f=fit(r.width,r.height,d.view);setDragView(pan(d.view,dx/f.k,dy/f.k));}
    }
    const p=relative(e.clientX,e.clientY,display);setCursor(p?toComplex(display,p.x,p.y):null);
  }
  function up(e:ReactPointerEvent<HTMLCanvasElement>){const d=drag.current;if(!d||d.id!==e.pointerId)return;releaseDrag();
    const dx=e.clientX-d.x,dy=e.clientY-d.y;
    if(Math.hypot(dx,dy)>4){const r=e.currentTarget.getBoundingClientRect();const f=fit(r.width,r.height,d.view);setView(pan(d.view,dx/f.k,dy/f.k));}
    else{const p=relative(e.clientX,e.clientY,d.view);if(p)setSelected(toComplex(d.view,p.x,p.y));}}
  return <div className="mb-panel">
    <header className="mb-toolbar"><strong>MANDELBROT EXPLORER</strong>
      <label>Palette <select aria-label="Palette" value={palette} onChange={e=>update({palette:e.target.value as Palette})}>{paletteNames.map(p=><option key={p}>{p}</option>)}</select></label>
      <button onClick={()=>zoom(1.25)}>−</button><button onClick={()=>zoom(.8)}>+</button><button onClick={reset}>Reset View</button>
      <label>Iterations <input aria-label="Maximum iterations" type="number" min={32} max={1024} step={1} key={limit} defaultValue={limit} onBlur={e=>{const n=e.target.valueAsNumber;if(Number.isInteger(n)&&n>=32&&n<=1024)update({maxIter:n});else e.target.value=String(limit);}} onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur();}}/></label>
      <select aria-label="Quality" value={quality} onChange={e=>{const q=e.target.value as Quality;const next=resizeRaster(view,qualities[q][0],qualities[q][1]);if(next.width===qualities[q][0]){update({quality:q});setView(next);}}}>{Object.entries(qualities).map(([q,[w,h]])=><option key={q} value={q}>{q} {w}×{h}</option>)}</select>
      <button onClick={()=>setRevision(n=>n+1)}>Render</button><button onClick={cancel}>Cancel</button><button onClick={()=>setSource(true)}>Source</button><button onClick={()=>setSidebar(s=>!s)}>{sidebar?"Hide orbit":"Show orbit"}</button>
    </header>
    <div className="mb-content"><div className="mb-stage"><canvas ref={canvas} tabIndex={0} aria-label="Mandelbrot complex plane" onKeyDown={keys} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={()=>setCursor(null)} onPointerCancel={releaseDrag} onLostPointerCapture={()=>{drag.current=null;setDragView(null);}}/>
      {!frame&&<div className="mb-overlay">{status}</div>}</div>
      {sidebar&&<aside className="mb-sidebar"><strong>SELECTED POINT</strong><span>{selected?selected.re.toPrecision(10)+" "+(selected.im<0?"−":"+")+" "+Math.abs(selected.im).toPrecision(10)+"i":"Click a point on the plane"}</span>
      <div className="mb-controls"><label><input type="checkbox" checked={overlay} onChange={e=>update({overlay:e.target.checked})}/> Overlay</label><button onClick={()=>setSelected(null)}>Clear</button></div>
      <div role="status">{orbitStatus}</div><OrbitPanel rows={rows} count={count} selected={index} onSelect={n=>{setPlaying(false);setIndex(n);setCount(n+1);}}/>
      <div className="mb-controls"><button disabled={!rows.length} onClick={()=>{setCount(1);setIndex(-1);setPlaying(true);}}>Play</button><button disabled={!playing} onClick={()=>setPlaying(false)}>Pause</button><button disabled={!rows.length||count>=rows.length} onClick={()=>{setPlaying(false);setCount(n=>Math.min(n+1,rows.length));}}>Step</button><span>{count}/{rows.length}</span></div></aside>}
    </div>
    <footer className="mb-footer"><span role="status">{status}</span><span>{view.width}×{view.height} · scale {view.pixelScale.toExponential(3)}</span><span>maxIter {limit}</span><span>{cursor?"c = "+cursor.re.toPrecision(7)+", "+cursor.im.toPrecision(7)+"i":"Cursor —"}</span>{frame&&<span>Frame {frame.view.width}×{frame.view.height} · VM {frame.vm?.toFixed(1)??"—"} ms · runner {frame.wall.toFixed(1)} ms · decode {frame.decode.toFixed(1)} ms · palette {colored?.ms.toFixed(1)} ms</span>}</footer>
    {source&&<SourceViewer onClose={()=>setSource(false)}/>}
  </div>;
}
