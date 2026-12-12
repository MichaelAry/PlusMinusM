import {useEffect,useRef,useState,type CSSProperties,type FormEvent,type PointerEvent as ReactPointerEvent} from "react";
import {native} from "../../api/native";
import type {DeepRequest} from "../../api/deepZoom";
import {checkedRequest,choosePrecision,pixelCoordinate,panRequest,zoomRequest,centerZoomRequest,adaptiveRequest,type PrecisionChoice} from "./deepDecimal";
import {DeepSurface,layers,labels,legends,type DeepLayer} from "./deepData";
import {useDeepJobs} from "./deepJobs";
import {paletteNames,type Palette} from "./palettes";
import {monaco} from "../editor/monaco";
import type {ComplexPoint,Viewport} from "./viewport";
import "./deepZoom.css";

type Draft=Omit<DeepRequest,"precision"|"width"|"height"|"limit"|"workers">&{precision:PrecisionChoice;width:string;height:string;limit:string;workers:string};
function toDraft(r:DeepRequest,choice:PrecisionChoice):Draft{
  return {...r,precision:choice,width:String(r.width),height:String(r.height),limit:String(r.limit),workers:String(r.workers)};
}
function fromDraft(d:Draft):DeepRequest{
  return checkedRequest(adaptiveRequest({...d,precision:choosePrecision(d.center_re,d.center_im,d.scale,d.precision),
    width:Number(d.width),height:Number(d.height),limit:Number(d.limit),workers:Number(d.workers)},d.precision));
}
function Source({onClose}:{onClose:()=>void}){
  const host=useRef<HTMLDivElement>(null),[error,setError]=useState("");
  useEffect(()=>{
    if(!host.current)return;
    const model=monaco.editor.createModel("// Loading canonical PlusMinus source…","plusminus");
    const editor=monaco.editor.create(host.current,{model,theme:"plusminus-graphite",readOnly:true,automaticLayout:true,minimap:{enabled:false}});
    let live=true;void native.deepZoomSource().then(s=>{if(live)model.setValue(s);}).catch(e=>{if(live)setError(String(e));});
    return()=>{live=false;editor.dispose();model.dispose();};
  },[]);
  return <div className="mb-source" role="dialog" aria-label="Deep zoom source"><header>examples/mandelbrot_deep_zoom.pm <button onClick={onClose}>Close</button></header>{error&&<p role="alert">{error}</p>}<div className="mb-source-editor" ref={host}/></div>;
}
function pngData(canvas:HTMLCanvasElement):Promise<string>{
  return new Promise((resolve,reject)=>{
    canvas.toBlob(blob=>{
      if(!blob){reject(Error("PNG encoding failed"));return;}
      const reader=new FileReader();reader.onerror=()=>reject(Error("PNG read failed"));
      reader.onload=()=>{const s=String(reader.result),prefix="data:image/png;base64,";
        if(s.startsWith(prefix))resolve(s.slice(prefix.length));else reject(Error("Unexpected PNG encoding"));};
      reader.readAsDataURL(blob);
    },"image/png");
  });
}
export function DeepZoomPanel({selected,initialView,initialWorkers,onClose}:{selected:ComplexPoint|null;initialView?:Viewport|null;initialWorkers:number;onClose:()=>void}){
  const [draft,setDraft]=useState<Draft>(()=>({
    center_re:initialView?String(initialView.centerRe):selected?String(selected.re):"-0.743643887037151",center_im:initialView?String(initialView.centerIm):selected?String(selected.im):"0.131825904205330",
    scale:initialView?String(initialView.pixelScale*initialView.width/40):"1e-7",precision:"extended",width:"40",height:"30",limit:"256",workers:String(Math.max(1,initialWorkers,navigator.hardwareConcurrency||1)),
    direct:false,series:true,bla:true,verify:false,local_reference:false
  }));
  const [surface,setSurface]=useState<DeepSurface|null>(null),surfaceRef=useRef<DeepSurface|null>(null);
  const [palette,setPalette]=useState<Palette>("Graphite Amber"),[layer,setLayer]=useState<DeepLayer>("escape");
  const style=useRef({palette,layer});style.current={palette,layer};
  const [revision,setRevision]=useState(0),[error,setError]=useState(""),[source,setSource]=useState(false),[saving,setSaving]=useState(false),[saved,setSaved]=useState("");
  const [point,setPoint]=useState<{re:string;im:string}|null>(null);
  const job=useDeepJobs(),canvas=useRef<HTMLCanvasElement>(null),drag=useRef<{id:number;x:number;y:number}|null>(null);
  const pendingPaint=useRef<number|null>(null);
  const [continuous,setContinuous]=useState(false),continuousRef=useRef(false),nextFrame=useRef<ReturnType<typeof setTimeout>|null>(null);
  const previewRef=useRef<HTMLCanvasElement|null>(null);
  function stopContinuous(){continuousRef.current=false;setContinuous(false);if(nextFrame.current!==null){clearTimeout(nextFrame.current);nextFrame.current=null;}}
  useEffect(()=>()=>{continuousRef.current=false;if(nextFrame.current!==null)clearTimeout(nextFrame.current);},[]);
  useEffect(()=>{if(job.status.startsWith("Error:")||job.status==="Cancelled")stopContinuous();},[job.status]);
  function paintSoon(){
    if(pendingPaint.current!==null)return;
    pendingPaint.current=requestAnimationFrame(()=>{pendingPaint.current=null;setRevision(n=>n+1);});
  }
  useEffect(()=>()=>{if(pendingPaint.current!==null)cancelAnimationFrame(pendingPaint.current);},[]);
  useEffect(()=>{
    surfaceRef.current?.recolor(palette,layer);
    setRevision(n=>n+1);
  },[palette,layer]);
  useEffect(()=>{
    const s=surface,ctx=canvas.current?.getContext("2d");if(!s||!ctx)return;
    ctx.clearRect(0,0,s.request.width,s.request.height);
    const previous=previewRef.current;
    if(previous&&!s.result)ctx.drawImage(previous,previous.width/4,previous.height/4,previous.width/2,previous.height/2,0,0,s.request.width,s.request.height);
    ctx.drawImage(s.canvas,0,0);
  },[surface,revision]);
  function update(p:Partial<Draft>){stopContinuous();setDraft(d=>({...d,...p}));}
  function render(r:DeepRequest,choice:PrecisionChoice,automatic=false){
    try{
      checkedRequest(r);
      setError("");setSaved("");setPoint(null);setDraft(toDraft(r,choice));
      previewRef.current=automatic&&surfaceRef.current?.result?surfaceRef.current.canvas:null;
      const s=new DeepSurface(r,style.current.palette,style.current.layer);
      surfaceRef.current=s;setSurface(s);
      void job.run(r,p=>{if(surfaceRef.current===s){s.add(p.part);paintSoon();}},
        result=>{if(surfaceRef.current===s){s.finish(result);previewRef.current=null;setRevision(n=>n+1);
          if(continuousRef.current)nextFrame.current=setTimeout(()=>{
            nextFrame.current=null;if(!continuousRef.current||surfaceRef.current!==s)return;
            try{render(centerZoomRequest(s.request,choice),choice,true);}catch(e){stopContinuous();setError(String(e));}
          },120);
        }});
    }catch(e){stopContinuous();setError(String(e));}
  }
  // The precision-limit handoff starts one render, not an unsolicited auto zoom.
  useEffect(()=>{
    if(!initialView)return;
    const id=setTimeout(()=>{try{render(fromDraft(draft),"extended");}catch(e){setError(String(e));}},0);
    return()=>clearTimeout(id);
  },[]);
  function toggleContinuous(){
    if(continuousRef.current){stopContinuous();return;}
    try{
      const r=fromDraft({...draft,precision:"extended"});
      continuousRef.current=true;setContinuous(true);render(r,"extended");
    }catch(e){stopContinuous();setError(String(e));}
  }
  function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();stopContinuous();try{render(fromDraft(draft),draft.precision);}catch(e){setError(String(e));}}
  function navigate(x:number,y:number,inward:boolean){
    stopContinuous();const s=surfaceRef.current;if(!s)return;
    try{render(zoomRequest(s.request,x,y,inward,draft.precision),draft.precision);}catch(e){setError(String(e));}
  }
  function pixel(x:number,y:number){
    const b=canvas.current?.getBoundingClientRect(),s=surfaceRef.current;
    if(!b||!s||!b.width||!b.height)return null;
    const px=Math.floor((x-b.left)/b.width*s.request.width),py=Math.floor((y-b.top)/b.height*s.request.height);
    return px>=0&&py>=0&&px<s.request.width&&py<s.request.height?{x:px,y:py}:null;
  }
  const wheelRef=useRef(navigate);wheelRef.current=navigate;
  useEffect(()=>{
    const el=canvas.current;if(!el)return;
    const wheel=(e:WheelEvent)=>{const p=pixel(e.clientX,e.clientY);if(!p||drag.current)return;e.preventDefault();wheelRef.current(p.x,p.y,e.deltaY<0);};
    el.addEventListener("wheel",wheel,{passive:false});return()=>el.removeEventListener("wheel",wheel);
  },[surface]);
  function down(e:ReactPointerEvent<HTMLCanvasElement>){
    if(e.button!==0||!pixel(e.clientX,e.clientY))return;
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e:ReactPointerEvent<HTMLCanvasElement>){
    const p=pixel(e.clientX,e.clientY),s=surfaceRef.current;
    if(p&&s)setPoint(pixelCoordinate(s.request,p.x,p.y));
  }
  function up(e:ReactPointerEvent<HTMLCanvasElement>){
    const d=drag.current,s=surfaceRef.current;drag.current=null;
    if(!d||!s||d.id!==e.pointerId)return;
    if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
    const b=e.currentTarget.getBoundingClientRect();if(!b.width||!b.height)return;
    const dx=Math.round((e.clientX-d.x)/b.width*s.request.width),dy=Math.round((e.clientY-d.y)/b.height*s.request.height);
    if(Math.hypot(e.clientX-d.x,e.clientY-d.y)>4&&(dx||dy)){
      stopContinuous();try{render(panRequest(s.request,dx,dy,draft.precision),draft.precision);}catch(e){setError(String(e));}
    }else{
      const p=pixel(e.clientX,e.clientY);if(p)setPoint(pixelCoordinate(s.request,p.x,p.y));
    }
  }
  async function save(){
    const s=surfaceRef.current;if(!s?.result||job.busy||saving)return;
    setSaving(true);setError("");setSaved("");
    try{const path=await native.saveMandelbrotPng(await pngData(s.canvas));if(path)setSaved(path);}
    catch(e){setError(String(e));}finally{setSaving(false);}
  }
  const ready=!!surface?.result&&!job.busy;
  const r=surface?.request,c=surface?.totals,stats=surface?.result;
  const integer=(name:string,key:"width"|"height"|"limit"|"workers",min:number,max?:number)=><label>{name}<input type="number" step={1} min={min} max={max} value={draft[key]} onChange={e=>update({[key]:e.target.value})}/></label>;
  return <div className="dg-panel">
    <header className="dg-toolbar"><button onClick={onClose}>← Mandelbrot Explorer</button><strong>DEEP ZOOM ENGINE</strong>
      <button disabled={!r} onClick={()=>r&&navigate(Math.floor(r.width/2),Math.floor(r.height/2),false)}>−</button>
      <button disabled={!r} onClick={()=>r&&navigate(Math.floor(r.width/2),Math.floor(r.height/2),true)}>+</button>
      <button aria-pressed={continuous} onClick={toggleContinuous}>{continuous?"Pause auto zoom":"Continuous zoom"}</button>
      <button onClick={()=>setSource(true)}>PM Source</button><button disabled={!ready||saving} onClick={()=>void save()}>{saving?"Saving…":"Export PNG"}</button>
    </header>
    <div className="dg-body"><aside className="dg-sidebar">
      <form onSubmit={submit}>
        <strong>EXACT DECIMAL VIEWPORT</strong>
        <label>Center Re<textarea rows={2} value={draft.center_re} onChange={e=>update({center_re:e.target.value})}/></label>
        <label>Center Im<textarea rows={2} value={draft.center_im} onChange={e=>update({center_im:e.target.value})}/></label>
        <label>Pixel scale<input value={draft.scale} onChange={e=>update({scale:e.target.value})}/></label>
        <label>Decimal places<select value={draft.precision} onChange={e=>update({precision:e.target.value as PrecisionChoice})}><option value="extended">Adaptive (resource-driven)</option><option value="auto">Legacy auto (32–128)</option>{[32,64,96,128].map(p=><option key={p}>{p}</option>)}</select></label>
        <small>Input coordinates are exact decimal strings. Import from the ordinary Explorer has only its original float64 precision.</small>
        <div className="dg-presets">{[[16,12],[40,30],[80,60],[160,120]].map(([w,h])=><button type="button" key={w} onClick={()=>update({width:String(w),height:String(h)})}>{w}×{h}</button>)}</div>
        <div className="dg-grid">{integer("Width","width",1,160)}{integer("Height","height",1,120)}{integer("Iterations","limit",16,draft.precision==="extended"?undefined:1024)}{integer("Workers","workers",1)}</div>
        <strong>COMPUTATION METHOD</strong>
        <label className="dg-check"><input type="checkbox" checked={draft.direct} onChange={e=>update({direct:e.target.checked,verify:e.target.checked?false:draft.verify})}/>Direct high-precision reference</label>
        <label className="dg-check"><input type="checkbox" disabled={draft.direct} checked={draft.series} onChange={e=>update({series:e.target.checked})}/>Quadratic series prefix</label>
        <label className="dg-check"><input type="checkbox" disabled={draft.direct} checked={draft.bla} onChange={e=>update({bla:e.target.checked})}/>Two-step BLA</label>
        <label className="dg-check"><input type="checkbox" disabled={draft.direct} checked={draft.local_reference} onChange={e=>update({local_reference:e.target.checked})}/>Tile-local reference (rebase)</label>
        <label className="dg-check"><input type="checkbox" disabled={draft.direct} checked={draft.verify} onChange={e=>update({verify:e.target.checked})}/>Compare every pixel with direct mode</label>
        <small>Legacy direct and verification are limited to 1200 pixels. Adaptive zoom grows precision and iteration count; deep frames have no fixed timeout. Extended precision forces direct computation; use small images. Workers are clamped to available CPU capacity. Red points are uncertain, not classified as interior. Local references cost extra high-precision work.</small>
        <div className="dg-presets"><button type="button" onClick={()=>update({center_re:"-2",center_im:"0",scale:"1e-30",precision:"auto",width:"16",height:"12",limit:"32",verify:true,direct:false,local_reference:false})}>Boundary test 10⁻³⁰</button><button type="button" onClick={()=>update({center_re:"-2",center_im:"0",scale:"1e-100",precision:"auto",width:"16",height:"12",limit:"16",verify:false,direct:false,local_reference:false})}>Precision test 10⁻¹⁰⁰</button></div>
        <div className="dg-presets"><button type="submit">{job.busy?"Restart":"Render"}</button><button type="button" disabled={!job.busy&&!continuous} onClick={()=>{stopContinuous();job.cancel();}}>Cancel</button></div>
      </form>
      {error&&<p className="dg-error" role="alert">{error}</p>}{saved&&<p role="status">Saved {saved}</p>}
      <hr/><strong>DIAGNOSTIC VIEW</strong>
      <label>Layer<select value={layer} onChange={e=>setLayer(e.target.value as DeepLayer)}>{layers.map(l=><option value={l} key={l}>{labels[l]}</option>)}</select></label>
      <label>Palette<select value={palette} onChange={e=>setPalette(e.target.value as Palette)}>{paletteNames.map(p=><option key={p}>{p}</option>)}</select></label>
      <small>{legends[layer]}.</small>
      {point&&<section className="dg-coordinates"><strong>EXACT SAMPLE COORDINATE</strong><label>Re<textarea readOnly rows={2} value={point.re}/></label><label>Im<textarea readOnly rows={2} value={point.im}/></label><button onClick={()=>update({center_re:point.re,center_im:point.im})}>Use sample as center</button></section>}
    </aside>
    <main className="dg-main">
      <div className="dg-stage">{surface?<canvas ref={canvas} width={r!.width} height={r!.height} style={{aspectRatio:r!.width+"/"+r!.height,"--dg-ratio":r!.width/r!.height} as CSSProperties}
        aria-label="Deep zoom Mandelbrot raster" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={()=>{drag.current=null;}} onLostPointerCapture={()=>{drag.current=null;}}/>:
        <div className="dg-placeholder">Set exact coordinates and render, or start Continuous zoom. Wheel zoom is sample-anchored; drag pans by whole pixels.</div>}</div>
      {c&&r&&<section className="dg-metrics">
        {[
          ["Decimal precision",r.precision],["Computed pixels",surface?.pixels??0],["Perturbation",c.fast],["Direct fallback",c.fallback],
          ["Direct",c.direct],["Uncertain",c.uncertain],["Explicit steps*",c.steps],["Series skips",c.series],["BLA advances",c.bla],
          ["Verified",c.verified],["Mismatches",c.mismatches],["Indeterminate",c.indeterminate],["Shared reference rows",stats?.reference_rows??"—"],
          ["Wall time",stats?stats.wall_ms.toFixed(1)+" ms":"—"],["VM time sum",stats?stats.vm_ms_sum.toFixed(1)+" ms":"—"]
        ].map(([label,value])=><div key={label}><small>{label}</small><b>{typeof value==="number"?value.toLocaleString():value}</b></div>)}
        <small className="dg-footnote">*Explicit steps include perturbation and fallback/direct recurrence, not reference or verification work. Series/BLA counts are not measured runtime savings. Error bounds are conservative estimates, not certified intervals.</small>
      </section>}
    </main></div>
    <footer className="mb-footer"><span role="status">{continuous?"Auto zoom · ":""}{job.status}</span><span>{job.progress.done}/{job.progress.total||"—"} tiles</span>{r&&<span>{r.width}×{r.height} · {r.precision} decimals · maxIter {r.limit}</span>}</footer>
    {source&&<Source onClose={()=>setSource(false)}/>}
  </div>;
}
