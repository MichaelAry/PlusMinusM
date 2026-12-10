import { useCallback,useEffect,useRef,useState,type PointerEvent as ReactPointerEvent,type FormEvent } from "react";
import { native } from "../../api/native";
import { useAdvancedLane } from "./advancedJobs";
import { AdvancedSurface,validGeometry,sampleBudget } from "./advancedSurface";
import { checkedStyle,defaultStyle,presets,modes,modeLabels,moveStop,insertStop,type Style,type ColorMode } from "./advancedColors";
import { pan,zoomAt,toComplex,type Viewport } from "./viewport";
import { monaco } from "../editor/monaco";
import "./advanced.css";

const styleKey="studio5:mandelbrot:advanced-style:v1";
function loadStyle():Style{
  try{return checkedStyle(JSON.parse(localStorage.getItem(styleKey)??"null"));}catch{return defaultStyle;}
}
function fit(w:number,h:number,v:Viewport){const k=Math.min(w/v.width,h/v.height);return{x:(w-v.width*k)/2,y:(h-v.height*k)/2,k};}
function numeric(form:FormData,key:string):number{
  const v=String(form.get(key)??"").trim();return v.length?Number(v):NaN;
}
interface Props{initialView:Viewport;initialLimit:number;initialWorkers:number;onClose:()=>void}
interface Params{limit:number;samples:number;workers:number;trapKind:number;trapRe:number;trapIm:number;trapRadius:number}
function StyleEditor({style,onChange}:{style:Style;onChange:(style:Style)=>void}){
  const update=(patch:Partial<Style>)=>onChange(checkedStyle({...style,...patch}));
  const stops=style.stops;
  const background="linear-gradient(90deg, "+stops.map(s=>s.color+" "+(100*s.at)+"%").join(",")+")";
  function range(label:string,key:"gamma"|"phase"|"cycles"|"distanceGain"|"trapGain"|"lightAzimuth"|"lightElevation"|"reliefStrength",min:number,max:number,step:number){
    return <label className="mba-range">{label}<output>{style[key]}</output><input aria-label={label} type="range" min={min} max={max} step={step} value={style[key]} onChange={e=>update({[key]:Number(e.target.value)})}/></label>;
  }
  return <section className="mba-editor">
    <strong>COLOR MAPPING</strong>
    <label>Method <select aria-label="Coloring method" value={style.mode} onChange={e=>update({mode:e.target.value as ColorMode})}>{modes.map(m=><option key={m} value={m}>{modeLabels[m]}</option>)}</select></label>
    <p className="mba-note">{{
      discrete:"First escape iteration; zero is unresolved.",
      smooth:"Continuous first-escape estimate; palette range is normalized by maxIter.",
      distance:"Exterior distance estimate in output-pixel units; not a certified distance.",
      trap:"Minimum distance from the finite orbit to the selected trap, including interior orbits.",
      period:"Known analytic component or exact machine cycle. Unknown periods remain gray.",
      relief:"Shading from the finite-difference gradient of the exterior log-distance field."
    }[style.mode]}</p>
    <label>Preset <select aria-label="Palette preset" value="" onChange={e=>{if(presets[e.target.value])update({stops:presets[e.target.value].map(p=>({...p}))});}}><option value="" disabled>Choose preset</option>{Object.keys(presets).map(n=><option key={n}>{n}</option>)}</select></label>
    <div className="mba-gradient" style={{background}}/>
    <div className="mba-stops">{stops.map((stop,i)=><div key={i}>
      <input type="color" aria-label={"Stop "+(i+1)+" color"} value={stop.color} onChange={e=>update({stops:stops.map((s,j)=>j===i?{...s,color:e.target.value}:s)})}/>
      <input type="number" aria-label={"Stop "+(i+1)+" position"} min={0} max={1} step={.01} disabled={i===0||i===stops.length-1} value={Math.round(stop.at*1000)/1000} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n))update({stops:moveStop(stops,i,n)});}}/>
      <button disabled={i===0||i===stops.length-1} title="Remove stop" onClick={()=>update({stops:stops.filter((_,j)=>j!==i)})}>−</button>
    </div>)}</div>
    <button disabled={stops.length>=8} onClick={()=>update({stops:insertStop(stops)})}>Add gradient stop</button>
    {range("Gamma","gamma",.2,4,.1)}{range("Phase","phase",0,1,.01)}{range("Cycles","cycles",1,16,1)}
    <label><input type="checkbox" checked={style.reverse} onChange={e=>update({reverse:e.target.checked})}/> Reverse palette</label>
    <div className="mba-colors"><label>Interior <input type="color" value={style.interior} onChange={e=>update({interior:e.target.value})}/></label><label>Unknown <input type="color" value={style.unknown} onChange={e=>update({unknown:e.target.value})}/></label></div>
    {(style.mode==="distance")&&range("Distance gain","distanceGain",.01,100,.01)}
    {style.mode==="trap"&&range("Trap gain","trapGain",.01,100,.01)}
    {style.mode==="relief"&&<>{range("Azimuth","lightAzimuth",0,360,1)}{range("Elevation","lightElevation",5,85,1)}{range("Relief strength","reliefStrength",0,4,.1)}</>}
    <button onClick={()=>onChange(defaultStyle)}>Reset style</button>
    <small>Palette, mapping, lighting and gamma use retained fields. No runner invocation.</small>
  </section>;
}
function AdvancedSource({onClose}:{onClose:()=>void}){
  const host=useRef<HTMLDivElement>(null);const [error,setError]=useState("");
  useEffect(()=>{
    if(!host.current)return;
    const model=monaco.editor.createModel("// Loading advanced PlusMinus source...", "plusminus");
    const editor=monaco.editor.create(host.current,{model,theme:"plusminus-graphite",readOnly:true,automaticLayout:true,minimap:{enabled:false}});
    let live=true;void native.mandelbrotAdvancedSource().then(s=>{if(live)model.setValue(s);}).catch(e=>{if(live)setError(String(e));});
    return()=>{live=false;editor.dispose();model.dispose();};
  },[]);
  return <div className="mb-source" role="dialog" aria-label="Advanced Mandelbrot source"><header>examples/mandelbrot_advanced.pm <button onClick={onClose}>Close</button></header>{error&&<div role="alert">{error}</div>}<div className="mb-source-editor" ref={host}/></div>;
}
function pngData(canvas:HTMLCanvasElement):Promise<string>{
  return new Promise((resolve,reject)=>{
    canvas.toBlob(blob=>{
      if(!blob){reject(Error("PNG encoding failed"));return;}
      const reader=new FileReader();
      reader.onerror=()=>reject(Error("PNG reading failed"));
      reader.onload=()=>{
        const url=String(reader.result),prefix="data:image/png;base64,";
        if(!url.startsWith(prefix)){reject(Error("Unexpected PNG encoding"));return;}
        resolve(url.slice(prefix.length));
      };
      reader.readAsDataURL(blob);
    },"image/png");
  });
}

export function AdvancedRenderingPanel({initialView,initialLimit,initialWorkers,onClose}:Props){
  const [view,setView]=useState(initialView),[dragView,setDragView]=useState<Viewport|null>(null);
  const [params,setParams]=useState<Params>({limit:initialLimit,samples:1,workers:initialWorkers,trapKind:2,trapRe:0,trapIm:0,trapRadius:1});
  const [style,setStyle]=useState(loadStyle);const styleRef=useRef(style);styleRef.current=style;
  const [surface,setSurface]=useState<AdvancedSurface|null>(null);
  const last=useRef<AdvancedSurface|null>(null),current=useRef<AdvancedSurface|null>(null);
  const [status,setStatus]=useState("Queued"),[progress,setProgress]=useState({done:0,total:0});
  const [revision,setRevision]=useState(0),[paint,setPaint]=useState(0);
  const [cursor,setCursor]=useState<string>(""),[source,setSource]=useState(false),[saving,setSaving]=useState(false);
  const [formError,setFormError]=useState("");
  const lane=useAdvancedLane(),submit=lane.submit,cancel=lane.cancel;
  const generation=useRef(0),scheduled=useRef<ReturnType<typeof setTimeout>|null>(null);
  const canvas=useRef<HTMLCanvasElement>(null),drag=useRef<{id:number;x:number;y:number;view:Viewport}|null>(null);
  const display=dragView??view;
  useEffect(()=>{
    const g=++generation.current;
    let raf:number|null=null;
    let pending={done:0,total:0};
    setStatus("Queued");setProgress(pending);setSurface(null);current.current=null;
    const redraw=()=>{if(raf!==null)return;raf=requestAnimationFrame(()=>{
      raf=null;if(g!==generation.current)return;setProgress(pending);setPaint(n=>n+1);
    });};
    const run=async()=>{
      try{
        const s=new AdvancedSurface(view,params.samples,params.limit,styleRef.current);
        current.current=s;setSurface(s);setStatus("Computing scientific fields");
        await submit({width:view.width,height:view.height,center_re:view.centerRe,center_im:view.centerIm,
          pixel_scale:view.pixelScale,max_iter:params.limit,samples:params.samples,workers:params.workers,
          trap_kind:params.trapKind,trap_re:params.trapRe,trap_im:params.trapIm,trap_radius:params.trapRadius},chunk=>{
          if(g!==generation.current)return;s.add(chunk);pending={done:chunk.done,total:chunk.total};redraw();
        },stats=>{
          if(g!==generation.current)return;s.finish(stats);last.current=s;
          if(raf!==null){cancelAnimationFrame(raf);raf=null;}
          setProgress({done:stats.tiles,total:stats.tiles});setStatus("Ready");setPaint(n=>n+1);
        },e=>{if(g===generation.current)setStatus("Error: "+e);});
      }catch(e){if(g===generation.current)setStatus("Error: "+String(e));}
    };
    scheduled.current=setTimeout(()=>{scheduled.current=null;void run();},120);
    return()=>{
      generation.current++;if(scheduled.current!==null){clearTimeout(scheduled.current);scheduled.current=null;}
      if(raf!==null)cancelAnimationFrame(raf);cancel();
    };
  },[view,params,revision,submit,cancel]);
  useEffect(()=>{
    try{localStorage.setItem(styleKey,JSON.stringify(style));}catch{/* optional persistence */}
    current.current?.recolor(style);
    if(last.current!==current.current)last.current?.recolor(style);
    setPaint(n=>n+1);
  },[style]);
  const draw=useCallback(()=>{
    const el=canvas.current;if(!el)return;const ctx=el.getContext("2d");if(!ctx)return;
    const b=el.getBoundingClientRect(),dpr=el.ownerDocument.defaultView?.devicePixelRatio??1;
    if(b.width<1||b.height<1)return;
    const w=Math.round(b.width*dpr),h=Math.round(b.height*dpr);
    if(el.width!==w)el.width=w;if(el.height!==h)el.height=h;
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle="#0b0c0e";ctx.fillRect(0,0,b.width,b.height);
    const f=fit(b.width,b.height,display);ctx.save();ctx.beginPath();
    ctx.rect(f.x,f.y,display.width*f.k,display.height*f.k);ctx.clip();ctx.imageSmoothingEnabled=false;
    const paintSurface=(s:AdvancedSurface|null)=>{
      if(!s)return;
      const origin=toComplex(s.view,0,0),x=f.x+((origin.re-display.centerRe)/display.pixelScale+display.width/2)*f.k,
        y=f.y+((display.centerIm-origin.im)/display.pixelScale+display.height/2)*f.k,
        k=f.k*s.view.pixelScale/display.pixelScale;
      ctx.drawImage(s.canvas,x,y,s.view.width*k,s.view.height*k);
    };
    if(last.current!==surface)paintSurface(last.current);paintSurface(surface);ctx.restore();
  },[display,surface]);
  const drawRef=useRef(draw);drawRef.current=draw;
  useEffect(()=>draw(),[draw,paint]);
  useEffect(()=>{const el=canvas.current;if(!el)return;const ro=new ResizeObserver(()=>drawRef.current());ro.observe(el);return()=>ro.disconnect();},[]);
  const relative=useCallback((x:number,y:number,v:Viewport)=>{
    const b=canvas.current?.getBoundingClientRect();if(!b||b.width<=0||b.height<=0)return null;
    const f=fit(b.width,b.height,v),px=(x-b.left-f.x)/f.k,py=(y-b.top-f.y)/f.k;
    return px>=0&&px<=v.width&&py>=0&&py<=v.height?{x:px,y:py}:null;
  },[]);
  useEffect(()=>{
    const el=canvas.current;if(!el)return;
    const wheel=(e:WheelEvent)=>{if(drag.current)return;const p=relative(e.clientX,e.clientY,view);if(!p)return;
      e.preventDefault();setView(v=>{const next=zoomAt(v,e.deltaY<0?.8:1.25,p.x,p.y);return validGeometry(next,params.samples)?next:v;});};
    el.addEventListener("wheel",wheel,{passive:false});return()=>el.removeEventListener("wheel",wheel);
  },[relative,view,params.samples]);
  function zoom(factor:number){setView(v=>{const next=zoomAt(v,factor,v.width/2,v.height/2);return validGeometry(next,params.samples)?next:v;});}
  function down(e:ReactPointerEvent<HTMLCanvasElement>){
    if(e.button!==0||!relative(e.clientX,e.clientY,view))return;
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,view};e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e:ReactPointerEvent<HTMLCanvasElement>){
    const d=drag.current;
    if(d&&d.id===e.pointerId){
      const b=e.currentTarget.getBoundingClientRect(),f=fit(b.width,b.height,d.view);
      setDragView(pan(d.view,(e.clientX-d.x)/f.k,(e.clientY-d.y)/f.k));
    }
    const p=relative(e.clientX,e.clientY,display);
    if(p){const c=toComplex(display,p.x,p.y);setCursor(c.re.toPrecision(10)+" , "+c.im.toPrecision(10)+"i");}else setCursor("");
  }
  function release(){drag.current=null;setDragView(null);}
  function up(e:ReactPointerEvent<HTMLCanvasElement>){
    const d=drag.current;if(!d||d.id!==e.pointerId)return;release();
    if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
    if(Math.hypot(e.clientX-d.x,e.clientY-d.y)>3){
      const b=e.currentTarget.getBoundingClientRect(),f=fit(b.width,b.height,d.view);
      setView(pan(d.view,(e.clientX-d.x)/f.k,(e.clientY-d.y)/f.k));
    }
  }
  function abort(){
    generation.current++;if(scheduled.current!==null){clearTimeout(scheduled.current);scheduled.current=null;}
    cancel();setStatus("Cancelled");release();
  }
  function apply(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const f=new FormData(e.currentTarget);
    const w=numeric(f,"width"),h=numeric(f,"height"),span=numeric(f,"span");
    const v:Viewport={width:w,height:h,centerRe:numeric(f,"re"),centerIm:numeric(f,"im"),pixelScale:span/w};
    const next:Params={limit:numeric(f,"limit"),samples:numeric(f,"samples"),workers:numeric(f,"workers"),trapKind:numeric(f,"trapKind"),trapRe:numeric(f,"trapRe"),trapIm:numeric(f,"trapIm"),trapRadius:numeric(f,"radius")};
    const coordinate=(n:number)=>Number.isFinite(n)&&Math.abs(n)<=1e6&&(n===0||Math.abs(n)>=1e-290);
    if(!validGeometry(v,next.samples)||![v.centerRe,v.centerIm,next.trapRe,next.trapIm].every(coordinate)||
      !Number.isInteger(next.limit)||next.limit<32||next.limit>1024||!Number.isInteger(next.workers)||next.workers<1||next.workers>8||
      ![1,2,3].includes(next.trapKind)||!Number.isFinite(next.trapRadius)||next.trapRadius<.000001||next.trapRadius>1e6){
      setFormError("Invalid parameters, sample budget or float64 precision. Reduce resolution or AA.");return;
    }
    setFormError("");setView(v);setParams(next);
  }
  function resolution(w:number,h:number){
    const v={...view,width:w,height:h,pixelScale:view.width*view.pixelScale/w};
    const s=[params.samples,3,2,1].filter(n=>n<=params.samples).find(n=>validGeometry(v,n));
    if(s===undefined){setFormError("Resolution exceeds precision or sample budget");return;}
    setFormError("");setView(v);setParams(p=>({...p,samples:s}));
  }
  async function save(){
    const s=current.current;
    if(!s?.stats||s.view!==view||saving||status!=="Ready")return;
    setSaving(true);
    try{
      const data=await pngData(s.canvas);
      const path=await native.saveMandelbrotPng(data);
      if(path)setStatus("Ready"); // rendering state remains valid
      setFormError(path?"Saved "+path:"");
    }catch(e){setFormError(String(e));}
    finally{setSaving(false);}
  }
  const ready=!!surface?.stats&&surface.view===view&&status==="Ready";
  return <div className="mba-panel">
    <header className="mba-toolbar">
      <button onClick={onClose}>← Performance Explorer</button><strong>ADVANCED MANDELBROT RENDERING</strong>
      <button onClick={()=>zoom(1.25)}>−</button><button onClick={()=>zoom(.8)}>+</button>
      <button onClick={()=>{setView(initialView);setParams(p=>({...p,samples:1}));}}>Reset view</button>
      <button onClick={()=>setRevision(n=>n+1)}>Render</button><button onClick={abort}>Cancel</button>
      <button onClick={()=>setSource(true)}>Source</button>
      <button disabled={!ready||saving} onClick={()=>void save()}>{saving?"Saving…":"Export PNG"}</button>
    </header>
    <div className="mba-main">
      <div className="mba-stage">
        <canvas aria-label="Advanced Mandelbrot canvas" ref={canvas} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={release} onLostPointerCapture={release} onPointerLeave={()=>setCursor("")}/>
        {(!surface||!surface.pixels)&&!last.current&&<div className="mb-overlay">{status}</div>}
      </div>
      <aside className="mba-sidebar">
        <section>
          <strong>COMPUTATION</strong>
          <div className="mba-presets"><button onClick={()=>resolution(initialView.width,initialView.height)}>Original</button><button onClick={()=>resolution(1280,720)}>720p</button><button onClick={()=>resolution(1920,1080)}>1080p</button></div>
          <form key={JSON.stringify([view,params])} onSubmit={apply} className="mba-form">
            <label>Width<input name="width" type="number" min={1} max={4096} defaultValue={view.width}/></label>
            <label>Height<input name="height" type="number" min={1} max={4096} defaultValue={view.height}/></label>
            <label>Center Re<input name="re" defaultValue={view.centerRe}/></label>
            <label>Center Im<input name="im" defaultValue={view.centerIm}/></label>
            <label>Visible width<input name="span" defaultValue={view.width*view.pixelScale}/></label>
            <label>Max iterations<input name="limit" type="number" min={32} max={1024} defaultValue={params.limit}/></label>
            <label>AA samples<select name="samples" defaultValue={params.samples}>{[1,2,3,4].map(s=><option key={s} value={s}>{s*s} ({s}×{s})</option>)}</select></label>
            <label>Workers<input name="workers" type="number" min={1} max={8} defaultValue={params.workers}/></label>
            <label>Trap<select name="trapKind" defaultValue={params.trapKind}><option value={1}>Point</option><option value={2}>Circle</option><option value={3}>Cross</option></select></label>
            <label>Trap radius<input name="radius" defaultValue={params.trapRadius}/></label>
            <label>Trap Re<input name="trapRe" defaultValue={params.trapRe}/></label>
            <label>Trap Im<input name="trapIm" defaultValue={params.trapIm}/></label>
            <button type="submit">Apply and render</button>
          </form>
          <small>{(view.width*view.height*params.samples**2).toLocaleString()} / {sampleBudget.toLocaleString()} samples · PNG export uses full output resolution.</small>
          {formError&&<p role="status" className="mba-message">{formError}</p>}
        </section>
        <StyleEditor style={style} onChange={setStyle}/>
      </aside>
    </div>
    <footer className="mb-footer"><span role="status">{status}</span>
      <span>{view.width}×{view.height} · AA {params.samples**2}× · maxIter {params.limit}</span>
      <span>Tiles {progress.done}/{progress.total||"—"}</span><span>{cursor||"Cursor —"}</span>
      {surface?.stats&&<span>Wall {surface.stats.wall_ms.toFixed(1)} ms · VM sum {surface.stats.vm_ms_sum.toFixed(1)} ms</span>}
    </footer>
    {source&&<AdvancedSource onClose={()=>setSource(false)}/>}
  </div>;
}
