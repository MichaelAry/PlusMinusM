import {useCallback,useEffect,useRef,useState} from "react";
import {Channel} from "@tauri-apps/api/core";
import {native} from "../../api/native";
import type {Experiment,ResearchProgress,ResearchResult} from "../../api/dynamics";
type Job={id:string;done:Promise<void>;stopping:boolean};
export function useResearchJobs(){
  const generation=useRef(0),active=useRef<Job|null>(null);
  const [status,setStatus]=useState("Ready"),[busy,setBusy]=useState(false);
  const [progress,setProgress]=useState({done:0,total:0});
  const stop=useCallback((job:Job)=>{
    if(job.stopping)return;job.stopping=true;
    void(async()=>{while(active.current===job){
      try{if(await native.cancelRun(job.id))return;}catch{/* registration race */}
      await new Promise(resolve=>setTimeout(resolve,80));
    }})();
  },[]);
  const cancel=useCallback(()=>{
    generation.current++;if(active.current)stop(active.current);
    setBusy(false);setStatus("Cancelled");
  },[stop]);
  const run=useCallback(async(experiment:Experiment,onDone:(r:ResearchResult)=>void)=>{
    const g=++generation.current,old=active.current;
    setBusy(true);setStatus("Computing in PlusMinus");setProgress({done:0,total:0});
    if(old){stop(old);await old.done;}
    if(g!==generation.current)return;
    const id="complex-dynamics-"+crypto.randomUUID();
    const channel=new Channel<ResearchProgress>();
    channel.onmessage=p=>{
      if(g===generation.current&&p.job_id===id&&Number.isInteger(p.done)&&Number.isInteger(p.total)&&p.done<=p.total)
        setProgress({done:p.done,total:p.total});
    };
    const done=(async()=>{
      try{
        const result=await native.runComplexDynamics(id,experiment,channel);
        if(g!==generation.current)return;
        if(result.job_id!==id)throw Error("Mismatched research job");
        onDone(result);
        setProgress({done:result.parts.length,total:result.parts.length});setStatus("Ready");
      }catch(e){if(g===generation.current)setStatus("Error: "+String(e));}
      finally{channel.onmessage=()=>{};if(g===generation.current)setBusy(false);}
    })();
    active.current={id,done,stopping:false};
    await done;
    if(active.current?.id===id)active.current=null;
  },[stop]);
  useEffect(()=>()=>{generation.current++;if(active.current)stop(active.current);},[stop]);
  return {run,cancel,status,busy,progress};
}
