import {useEffect,useRef,useState,type FormEvent} from "react";
import {native} from "../../api/native";
import type {Complex,Experiment,ResearchResult,CsvKind} from "../../api/dynamics";
import {useResearchJobs} from "./researchJobs";
import {orbitRows,juliaPlanes,bifurcationRows,newtonRow,finiteLabel,orbitHeaders,statuses,stabilities} from "./researchData";
import {OrbitPlot,OrbitLine,ReturnPlot,JuliaImage,BifurcationPlot,OrbitTable} from "./ResearchPlots";
import {paletteNames,type Palette} from "./palettes";
import {monaco} from "../editor/monaco";
import "./research.css";
type Kind=Experiment["kind"];
type Pair=[string,string];
type Output=
  | {kind:"orbit";e:Extract<Experiment,{kind:"orbit"}>;rows:number[][];meta:ResearchResult}
  | {kind:"julia";e:Extract<Experiment,{kind:"julia"}>;planes:Uint16Array[];meta:ResearchResult}
  | {kind:"bifurcation";e:Extract<Experiment,{kind:"bifurcation"}>;rows:number[][];meta:ResearchResult}
  | {kind:"cycle"|"center";e:Extract<Experiment,{kind:"cycle"|"center"}>;row:number[];meta:ResearchResult};
const tabs:Record<Kind,string>={orbit:"Orbit inspector",julia:"Julia comparison",bifurcation:"Bifurcation",cycle:"Cycle solver",center:"Component centers"};
const pair=(z:Complex):Pair=>[String(z.re),String(z.im)];
const read=(s:string)=>s.trim()?Number(s):NaN;
const complex=(p:Pair):Complex=>({re:read(p[0]),im:read(p[1])});
const coord=(z:Complex)=>[z.re,z.im].every(v=>Number.isFinite(v)&&Math.abs(v)<=4&&(v===0||Math.abs(v)>=1e-290));
function PairField({label,value,onChange}:{label:string;value:Pair;onChange:(p:Pair)=>void}){
  return <fieldset className="cdr-pair"><legend>{label}</legend>
    <label>Re <input aria-label={label+" real"} value={value[0]} onChange={e=>onChange([e.target.value,value[1]])}/></label>
    <label>Im <input aria-label={label+" imaginary"} value={value[1]} onChange={e=>onChange([value[0],e.target.value])}/></label>
  </fieldset>;
}
function Source({onClose}:{onClose:()=>void}){
  const ref=useRef<HTMLDivElement>(null),[error,setError]=useState("");
  useEffect(()=>{
    if(!ref.current)return;
    const model=monaco.editor.createModel("// Loading canonical research source...", "plusminus");
    const editor=monaco.editor.create(ref.current,{model,theme:"plusminus-graphite",readOnly:true,automaticLayout:true,minimap:{enabled:false}});
    let live=true;void native.complexDynamicsSource().then(s=>{if(live)model.setValue(s);}).catch(e=>{if(live)setError(String(e));});
    return()=>{live=false;editor.dispose();model.dispose();};
  },[]);
  return <div className="mb-source"><header>examples/complex_dynamics_research.pm <button onClick={onClose}>Close</button></header>{error&&<p role="alert">{error}</p>}<div className="mb-source-editor" ref={ref}/></div>;
}
export function ResearchLab({initialC,initialWorkers,onClose,onLocate}:{initialC:Complex;initialWorkers:number;onClose:()=>void;onLocate:(c:Complex)=>void}){
  const [kind,setKind]=useState<Kind>("orbit"),[c,setC]=useState<Pair>(pair(initialC)),[z0,setZ0]=useState<Pair>(["0","0"]);
  const [seed,setSeed]=useState<Pair>(pair(initialC)),[comparison,setComparison]=useState<Pair>(pair({re:initialC.re+.001,im:initialC.im}));
  const [compare,setCompare]=useState(true),[center,setCenter]=useState<Pair>(["0","0"]);
  const [limit,setLimit]=useState("128"),[period,setPeriod]=useState("2"),[steps,setSteps]=useState("32");
  const [resolution,setResolution]=useState("240"),[span,setSpan]=useState("3.5"),[workers,setWorkers]=useState(String(initialWorkers));
  const [min,setMin]=useState("-2"),[max,setMax]=useState("0.25"),[columns,setColumns]=useState("256"),[burn,setBurn]=useState("512"),[keep,setKeep]=useState("64");
  const [palette,setPalette]=useState<Palette>("Graphite Amber"),[out,setOut]=useState<Output|null>(null);
  const [index,setIndex]=useState(0),[field,setField]=useState(3),[playing,setPlaying]=useState(false),[source,setSource]=useState(false);
  const [error,setError]=useState(""),[saving,setSaving]=useState(false),[saved,setSaved]=useState("");
  const job=useResearchJobs(),tableRef=useRef<HTMLDivElement>(null);
  const rowCount=out?.kind==="orbit"?out.rows.length:0;
  useEffect(()=>{
    if(!playing||!rowCount)return;
    const timer=setInterval(()=>setIndex(i=>Math.min(i+1,rowCount-1)),100);
    return()=>clearInterval(timer);
  },[playing,rowCount]);
  useEffect(()=>{if(playing&&index>=rowCount-1)setPlaying(false);},[playing,index,rowCount]);
  function changeKind(k:Kind){job.cancel();setKind(k);setOut(null);setError("");setSaved("");setPlaying(false);}
  function chooseC(value:Complex){setC(pair(value));setZ0(["0","0"]);changeKind("orbit");}
  function chooseJulia(c0:Complex,z:Complex){setC(pair(c0));setZ0(pair(z));changeKind("orbit");}
  function submit(ev:FormEvent<HTMLFormElement>){
    ev.preventDefault();setError("");setSaved("");
    const cp=complex(c),z=complex(z0),sd=complex(seed),p=read(period),l=read(limit),w=read(workers);
    const integer=(n:number,a:number,b:number)=>Number.isInteger(n)&&n>=a&&n<=b;
    let e:Experiment;
    if(kind==="orbit"){
      if(!coord(cp)||!coord(z)||!integer(l,1,512)||!integer(p,1,64)){setError("Invalid orbit parameters");return;}
      e={kind,c:cp,z0:z,limit:l,period:p};
    }else if(kind==="julia"){
      const width=read(resolution),height=width*3/4,scale=read(span)/width,ctr=complex(center),second=compare?complex(comparison):null;
      if(!coord(cp)||(second&&!coord(second))||!coord(ctr)||!integer(l,16,512)||!integer(w,1,8)||
        !integer(width,1,480)||!integer(height,1,360)||!Number.isFinite(scale)||scale>1||scale<8*Number.EPSILON*Math.max(1,Math.abs(ctr.re),Math.abs(ctr.im))){
        setError("Invalid Julia viewport, precision or parameter");return;
      }
      e={kind,c:cp,compare:second,center:ctr,scale,width,height,limit:l,workers:w};
    }else if(kind==="bifurcation"){
      const a=read(min),b=read(max),n=read(columns),t=read(burn),k=read(keep);
      if(!Number.isFinite(a)||!Number.isFinite(b)||a< -2||b>.25||b-a<1e-12||!integer(n,2,512)||!integer(t,1,2048)||!integer(k,1,128)||!integer(w,1,8)){setError("Invalid bifurcation range or budget");return;}
      e={kind,min:a,max:b,columns:n,burn:t,keep:k,workers:w};
    }else{
      const n=read(steps);
      if(!coord(sd)||(kind==="cycle"&&!coord(cp))||!integer(p,1,32)||!integer(n,1,64)){setError("Invalid Newton seed, period or budget");return;}
      e=kind==="cycle"?{kind,c:cp,seed:sd,period:p,steps:n}:{kind,seed:sd,period:p,steps:n};
    }
    setPlaying(false);setIndex(0);setOut(null);
    void job.run(e,r=>{
      if(e.kind==="orbit")setOut({kind:e.kind,e,rows:orbitRows(r,e),meta:r});
      else if(e.kind==="julia")setOut({kind:e.kind,e,planes:juliaPlanes(r,e),meta:r});
      else if(e.kind==="bifurcation")setOut({kind:e.kind,e,rows:bifurcationRows(r,e),meta:r});
      else setOut({kind:e.kind,e,row:newtonRow(r,e),meta:r});
    });
  }
  async function exportCsv(){
    if(!out||out.kind==="julia"||saving)return;
    const k:CsvKind=out.kind==="orbit"?"orbit":out.kind==="bifurcation"?"bifurcation":"newton";
    const data=out.kind==="orbit"||out.kind==="bifurcation"?out.rows:[out.row];
    setSaving(true);setSaved("");setError("");
    try{const p=await native.saveDynamicsCsv(k,data);if(p)setSaved(p);}
    catch(e){setError(String(e));}finally{setSaving(false);}
  }
  const int=(label:string,value:string,set:(s:string)=>void,min:number,max:number)=><label>{label}<input type="number" value={value} min={min} max={max} step={1} onChange={e=>set(e.target.value)}/></label>;
  const number=(label:string,value:string,set:(s:string)=>void)=><label>{label}<input value={value} onChange={e=>set(e.target.value)}/></label>;
  const current=out?.kind==="orbit"?out.rows[Math.min(index,out.rows.length-1)]:null;
  return <div className="cdr-panel">
    <header className="cdr-toolbar"><button onClick={onClose}>← Mandelbrot Explorer</button><strong>COMPLEX DYNAMICS RESEARCH LAB</strong><button onClick={()=>setSource(true)}>PM Source</button><button disabled={job.busy||!out||out.kind==="julia"||saving} onClick={()=>void exportCsv()}>{saving?"Saving…":"Export CSV"}</button></header>
    <nav className="cdr-tabs" aria-label="Research experiments">{(Object.keys(tabs) as Kind[]).map(k=><button key={k} aria-pressed={kind===k} onClick={()=>{if(k!==kind)changeKind(k);}}>{tabs[k]}</button>)}</nav>
    <div className="cdr-body"><aside className="cdr-controls">
      <form onSubmit={submit}>
        <strong>{tabs[kind].toUpperCase()}</strong>
        {(kind==="orbit"||kind==="julia"||kind==="cycle")&&<PairField label="Parameter c" value={c} onChange={setC}/>}
        {kind==="orbit"&&<><PairField label="Initial z₀" value={z0} onChange={setZ0}/><button type="button" onClick={()=>setZ0(["0","0"])}>Critical orbit z₀ = 0</button>{int("Iterations",limit,setLimit,1,512)}{int("Lag p",period,setPeriod,1,64)}</>}
        {kind==="julia"&&<>
          <label><input type="checkbox" checked={compare} onChange={e=>setCompare(e.target.checked)}/>Compare two parameters</label>
          {compare&&<PairField label="Parameter B" value={comparison} onChange={setComparison}/>}
          <PairField label="Viewport center" value={center} onChange={setCenter}/>
          {number("Visible width",span,setSpan)}<label>Resolution<select value={resolution} onChange={e=>setResolution(e.target.value)}><option value="240">240 × 180</option><option value="480">480 × 360</option></select></label>
          {int("Iterations",limit,setLimit,16,512)}{int("Workers",workers,setWorkers,1,8)}
          <label>Palette <select value={palette} onChange={e=>setPalette(e.target.value as Palette)}>{paletteNames.map(n=><option key={n}>{n}</option>)}</select></label>
          <div className="cdr-actions"><button type="button" onClick={()=>setSpan(String(read(span)*.8))}>Zoom +</button><button type="button" onClick={()=>setSpan(String(read(span)*1.25))}>Zoom −</button></div>
        </>}
        {kind==="bifurcation"&&<>{number("Min c",min,setMin)}{number("Max c",max,setMax)}{int("Parameter samples",columns,setColumns,2,512)}{int("Discarded iterations",burn,setBurn,1,2048)}{int("Retained per c",keep,setKeep,1,128)}{int("Workers",workers,setWorkers,1,8)}</>}
        {(kind==="cycle"||kind==="center")&&<>
          <PairField label={kind==="cycle"?"Initial root guess z":"Initial parameter guess c"} value={seed} onChange={setSeed}/>
          {int("Requested period",period,setPeriod,1,32)}{int("Newton steps",steps,setSteps,1,64)}
          {kind==="center"&&<button type="button" onClick={()=>{setSeed(["-1","0"]);setPeriod("2");}}>Period-2 example</button>}
          {kind==="cycle"&&<button type="button" onClick={()=>{setC(["-1","0"]);setSeed(["0","0"]);setPeriod("2");}}>Superattracting example</button>}
        </>}
        <div className="cdr-actions"><button type="submit">{job.busy?"Restart":"Run experiment"}</button><button type="button" disabled={!job.busy} onClick={job.cancel}>Cancel</button></div>
      </form>
      {job.progress.total>0&&<progress value={job.progress.done} max={job.progress.total}/>}
      <p className="cdr-note">{{
        orbit:"All orbit samples, derivatives and residuals are calculated in PM. The finite-time mean excludes z₀; zero derivatives produce an undefined log sentinel.",
        julia:"Fixed c, variable z₀. Finite escape images use max(2, |c|) as the bailout; no finite iteration test proves membership.",
        bifurcation:"Real xₙ₊₁ = xₙ²+c from x₀=0. Click the diagram to examine a real parameter in the orbit inspector.",
        cycle:"Damped Newton on fᵖ(z)−z. Reports residual, candidate divisor and cycle multiplier; a small residual is not a proof of exact period.",
        center:"Damped Newton on fᵖ_c(0). May converge to a lower-period center or fail. Successful candidates are seeds for exploration, not certified minibrot locations."
      }[kind]}</p>
      {error&&<p className="cdr-error" role="alert">{error}</p>}{saved&&<p className="cdr-note" role="status">Saved {saved}</p>}
    </aside>
    <main className="cdr-results">
      {!out&&<div className="cdr-placeholder"><strong>{job.status}</strong><span>Set parameters and run a numerical experiment.</span></div>}
      {out?.kind==="orbit"&&current&&<>
        <header className="cdr-result-title">c = {out.e.c.re} + ({out.e.c.im})i · z₀ = {out.e.z0.re} + ({out.e.z0.im})i · {out.rows.at(-1)?.[9]?"Escaped":"No escape observed"}</header>
        <div className="cdr-metrics">{[["Iteration",current[0]],["Re(z)",current[1]],["Im(z)",current[2]],["|z|",current[3]],["ln|dz/dc|",current[6]],["Finite-time λ",current[7]],["Lag residual",current[8]]].map(([label,v])=><div key={label}><small>{label}</small><b>{label==="Lag residual"&&v===-1?"—":finiteLabel(Number(v))}</b></div>)}</div>
        <div className="cdr-orbit-grid"><OrbitPlot rows={out.rows} index={index} onSelect={setIndex}/><div>
          <label>Quantity <select value={field} onChange={e=>setField(Number(e.target.value))}>{orbitHeaders.slice(1,9).map((h,i)=><option value={i+1} key={h}>{h}</option>)}</select></label>
          <OrbitLine rows={out.rows} index={index} field={field} onSelect={setIndex}/>
        </div><ReturnPlot rows={out.rows} index={index} onSelect={setIndex}/></div>
        <div className="cdr-actions"><button onClick={()=>{setIndex(0);setPlaying(true);}}>Play</button><button disabled={!playing} onClick={()=>setPlaying(false)}>Pause</button><button onClick={()=>{setPlaying(false);setIndex(i=>Math.max(0,i-1));}}>Previous</button><button onClick={()=>{setPlaying(false);setIndex(i=>Math.min(out.rows.length-1,i+1));}}>Next</button><input aria-label="Orbit iteration" type="range" min={0} max={out.rows.length-1} value={index} onChange={e=>{setPlaying(false);setIndex(Number(e.target.value));}}/>
          <button onClick={()=>{setSeed(pair({re:current[1],im:current[2]}));setC(pair(out.e.c));changeKind("cycle");}}>Use zₙ as cycle seed</button>
        </div>
        <OrbitTable rows={out.rows} index={index} onSelect={setIndex} tableRef={tableRef}/>
      </>}
      {out?.kind==="julia"&&<><header className="cdr-result-title">Same z-plane viewport · {out.e.width}×{out.e.height} · {out.e.limit} iterations</header><div className="cdr-julia-grid">{out.planes.map((v,i)=>{
        const c0=i===1?out.e.compare!:out.e.c;return <JuliaImage key={i} values={v} experiment={out.e} c={c0} palette={palette} onPick={z=>chooseJulia(c0,z)}/>;
      })}</div></>}
      {out?.kind==="bifurcation"&&<><header className="cdr-result-title">c ∈ [{out.e.min}, {out.e.max}] · {out.e.columns} parameters · {out.e.burn} burn-in · {out.e.keep} retained</header><BifurcationPlot rows={out.rows} e={out.e} onPick={x=>chooseC({re:x,im:0})}/><p className="cdr-note">Click a parameter to transfer it to the orbit inspector. Finite sampling may miss branches; λ is a finite-time estimate, not proof of chaos.</p></>}
      {(out?.kind==="cycle"||out?.kind==="center")&&<><header className="cdr-result-title">{statuses[out.row[0]]} · requested p={out.e.period}</header>
        <div className="cdr-metrics cdr-newton">{[
          ["Candidate Re",finiteLabel(out.row[1])],["Candidate Im",finiteLabel(out.row[2])],["Residual",finiteLabel(out.row[3])],
          ["Newton derivative",finiteLabel(out.row[4])+" + ("+finiteLabel(out.row[5])+")i"],["Candidate period",out.row[9]?String(out.row[9]):"Unknown"],
          ["Accepted steps",String(out.row[10])],["Multiplier",out.kind==="cycle"&&out.row[0]===1?finiteLabel(out.row[6])+" + ("+finiteLabel(out.row[7])+")i":"—"],
          ["|Multiplier|",out.kind==="cycle"&&out.row[0]===1?finiteLabel(out.row[8]):"—"],
          ["Stability",out.kind==="center"&&out.row[0]===1?"Candidate superattracting center":stabilities[out.row[11]]]
        ].map(([label,value])=><div key={label}><small>{label}</small><b>{value}</b></div>)}</div>
        {out.row[0]===1&&<><p className="cdr-note">{out.row[9]!==out.e.period?"A lower-period candidate was detected. This is not a new primitive component of the requested period.":"Candidate period matches request within numerical tolerances."}</p>
          <div className="cdr-actions"><button onClick={()=>{if(out.kind==="center")chooseC({re:out.row[1],im:out.row[2]});else if(out.e.kind==="cycle")chooseJulia(out.e.c,{re:out.row[1],im:out.row[2]});}}>Inspect candidate orbit</button>{out.kind==="center"&&<button onClick={()=>onLocate({re:out.row[1],im:out.row[2]})}>Locate in Mandelbrot</button>}</div></>}
      </>}
    </main></div>
    <footer className="mb-footer"><span role="status">{job.status}</span><span>{job.progress.done}/{job.progress.total||"—"} parts</span>{out&&<span>Wall {out.meta.wall_ms.toFixed(1)} ms · VM sum {out.meta.vm_ms_sum.toFixed(1)} ms</span>}</footer>
    {source&&<Source onClose={()=>setSource(false)}/>}
  </div>;
}
