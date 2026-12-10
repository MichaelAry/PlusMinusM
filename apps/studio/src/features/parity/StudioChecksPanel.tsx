import {useMemo,useState} from "react";
import {studioChecks,runStudioCheck,type StudioCheckResult} from "../../../../../tests/studio/studioChecks";
import checkSource from "../../../../../tests/studio/studioChecks.ts?raw";
export function StudioChecksPanel(){
 const [search,setSearch]=useState(""),[group,setGroup]=useState("all"),[status,setStatus]=useState("all"),[selected,setSelected]=useState("");
 const [results,setResults]=useState<Record<string,StudioCheckResult>>({});
 const groups=useMemo(()=>[...new Set(studioChecks.map(t=>t.group))],[]);
 const visible=studioChecks.filter(t=>(group==="all"||t.group===group)&&(status==="all"||(status==="NOT RUN"?!results[t.id]:results[t.id]?.status===status))&&t.id.toLowerCase().includes(search.toLowerCase()));
 function run(tests:typeof studioChecks){const next=Object.fromEntries(tests.map(t=>[t.id,runStudioCheck(t)]));setResults(old=>({...old,...next}));}
 const chosen=studioChecks.find(t=>t.id===selected),result=results[selected];
 const sourceLine=chosen?checkSource.split("\n").find(line=>line.startsWith(`check("${chosen.group}","${chosen.id.split(".")[1]}",`)):"";
 return <details className="lab-inspector studio-self-checks">
  <summary>Studio application self-checks · {studioChecks.length} tests · {Object.values(results).filter(r=>r.status==="PASS").length} passed · {Object.values(results).filter(r=>r.status==="FAIL").length} failed</summary>
  <p>Bounded frontend contract checks, using real Studio logic in this process. No native process, user files, or persistent test history.</p>
  <div className="lab-actions">
   <button onClick={()=>run(studioChecks)}>Run all Studio checks</button>
   <button disabled={!visible.length} onClick={()=>run(visible)}>Run filtered</button>
   <button disabled={!chosen} onClick={()=>run(chosen?[chosen]:[])}>Run selected</button>
   <button disabled={!Object.values(results).some(r=>r.status==="FAIL")} onClick={()=>run(studioChecks.filter(t=>results[t.id]?.status==="FAIL"))}>Retry failures</button>
   <button onClick={()=>setResults({})}>Reset results</button>
  </div>
  <div className="lab-filters">
   <input aria-label="Search Studio tests" placeholder="Search Studio test IDs" value={search} onChange={e=>setSearch(e.target.value)}/>
   <select aria-label="Studio test group" value={group} onChange={e=>setGroup(e.target.value)}>{["all",...groups].map(g=><option key={g}>{g}</option>)}</select>
   <select aria-label="Studio test status" value={status} onChange={e=>setStatus(e.target.value)}>{["all","PASS","FAIL","NOT RUN"].map(s=><option key={s}>{s}</option>)}</select>
  </div>
  <div className="lab-table">{visible.map(t=><button key={t.id} className={"test-row "+(selected===t.id?"selected":"")} onClick={()=>setSelected(t.id)}><span className={"test-result "+(results[t.id]?.status.toLowerCase()??"not-run")}>{results[t.id]?.status??"NOT RUN"}</span><span className="test-name">{t.id}</span><span className="test-duration">{results[t.id]?results[t.id].elapsed_ms.toFixed(2)+" ms":"—"}</span></button>)}</div>
  {chosen&&<div className="lab-inspector"><div className="lab-actions"><strong>{chosen.id}</strong><span>tests/studio/studioChecks.ts</span></div><pre>{result?result.status+" · "+result.elapsed_ms.toFixed(2)+" ms\n"+(result.error||"No error"):"NOT RUN"}</pre>{sourceLine&&<pre>{sourceLine}</pre>}</div>}
 </details>;
}
